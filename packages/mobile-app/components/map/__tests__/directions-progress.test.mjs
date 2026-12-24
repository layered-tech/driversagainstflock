import { resolveTestModule } from './resolve-test-module.mjs';
import { getLocationFromPosition as getAutoPlayLocationFromPosition } from '@shared/automotive/location.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const transformModulesCommonJs = require('@babel/plugin-transform-modules-commonjs');
const modules = new Map();
const nativeModules = {
    'mobile-user.js': { fetchMobileApi: (...args) => fetch(...args) },
    'crashlytics.js': { addCrashlyticsLog() {} },
    'config.js': { buildApiURL: () => 'https://road-corridor.test' },
    'api-mocks.js': { mapApiMocksAreEnabled: () => false },
    'place-details-cache.js': {},
    'shared-map-preferences-sync.js': {},
};

function loadMapModule(url) {
    if (url.pathname.endsWith('.json')) {
        return JSON.parse(readFileSync(url, 'utf8'));
    }
    const nativeModule = nativeModules[url.pathname.split('/').at(-1)];
    if (nativeModule) {
        return nativeModule;
    }
    if (url.pathname.endsWith('/constants.js')) {
        return {
            EMPTY_FEATURE_COLLECTION: {
                type: 'FeatureCollection',
                features: [],
            },
        };
    }

    if (modules.has(url.href)) {
        return modules.get(url.href).exports;
    }

    const module = { exports: {} };
    modules.set(url.href, module);
    const source = transformSync(readFileSync(url, 'utf8'), {
        babelrc: false,
        configFile: false,
        plugins: [transformModulesCommonJs],
    }).code;
    new Function('require', 'module', 'exports', source)(
        (specifier) => loadMapModule(resolveTestModule(specifier, url)),
        module,
        module.exports,
    );
    return module.exports;
}

const directions = loadMapModule(new URL('../directions.js', import.meta.url));

function locationAt(coordinate, recordedAt, isRoundabout) {
    return {
        latitude: coordinate[1],
        longitude: coordinate[0],
        recordedAt,
        roadMatch: { isOffRoad: false, isRoundabout },
    };
}

function makeRoute(coordinates, maneuvers) {
    return directions.normalizeDirectionsRoute({ coordinates, maneuvers });
}

describe('driving maneuver sequences', () => {
    const coordinates = [
        [-97.745, 30.267],
        [-97.744, 30.267],
        [-97.7438, 30.2672],
        [-97.7436, 30.267],
        [-97.7438, 30.2668],
        [-97.7436, 30.265],
        [-97.7436, 30.25],
        [-97.74, 30.25],
    ];
    const maneuvers = [
        { type: 11, way_points: [0, 1], instruction: 'Depart' },
        {
            type: 7,
            exit_number: 2,
            way_points: [1, 6],
            instruction: 'Take second exit',
        },
        { type: 1, way_points: [6, 7], instruction: 'Turn right' },
        { type: 10, way_points: [7, 7], instruction: 'Arrive' },
    ];

    test('retains the exit number inside and advances on the exit road, even with a long instruction interval', () => {
        const route = makeRoute(coordinates, maneuvers);
        const inside = locationAt(coordinates[2], 1000, true);
        const afterExit = locationAt(coordinates[5], 2000, false);

        assert.equal(
            directions.getActiveDirectionsManeuver(route, inside).exit_number,
            2,
        );
        const active = directions.getActiveDirectionsManeuver(route, afterExit);
        assert.equal(active.instruction, 'Turn right');
        assert.ok(active.distanceToManeuver > 1600);
        assert.equal(
            directions.getNextDirectionsManeuver(route, afterExit).type,
            10,
        );
    });

    test('advances after an exit even when GPS samples skipped the roundabout', () => {
        const route = makeRoute(coordinates, maneuvers);
        const afterExit = locationAt(coordinates[5], 2000, false);
        assert.equal(
            directions.getActiveDirectionsManeuver(route, afterExit).stepIndex,
            2,
        );
    });

    test('automotive guidance advances with the phone after leaving a roundabout', () => {
        const route = makeRoute(coordinates, maneuvers);
        const phoneTracker = directions.createDirectionsRouteProgressTracker();
        const carTracker = directions.createDirectionsRouteProgressTracker();

        for (const [index, isRoundabout, expectedType] of [
            [2, true, 7],
            [5, false, 1],
        ]) {
            const phoneLocation = locationAt(
                coordinates[index],
                index * 1000,
                isRoundabout,
            );
            const carLocation = getAutoPlayLocationFromPosition({
                coords: {
                    latitude: phoneLocation.latitude,
                    longitude: phoneLocation.longitude,
                },
                roadMatch: phoneLocation.roadMatch,
                timestamp: phoneLocation.recordedAt,
            });
            const phoneProgress = phoneTracker.update(route, phoneLocation);
            const carProgress = carTracker.update(route, carLocation);
            const phoneManeuver = directions.getActiveDirectionsManeuver(
                route,
                phoneLocation,
                phoneProgress,
            );
            const carManeuver = directions.getActiveDirectionsManeuver(
                route,
                carLocation,
                carProgress,
            );

            assert.equal(phoneManeuver.type, expectedType);
            assert.deepEqual(carManeuver, phoneManeuver);
            assert.deepEqual(
                directions.getNextDirectionsManeuver(
                    route,
                    carLocation,
                    carProgress,
                ),
                directions.getNextDirectionsManeuver(
                    route,
                    phoneLocation,
                    phoneProgress,
                ),
            );
        }
    });

    test('automotive fixes carry the current heading into navigation, including north', () => {
        for (const [orientation, expected] of [
            [{ heading: 0 }, 0],
            [{ course: 217 }, 217],
            [{}, undefined],
        ]) {
            const location = getAutoPlayLocationFromPosition({
                coords: { latitude: 30, longitude: -97, ...orientation },
                timestamp: 1000,
            });
            assert.equal(location.heading, expected);
        }
    });
    test('automotive locations preserve fix time and road-match context without inventing an exit', () => {
        for (const roadMatch of [
            undefined,
            { isOffRoad: true, isRoundabout: false },
            { isOffRoad: false, isRoundabout: null, isTeleport: true },
        ]) {
            const carLocation = getAutoPlayLocationFromPosition({
                coords: {
                    latitude: coordinates[2][1],
                    longitude: coordinates[2][0],
                },
                roadMatch,
                timestamp: 1000,
            });

            assert.equal(carLocation.recordedAt, 1000);
            assert.deepEqual(carLocation.roadMatch, roadMatch);
            assert.equal(
                directions.getActiveDirectionsManeuver(
                    makeRoute(coordinates, maneuvers),
                    carLocation,
                ).type,
                7,
            );
        }
        assert.equal(getAutoPlayLocationFromPosition(null), null);
    });

    test('carries API roundabout metadata through road matching into live guidance', async (context) => {
        const api = loadMapModule(new URL('../api.js', import.meta.url));
        const { createDirectedRoadGraph } = loadMapModule(
            new URL('../road-graph.js', import.meta.url),
        );
        const { createRoadMatcher } = loadMapModule(
            new URL('../road-matching.js', import.meta.url),
        );
        context.mock.method(globalThis, 'fetch', async () => ({
            ok: true,
            json: async () => ({
                result: {
                    ways: [
                        {
                            id: 'approach',
                            coordinates: coordinates.slice(0, 2),
                            is_roundabout: false,
                        },
                        {
                            id: 'circle',
                            coordinates: coordinates.slice(1, 5),
                            is_roundabout: true,
                        },
                        {
                            id: 'exit',
                            coordinates: coordinates.slice(4),
                            is_roundabout: false,
                        },
                    ],
                },
            }),
        }));
        const ways = await api.getRoadCorridor({
            location: locationAt(coordinates[0], 0),
        });
        assert.deepEqual(
            ways.map((way) => way.isRoundabout),
            [false, true, false],
        );
        const matcher = createRoadMatcher(createDirectedRoadGraph(ways));
        const route = makeRoute(coordinates, maneuvers);
        const tracker = directions.createDirectionsRouteProgressTracker();
        for (const [index, expectedType] of [
            [2, 7],
            [5, 1],
        ]) {
            const location = matcher.update(
                {
                    ...locationAt(coordinates[index], index * 10000),
                    accuracy: 3,
                    speed: 12,
                    timestamp: index * 10000,
                },
                { preferredRouteCoordinates: route.coordinates },
            );
            const progress = tracker.update(route, location);
            assert.equal(
                directions.getActiveDirectionsManeuver(
                    route,
                    location,
                    progress,
                ).type,
                expectedType,
            );
        }
    });

    test('does not interpret missing road metadata or an off-road fix as a confirmed roundabout exit', () => {
        const route = makeRoute(coordinates, maneuvers);
        for (const roadMatch of [
            {},
            { isRoundabout: false, isOffRoad: true },
        ]) {
            const location = { ...locationAt(coordinates[2], 1000), roadMatch };
            assert.equal(
                directions.getActiveDirectionsManeuver(route, location).type,
                7,
            );
        }
    });

    test('advances ordinary turns and retains final arrival', () => {
        const route = makeRoute(
            coordinates,
            maneuvers.map((maneuver) =>
                maneuver.type === 7 ? { ...maneuver, type: 0 } : maneuver,
            ),
        );
        assert.equal(
            directions.getActiveDirectionsManeuver(
                route,
                locationAt(coordinates[2], 1000),
            ).type,
            1,
        );
        assert.equal(
            directions.getActiveDirectionsManeuver(
                route,
                locationAt(coordinates[7], 2000),
            ).type,
            10,
        );
    });
});

describe('navigation progress continuity', () => {
    function turnRoute() {
        return makeRoute(
            [
                [0, 0],
                [0.001, 0],
                [0.002, 0],
                [0.003, 0],
            ],
            [
                { type: 11, way_points: [0, 1] },
                { type: 1, way_points: [1, 2] },
                { type: 0, way_points: [2, 3] },
                { type: 10, way_points: [3, 3] },
            ],
        );
    }

    test('holds maneuver and ETA progress through fresh GPS jitter behind a passed turn', () => {
        const route = { ...turnRoute(), distance: 330, duration: 60 };
        const tracker = directions.createDirectionsRouteProgressTracker();
        const passedTurn = locationAt([0.00102, 0], 2000);
        const progress = tracker.update(route, passedTurn);
        const remaining = directions.getRemainingDirectionsRouteValues(
            route,
            passedTurn,
            progress,
        );
        assert.equal(
            directions.getActiveDirectionsManeuver(route, passedTurn, progress)
                .stepIndex,
            2,
        );

        for (const [index, longitude] of [
            0.00099, 0.00101, 0.00098,
        ].entries()) {
            const jitter = locationAt([longitude, 0], 3000 + index * 1000);
            const jitterProgress = tracker.update(route, jitter);
            assert.equal(
                directions.getActiveDirectionsManeuver(
                    route,
                    jitter,
                    jitterProgress,
                ).stepIndex,
                2,
            );
            assert.equal(
                directions.getNextDirectionsManeuver(
                    route,
                    jitter,
                    jitterProgress,
                ).stepIndex,
                3,
            );
            assert.deepEqual(
                directions.getRemainingDirectionsRouteValues(
                    route,
                    jitter,
                    jitterProgress,
                ),
                remaining,
            );
        }
    });

    test('accepts sustained backward travel, teleports, and a replacement route after jitter', () => {
        const route = turnRoute();
        for (const teleport of [false, true]) {
            const tracker = directions.createDirectionsRouteProgressTracker();
            tracker.update(route, locationAt([0.00102, 0], 2000));
            const backward = locationAt([teleport ? 0.00099 : 0.0007, 0], 3000);
            backward.roadMatch.isTeleport = teleport;
            const progress = tracker.update(route, backward);
            assert.equal(
                directions.getActiveDirectionsManeuver(
                    route,
                    backward,
                    progress,
                ).stepIndex,
                1,
            );
        }
        const tracker = directions.createDirectionsRouteProgressTracker();
        tracker.update(route, locationAt([0.00102, 0], 2000));
        const replacement = { ...turnRoute(), requestedAt: 3000 };
        const start = locationAt([0.00099, 0], 3000);
        assert.equal(
            directions.getActiveDirectionsManeuver(
                replacement,
                start,
                tracker.update(replacement, start),
            ).stepIndex,
            1,
        );
    });

    test('retains the timestamp watermark when an intermediate fix has no timestamp', () => {
        const route = turnRoute();
        const tracker = directions.createDirectionsRouteProgressTracker();
        tracker.update(route, locationAt([0.00102, 0], 3000));
        const latest = tracker.update(
            route,
            locationAt([0.00105, 0], undefined),
        );
        assert.deepEqual(
            tracker.update(route, locationAt([0.0007, 0], 2000)),
            latest,
        );
    });

    test('jitter retention preserves measured deviation and does not hold off-route projections', () => {
        const route = turnRoute();
        const tracker = directions.createDirectionsRouteProgressTracker();
        const latest = tracker.update(route, locationAt([0.00102, 0], 2000));
        const nearby = tracker.update(
            route,
            locationAt([0.00099, 0.0001], 3000),
        );
        assert.equal(nearby.alongRouteDistance, latest.alongRouteDistance);
        assert.ok(nearby.distanceFromRoute > 10);
        assert.equal(nearby.distanceFromRouteMeters, nearby.distanceFromRoute);
        assert.equal(nearby.distanceFromPathMeters, nearby.distanceFromRoute);
        const offRoute = tracker.update(
            route,
            locationAt([0.00099, 0.001], 4000),
        );
        assert.ok(offRoute.distanceFromRoute > 30);
        assert.ok(offRoute.alongRouteDistance < latest.alongRouteDistance);
    });

    function crossingRoute() {
        return makeRoute(
            [
                [-97.744, 30.266],
                [-97.742, 30.268],
                [-97.742, 30.266],
                [-97.744, 30.268],
            ],
            [
                { type: 11, way_points: [0, 1] },
                { type: 1, way_points: [1, 2] },
                { type: 0, way_points: [2, 3] },
                { type: 10, way_points: [3, 3] },
            ],
        );
    }

    test('keeps the first crossing on the first leg for both guidance consumers', () => {
        const route = crossingRoute();
        for (const tracker of [
            directions.createDirectionsRouteProgressTracker(),
            directions.createDirectionsRouteProgressTracker(),
        ]) {
            tracker.update(route, locationAt([-97.7434, 30.2666], 1000));
            const location = locationAt([-97.743, 30.267], 2000);
            const progress = tracker.update(route, location);
            assert.ok(progress.alongRouteDistance < 300);
            assert.equal(
                directions.getActiveDirectionsManeuver(
                    route,
                    location,
                    progress,
                ).stepIndex,
                1,
            );
            assert.equal(
                directions.getNextDirectionsManeuver(route, location, progress)
                    .stepIndex,
                2,
            );
        }
    });

    test('allows the later crossing after driving the intervening legs', () => {
        const route = crossingRoute();
        const tracker = directions.createDirectionsRouteProgressTracker();
        for (const [index, coordinate] of route.coordinates
            .slice(0, 3)
            .entries()) {
            tracker.update(route, locationAt(coordinate, (index + 1) * 1000));
        }
        const progress = tracker.update(
            route,
            locationAt([-97.743, 30.267], 4000),
        );
        assert.ok(progress.alongRouteDistance > 600);
    });

    test('ignores delayed fixes and resets continuity for a replacement route and stopped navigation', () => {
        const route = crossingRoute();
        const tracker = directions.createDirectionsRouteProgressTracker();
        const latest = tracker.update(
            route,
            locationAt(route.coordinates[2], 2000),
        );
        assert.deepEqual(
            tracker.update(route, locationAt(route.coordinates[0], 1000)),
            latest,
        );
        const replacement = { ...crossingRoute(), requestedAt: 3000 };
        assert.ok(
            tracker.update(
                replacement,
                locationAt(replacement.coordinates[0], 3000),
            ).alongRouteDistance < 1,
        );
        tracker.reset();
        assert.ok(
            tracker.update(route, locationAt(route.coordinates[0], 1000))
                .alongRouteDistance < 1,
        );
    });

    test('preserves real off-route distance and recovers after missing locations', () => {
        const route = crossingRoute();
        const tracker = directions.createDirectionsRouteProgressTracker();
        tracker.update(route, locationAt(route.coordinates[0], 1000));
        assert.equal(tracker.update(route, null), null);
        const offRoute = tracker.update(
            route,
            locationAt([-97.75, 30.26], 2000),
        );
        assert.ok(offRoute.distanceFromRoute > 30);
        assert.ok(
            tracker.update(route, locationAt([-97.743, 30.267], 3000))
                .alongRouteDistance < 300,
        );
    });
});

test('step preview headings follow each outgoing segment and the final arrival approach', () => {
    const route = makeRoute(
        [
            [0, 0],
            [0, 0],
            [0.01, 0],
            [0.01, -0.01],
        ],
        [
            { way_points: [0, 2], type: 11 },
            { way_points: [2, 3], type: 1 },
            { way_points: [3, 3], type: 10 },
        ],
    );
    assert.equal(directions.getDirectionsStepHeading(route, 0), 90);
    assert.equal(directions.getDirectionsStepHeading(route, 1), 180);
    assert.equal(directions.getDirectionsStepHeading(route, 2), 180);
    assert.equal(directions.getDirectionsStepHeading(route, 99), null);
    assert.equal(directions.getDirectionsStepHeading(null, 0), null);
    const stationary = makeRoute(
        [
            [0, 0],
            [0, 0],
        ],
        [{ way_points: [0, 1], type: 11 }],
    );
    assert.equal(directions.getDirectionsStepHeading(stationary, 0), null);
});

describe('active navigation overview bounds', () => {
    const route = makeRoute([
        [0, 0],
        [0.01, 0],
        [0.01, 0.01],
        [0.02, 0.01],
    ]);
    test('follows the driver while keeping upcoming turns and the destination visible', () => {
        const track = directions.createNavigationOverviewBoundsTracker();
        const first = track(route, {
            longitude: 0.005,
            latitude: 0,
            recordedAt: 1000,
        });
        assert.ok(first.sw[0] > 0 && first.sw[0] < 0.005);
        assert.ok(first.ne[0] > 0.02);
        assert.ok(first.ne[1] > 0.01);
        const later = track(route, {
            longitude: 0.015,
            latitude: 0.01,
            recordedAt: 2000,
        });
        assert.ok(later.sw[0] > 0.01 && later.sw[0] < 0.015);
        assert.ok(later.sw[1] > 0 && later.sw[1] < 0.01);
        assert.ok(later.ne[0] > 0.02);
    });
    test('excludes the old origin and traveled segments after rerouting', () => {
        const track = directions.createNavigationOverviewBoundsTracker();
        const rerouted = {
            ...route,
            originalStart: { location: { longitude: -1, latitude: -1 } },
            traveledSegments: [
                [
                    [-1, -1],
                    [0, 0],
                ],
            ],
        };
        const bounds = track(rerouted, { longitude: 0.005, latitude: 0 });
        assert.ok(bounds.sw[0] > 0);
        assert.ok(bounds.sw[1] > -0.001);
        assert.ok(bounds.ne[1] > 0.01);
    });
    test('keeps geographic buffer at arrival and includes an off-route user', () => {
        const track = directions.createNavigationOverviewBoundsTracker();
        const arrived = track(route, { longitude: 0.02, latitude: 0.01 });
        assert.ok(arrived.ne[0] > arrived.sw[0]);
        assert.ok(arrived.ne[1] > arrived.sw[1]);
        const offRoute = track(route, { longitude: 0.025, latitude: 0.015 });
        assert.ok(offRoute.ne[0] > 0.025);
        assert.ok(offRoute.ne[1] > 0.015);
    });
    test('falls back to full-route bounds without location and resets for a replacement route', () => {
        const track = directions.createNavigationOverviewBoundsTracker();
        assert.deepEqual(
            track(route, null),
            directions.getDirectionsRouteBounds(route),
        );
        track(route, { longitude: 0.02, latitude: 0.01, recordedAt: 2000 });
        const replacement = makeRoute([
            [1, 1],
            [1.01, 1],
            [1.02, 1],
        ]);
        const bounds = track(replacement, {
            longitude: 1.005,
            latitude: 1,
            recordedAt: 3000,
        });
        assert.ok(bounds.sw[0] > 1 && bounds.sw[0] < 1.005);
        assert.ok(bounds.ne[0] > 1.02);
        assert.equal(track(null, null), null);
    });
    test('phone overview tracks the active route and live location', () => {
        const source = readFileSync(
            new URL('../../map-screen.js', import.meta.url),
            'utf8',
        );
        assert.match(
            source,
            /const drivingRouteOverviewBounds = useMemo\([\s\S]*?trackNavigationOverviewBounds\(directionsRoute, userLocation\)/,
        );
    });
});
