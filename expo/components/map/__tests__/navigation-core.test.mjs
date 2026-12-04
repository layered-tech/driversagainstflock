import assert from 'node:assert/strict';
import test from 'node:test';
import { createDriveSession } from '../../../packages/navigation-core/drive-session.js';
import { createRouteGuidance } from '../../../packages/navigation-core/guidance.js';
import {
    applyRouteOption,
    getRouteOptions,
    getSelectedRouteOption,
    normalizeRouteGeometry,
} from '../../../packages/navigation-core/route-options.js';

test('ordered route IDs drive geometry, guidance, and session restoration', async () => {
    const origin = [10, 40];
    const destination = [10.01, 40.01];
    const routeOptions = ['east', 'north'].map((routeKey) => ({
        routeKey,
        routeLabel: routeKey === 'north' ? 'North road' : 'East road',
        ...normalizeRouteGeometry({
            coordinates: [
                origin,
                routeKey === 'north' ? [10, 40.01] : [10.01, 40],
                destination,
            ],
            distance: 2000,
            duration: 180,
            maneuvers: [
                { type: 11, way_points: [0, 1] },
                { type: 1, instruction: routeKey, way_points: [1, 2] },
                { type: 10, instruction: 'Arrive', way_points: [2, 2] },
            ],
        }),
    }));
    const initial = { routeOptions };
    const options = getRouteOptions(initial);
    assert.equal(getSelectedRouteOption(options, 'removed'), routeOptions[0]);
    const route = applyRouteOption(
        initial,
        getSelectedRouteOption(options, 'north'),
    );
    const guidance = createRouteGuidance();
    assert.deepEqual(
        guidance.getDirectionsManeuverCoordinate(route, route.maneuvers[1]),
        [10, 40.01],
    );
    const tracker = guidance.createDirectionsRouteProgressTracker();
    const point = { latitude: 40.005, longitude: 10 };
    assert.ok(tracker.update(route, point).distanceFromRoute < 1);
    const other = applyRouteOption(route, options[0]);
    assert.ok(tracker.update(other, point).distanceFromRoute > 500);
    assert.equal(
        guidance.getActiveDirectionsManeuver(route, {
            longitude: 10.01,
            latitude: 40.01,
        }).type,
        10,
    );

    let stored;
    const makeSession = () =>
        createDriveSession({
            read: async () => stored,
            persist: (value) => {
                stored = value;
            },
            readTimeoutMs: 100,
            routingStatesAreEqual: (a, b) =>
                a.directionsRoute === b.directionsRoute &&
                a.drivingModeIsActive === b.drivingModeIsActive,
        });
    const session = makeSession();
    session.setSharedRoutingState({
        directionsRoute: route,
        drivingModeIsActive: true,
    });
    const restored = makeSession();
    await restored.hydrateSharedRoutingStateAsync();
    assert.deepEqual(
        restored.getSharedRoutingState(),
        session.getSharedRoutingState(),
    );
    restored.setSharedRoutingState({
        directionsRoute: null,
        drivingModeIsActive: false,
    });
    assert.deepEqual(await makeSession().hydrateSharedRoutingStateAsync(), {
        directionsRoute: null,
        drivingModeIsActive: false,
    });
});
