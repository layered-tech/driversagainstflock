import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import { createDriveSession } from '@shared/navigation-core/drive-session.js';
import { getAdvancedRouteSettingsKey } from '../advanced-route-settings.js';
import {
    createBackgroundRoutingStateResolver,
    parsePersistedSharedRoutingState,
    serializePersistedSharedRoutingState,
    SHARED_ROUTING_STATE_MAX_AGE_MS,
} from '../shared-routing-state-persistence.js';

const backgroundAlertRefreshSource = readFileSync(
    new URL('../background-alert-refresh.js', import.meta.url),
    'utf8',
);
const sharedRoutingStateSource = readFileSync(
    new URL('../shared-routing-state.js', import.meta.url),
    'utf8',
);
const sharedMapStateSource = readFileSync(
    new URL('../shared-map-state.js', import.meta.url),
    'utf8',
);
const autoPlaySource = readFileSync(
    new URL('../../auto-play.js', import.meta.url),
    'utf8',
);
const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const transformModulesCommonJs = require('@babel/plugin-transform-modules-commonjs');

const activeRoutingState = {
    directionsRoute: {
        requestedAt: 1_000,
        selectedRouteKey: 'direct',
    },
    drivingModeIsActive: true,
};

function createDeferred() {
    let resolve;
    const promise = new Promise((resolvePromise) => {
        resolve = resolvePromise;
    });

    return { promise, resolve };
}

function createSharedRoutingStateHarness({
    hydrationTimeoutMs = 5,
    readPersistedState,
}) {
    const writes = [];
    let immediate;
    const module = { exports: {} };
    const transformedSource = transformSync(sharedRoutingStateSource, {
        babelrc: false,
        configFile: false,
        plugins: [transformModulesCommonJs],
        sourceType: 'module',
    }).code;
    const mockedModules = {
        '@shared/mobile-app/product': require('@shared/mobile-app/product'),
        '@shared/navigation-core/drive-session.js': {
            createDriveSession,
        },
        './advanced-route-settings': { getAdvancedRouteSettingsKey },
        '../../lib/private-cache-storage': {
            getPrivateCacheItem: readPersistedState,
            setPrivateCacheItem: async (key, value) => {
                writes.push({ key, value, immediate });
            },
        },
        './background-alert-budget': {
            BACKGROUND_ALERT_STORAGE_TIMEOUT_MS: hydrationTimeoutMs,
        },
        './directions': {
            getSelectedDirectionsRouteOption: (route) =>
                route?.routeOptions?.[0] ?? null,
        },
        './map-preferences-persistence': {
            createMapPreferencesPersistenceScheduler: ({ write }) => ({
                schedule: (value, options) => {
                    immediate = options.immediate;
                    return write(value);
                },
            }),
        },
        './shared-routing-state-persistence': {
            createBackgroundRoutingStateResolver,
            parsePersistedSharedRoutingState,
            serializePersistedSharedRoutingState,
        },
    };

    new Function('require', 'module', 'exports', transformedSource)(
        (specifier) => mockedModules[specifier],
        module,
        module.exports,
    );

    return { sharedRoutingState: module.exports, writes };
}

describe('persisted shared routing state', () => {
    test('round trips a fresh active route', () => {
        const serializedState = serializePersistedSharedRoutingState(
            activeRoutingState,
            10_000,
        );

        assert.deepEqual(
            parsePersistedSharedRoutingState(serializedState, {
                now: 10_000 + SHARED_ROUTING_STATE_MAX_AGE_MS,
            }),
            activeRoutingState,
        );
    });

    test('rejects corrupt, malformed, expired, and implausibly future state', () => {
        assert.equal(parsePersistedSharedRoutingState('{bad json'), null);
        assert.equal(
            parsePersistedSharedRoutingState(
                JSON.stringify({
                    persistedAt: 10_000,
                    state: {
                        directionsRoute: [],
                        drivingModeIsActive: true,
                    },
                    version: 1,
                }),
                { now: 10_000 },
            ),
            null,
        );

        const serializedState = serializePersistedSharedRoutingState(
            activeRoutingState,
            10_000,
        );

        assert.equal(
            parsePersistedSharedRoutingState(serializedState, {
                now: 10_001 + SHARED_ROUTING_STATE_MAX_AGE_MS,
            }),
            null,
        );
        assert.equal(
            parsePersistedSharedRoutingState(serializedState, {
                now: 10_000 - 5 * 60 * 1000 - 1,
            }),
            null,
        );
    });

    test('does not throw when a route cannot be serialized', () => {
        const circularRoute = {};

        circularRoute.route = circularRoute;

        assert.equal(
            serializePersistedSharedRoutingState(
                {
                    directionsRoute: circularRoute,
                    drivingModeIsActive: true,
                },
                10_000,
            ),
            null,
        );
    });
});

describe('shared route geometry synchronization', () => {
    test('publishes internal geometry changes with stable endpoints', () => {
        const { sharedRoutingState } = createSharedRoutingStateHarness({
            readPersistedState: async () => null,
        });
        const firstRoute = {
            destination: { id: 'destination-1' },
            requestedAt: 1_000,
            routeOptions: [
                {
                    coordinates: [
                        [-97.75, 30.26],
                        [-97.74, 30.27],
                        [-97.73, 30.28],
                    ],
                    distance: 1_000,
                    duration: 100,
                    routeKey: 'direct',
                },
            ],
            selectedRouteKey: 'direct',
        };
        const correctedRoute = {
            ...firstRoute,
            routeOptions: [
                {
                    ...firstRoute.routeOptions[0],
                    coordinates: [
                        firstRoute.routeOptions[0].coordinates[0],
                        [-97.745, 30.275],
                        firstRoute.routeOptions[0].coordinates[2],
                    ],
                },
            ],
        };

        assert.notEqual(
            sharedRoutingState.getDirectionsRouteSyncKey(firstRoute),
            sharedRoutingState.getDirectionsRouteSyncKey(correctedRoute),
        );
        assert.notEqual(
            sharedRoutingState.getDirectionsRouteGeometrySyncKey(firstRoute),
            sharedRoutingState.getDirectionsRouteGeometrySyncKey(
                correctedRoute,
            ),
        );
    });

    test('publishes candidate and monitoring-catalog changes with stable geometry', () => {
        const { sharedRoutingState } = createSharedRoutingStateHarness({
            readPersistedState: async () => null,
        });
        const firstRoute = {
            requestedAt: 1_000,
            routeOptions: [
                {
                    cameraCandidates: [{ osmId: '100' }],
                    cameraCoverageComplete: true,
                    coordinates: [
                        [-97.75, 30.26],
                        [-97.73, 30.28],
                    ],
                    distance: 1_000,
                    duration: 100,
                    monitoringCameraNodes: [{ osmId: '100' }],
                    routeKey: 'direct',
                },
            ],
            selectedRouteKey: 'direct',
        };
        const correctedRoute = {
            ...firstRoute,
            routeOptions: [
                {
                    ...firstRoute.routeOptions[0],
                    cameraCandidates: [{ osmId: '200' }],
                    monitoringCameraNodes: [{ osmId: '100' }, { osmId: '200' }],
                },
            ],
        };

        assert.notEqual(
            sharedRoutingState.getDirectionsRouteSyncKey(firstRoute),
            sharedRoutingState.getDirectionsRouteSyncKey(correctedRoute),
        );
        assert.equal(
            sharedRoutingState.getDirectionsRouteGeometrySyncKey(firstRoute),
            sharedRoutingState.getDirectionsRouteGeometrySyncKey(
                correctedRoute,
            ),
        );
    });
});

describe('background routing state resolution', () => {
    test('uses live state without reading persistence', async () => {
        let readCount = 0;
        const resolveState = createBackgroundRoutingStateResolver({
            getLiveState: () => activeRoutingState,
            hasLiveState: () => true,
            now: () => 20_000,
            readPersistedState: () => {
                readCount += 1;
                return null;
            },
        });

        assert.equal(await resolveState(), activeRoutingState);
        assert.equal(readCount, 0);
    });

    test('hydrates only a fresh cold-background snapshot', async () => {
        let now = 20_000;
        let readCount = 0;
        const serializedState = serializePersistedSharedRoutingState(
            activeRoutingState,
            now,
        );
        const resolveState = createBackgroundRoutingStateResolver({
            getLiveState: () => null,
            hasLiveState: () => false,
            now: () => now,
            readPersistedState: () => {
                readCount += 1;
                return serializedState;
            },
        });

        assert.deepEqual(await resolveState(), activeRoutingState);
        assert.equal(readCount, 1);

        now += SHARED_ROUTING_STATE_MAX_AGE_MS + 1;

        assert.equal(await resolveState(), null);
        assert.equal(readCount, 1);
    });

    test('prefers live state that arrives during a persisted read', async () => {
        let hasLiveState = false;
        let resolveRead;
        const newerLiveState = {
            directionsRoute: null,
            drivingModeIsActive: false,
        };
        const resolveState = createBackgroundRoutingStateResolver({
            getLiveState: () => newerLiveState,
            hasLiveState: () => hasLiveState,
            now: () => 20_000,
            readPersistedState: () =>
                new Promise((resolve) => {
                    resolveRead = resolve;
                }),
        });
        const pendingState = resolveState();

        await Promise.resolve();
        hasLiveState = true;
        resolveRead(
            serializePersistedSharedRoutingState(activeRoutingState, 20_000),
        );

        assert.equal(await pendingState, newerLiveState);
    });

    test('retries a failed storage read', async () => {
        let now = 20_000;
        let readCount = 0;
        const serializedState = serializePersistedSharedRoutingState(
            activeRoutingState,
            now,
        );
        const resolveState = createBackgroundRoutingStateResolver({
            getLiveState: () => null,
            hasLiveState: () => false,
            now: () => now,
            readPersistedState: () => {
                readCount += 1;

                if (readCount === 1) {
                    throw new Error('temporary storage failure');
                }

                return serializedState;
            },
        });

        assert.equal(await resolveState(), null);
        now += 1000;
        assert.deepEqual(await resolveState(), activeRoutingState);
        assert.equal(readCount, 2);
    });

    test('times out a stalled read and retries without applying its late value', async () => {
        let now = 20_000;
        let readCount = 0;
        let resolveStalledRead;
        const serializedState = serializePersistedSharedRoutingState(
            activeRoutingState,
            now,
        );
        const resolveState = createBackgroundRoutingStateResolver({
            getLiveState: () => null,
            hasLiveState: () => false,
            now: () => now,
            readPersistedState: () => {
                readCount += 1;

                if (readCount === 1) {
                    return new Promise((resolve) => {
                        resolveStalledRead = resolve;
                    });
                }

                return serializedState;
            },
            readTimeoutMs: 5,
        });

        assert.equal(await resolveState(), null);

        resolveStalledRead(serializedState);
        await new Promise((resolve) => setImmediate(resolve));
        now += 1000;

        assert.deepEqual(await resolveState(), activeRoutingState);
        assert.equal(readCount, 2);
    });

    test('coalesces callers around one stalled underlying storage read', async () => {
        let readCount = 0;
        const resolveState = createBackgroundRoutingStateResolver({
            getLiveState: () => null,
            hasLiveState: () => false,
            now: () => 20_000,
            readPersistedState: () => {
                readCount += 1;

                return new Promise(() => {});
            },
            readTimeoutMs: 5,
        });

        assert.deepEqual(
            await Promise.all([resolveState(), resolveState(), resolveState()]),
            [null, null, null],
        );
        assert.equal(await resolveState(), null);
        assert.equal(readCount, 1);
    });
});

describe('shared routing state persistence integration', () => {
    test('queues immediate ordered writes and marks memory live before equality return', () => {
        const harness = createSharedRoutingStateHarness({
            readPersistedState: async () => null,
        });
        const session = harness.sharedRoutingState;
        session.setSharedRoutingState({
            directionsRoute: null,
            drivingModeIsActive: false,
        });
        session.setSharedRoutingState(activeRoutingState);
        session.setSharedRoutingState(activeRoutingState);
        assert.equal(session.sharedRoutingStateCanPublish(), true);
        assert.deepEqual(
            harness.writes.map(({ key, value, immediate }) => [
                key,
                parsePersistedSharedRoutingState(value)?.drivingModeIsActive,
                immediate,
            ]),
            [false, true, true].map((active) => [
                session.SHARED_ROUTING_STATE_STORAGE_KEY,
                active,
                true,
            ]),
        );
    });

    test('hydrates a cold route before foreground consumers publish', async () => {
        const serializedState = serializePersistedSharedRoutingState(
            activeRoutingState,
            Date.now(),
        );
        const harness = createSharedRoutingStateHarness({
            readPersistedState: async () => serializedState,
        });
        const observedStates = [];

        harness.sharedRoutingState.addSharedRoutingStateListener((state) => {
            observedStates.push(state);
        });

        assert.deepEqual(
            await harness.sharedRoutingState.hydrateSharedRoutingStateAsync(),
            activeRoutingState,
        );
        assert.deepEqual(
            harness.sharedRoutingState.getSharedRoutingState(),
            activeRoutingState,
        );
        assert.equal(observedStates.length, 2);
        assert.deepEqual(observedStates.at(-1), activeRoutingState);
        assert.equal(
            harness.sharedRoutingState.sharedRoutingStateCanPublish(),
            true,
        );
        assert.equal(harness.writes.length, 0);
    });

    test('lets a newer live update win a delayed cold hydration', async () => {
        const persistedRead = createDeferred();
        const newerLiveState = {
            directionsRoute: null,
            drivingModeIsActive: false,
        };
        const harness = createSharedRoutingStateHarness({
            readPersistedState: () => persistedRead.promise,
        });
        const hydration =
            harness.sharedRoutingState.hydrateSharedRoutingStateAsync();

        harness.sharedRoutingState.setSharedRoutingState(newerLiveState);
        persistedRead.resolve(
            serializePersistedSharedRoutingState(
                activeRoutingState,
                Date.now(),
            ),
        );

        assert.deepEqual(await hydration, newerLiveState);
        assert.deepEqual(
            harness.sharedRoutingState.getSharedRoutingState(),
            newerLiveState,
        );
        assert.equal(harness.writes.length, 1);
    });

    test('bounds a stalled hydration without authorizing a default write', async () => {
        const harness = createSharedRoutingStateHarness({
            readPersistedState: () => new Promise(() => {}),
        });

        assert.deepEqual(
            await harness.sharedRoutingState.hydrateSharedRoutingStateAsync(),
            {
                directionsRoute: null,
                drivingModeIsActive: false,
            },
        );
        assert.equal(
            harness.sharedRoutingState.sharedRoutingStateCanPublish(),
            false,
        );
        assert.equal(harness.writes.length, 0);
    });

    test('does not authorize a default write after a rejected hydration', async () => {
        const harness = createSharedRoutingStateHarness({
            readPersistedState: async () => {
                throw new Error('Storage is temporarily unavailable.');
            },
        });

        await harness.sharedRoutingState.hydrateSharedRoutingStateAsync();

        assert.equal(
            harness.sharedRoutingState.sharedRoutingStateCanPublish(),
            false,
        );
        assert.equal(harness.writes.length, 0);
    });

    test('gates phone publication and car synchronization on hydration', () => {
        assert.match(
            sharedRoutingStateSource,
            /readTimeoutMs: BACKGROUND_ALERT_STORAGE_TIMEOUT_MS/,
        );
        assert.match(
            backgroundAlertRefreshSource,
            /await getSharedRoutingStateForBackgroundAsync\(\)/,
        );
        assert.match(
            sharedMapStateSource,
            /hydrateSharedRoutingStateAsync\(\)[\s\S]*?setRoutingStateIsHydrated\(true\)/,
        );
        assert.match(
            sharedMapStateSource,
            /!routingStatePublicationIsSafe &&[\s\S]*?routingStatesAreEqual[\s\S]*?return;[\s\S]*?setSharedRoutingState/,
        );
        assert.match(
            autoPlaySource,
            /routingStateHydration = hydrateSharedRoutingStateAsync\(\)[\s\S]*?await routingStateHydration[\s\S]*?syncAutoPlayNavigationFromSharedRoutingState\(\)/,
        );
        assert.match(
            autoPlaySource,
            /function syncAutoPlayNavigationFromSharedRoutingState[\s\S]*?getAutoPlaySharedNavigationAction\(\{[\s\S]*?rootMapTemplateIsReady/,
        );
    });
});

test('publishes a changed avoidance mode even with identical route geometry and timestamp', () => {
    const { sharedRoutingState } = createSharedRoutingStateHarness({
        readPersistedState: async () => null,
    });
    const route = {
        requestedAt: 1000,
        advancedRouteSettings: { avoidanceMode: 'directional' },
    };
    const circularRoute = {
        ...route,
        advancedRouteSettings: { avoidanceMode: 'circular' },
    };
    assert.notEqual(
        sharedRoutingState.getDirectionsRouteSyncKey(route),
        sharedRoutingState.getDirectionsRouteSyncKey(circularRoute),
    );
    assert.equal(
        sharedRoutingState.routingStatesAreEqual(
            { directionsRoute: route },
            { directionsRoute: circularRoute },
        ),
        false,
    );
});
