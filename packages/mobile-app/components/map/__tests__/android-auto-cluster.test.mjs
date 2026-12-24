import { createCarPlayPlatform } from '@shared/automotive/carplay-platform.js';
import { createAndroidAutoPlatform } from '@shared/automotive/android-auto-platform.js';
import { readMapCanvasSource } from './map-canvas-test-helpers.mjs';
import { resolveNavigationTuning } from '../navigation-tuning.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { getAutoPlayViewportMetrics } from '../../auto-play-map-viewport.js';
import {
    getFollowCameraAnchorY,
    getFollowCameraPadding,
} from '../follow-camera-padding.js';
import {
    DRIVING_MAP_VIEW_NORTH_UP,
    getDrivingMapViewFollowConfiguration,
} from '../driving-map-view.js';
import {
    AUTO_PLAY_CLUSTER_PLATFORM_CONFIG,
    getAutoPlayClusterState,
} from '../../auto-play-cluster-state.js';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const { parse } = require('@babel/parser');
const sourceAt = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const surfaceSource = sourceAt('../../auto-play-map-surface-content.js');

function loadModule(path, dependencies) {
    const { code } = transformSync(sourceAt(path), {
        babelrc: false,
        configFile: false,
        plugins: [
            ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }],
            '@babel/plugin-transform-modules-commonjs',
        ],
    });
    const module = { exports: {} };
    new Function('require', 'module', 'exports', code)(
        (name) => {
            assert.ok(name in dependencies, `unmocked dependency: ${name}`);
            return dependencies[name];
        },
        module,
        module.exports,
    );
    return module.exports;
}

function evaluateDeclaration(name, context, source = surfaceSource) {
    const pending = [parse(source, { sourceType: 'module', plugins: ['jsx'] })];
    while (pending.length) {
        const node = pending.pop();
        if (!node || typeof node !== 'object') continue;
        if (
            node.type === 'VariableDeclaration' &&
            node.declarations.some(
                (declaration) => declaration.id?.name === name,
            )
        ) {
            return new Function(
                ...Object.keys(context),
                `${source.slice(node.start, node.end)}\nreturn ${name};`,
            )(...Object.values(context));
        }
        pending.push(
            ...Object.values(node)
                .flat()
                .filter((value) => value && typeof value === 'object'),
        );
    }
    assert.fail(`missing declaration: ${name}`);
}

test('both platforms advertise cluster rendering', () => {
    const config = require('../../../car-display-config.js');
    assert.equal(config.androidInstrumentClusterEnabled, true);
    assert.equal(config.carPlayInstrumentClusterEnabled, true);
});

test('the cluster shows only an active shared route and always follows in perspective', () => {
    const route = { selectedRouteKey: 'private', requestedAt: 1000 };
    const active = getAutoPlayClusterState({
        directionsRoute: route,
        drivingModeIsActive: true,
    });
    assert.equal(active.directionsRoute, route);
    assert.equal(active.isNavigating, true);
    assert.equal(active.drivingMapViewMode, 'perspective');
    assert.equal(active.drivingModeIsActive, true);
    assert.deepEqual(active.submittedSearchResults, []);
    assert.equal(active.submittedSearchQuery, '');

    for (const state of [
        { directionsRoute: route, drivingModeIsActive: false },
        { directionsRoute: null, drivingModeIsActive: true },
        { directionsRoute: null, drivingModeIsActive: false },
    ]) {
        const idle = getAutoPlayClusterState(state);
        assert.equal(idle.isNavigating, false);
        assert.equal(idle.directionsRoute, null);
        assert.equal(idle.drivingModeIsActive, true);
    }
});

test('the Android adapter registers the cluster component through the public API', async () => {
    const registrations = [];
    const ClusterSurface = () => {};
    const { autoPlayPlatform } = loadModule(
        '../../auto-play-platform.android.js',
        {
            '@shared/automotive/android-auto-platform.js': {
                createAndroidAutoPlatform,
            },
            './android-auto-map-surface': { AndroidAutoMapSurface() {} },
            './auto-play-cluster-surface': {
                AutoPlayClusterSurface: ClusterSurface,
            },
            '../car-display-config': require('../../../car-display-config.js'),
        },
    );

    autoPlayPlatform.registerPlatformListeners({
        autoPlayModule: {
            AutoPlayCluster: {
                setComponent: async (component) =>
                    registrations.push(component),
            },
            HybridAutoPlay: {
                addListenerRenderState() {},
            },
            HybridAndroidAutoNavigation: {
                addListenerNavigationIntent() {},
            },
        },
        onSessionRenderState() {},
        onVoiceNavigation() {},
    });
    await Promise.resolve();
    assert.deepEqual(registrations, [ClusterSurface]);
});

function makeClusterSurface({ delayedSession = false } = {}) {
    let sharedState = { directionsRoute: null, drivingModeIsActive: false };
    const effects = [];
    const sessionOptions = [];
    const colorSchemes = [];
    let colorSchemeListener;
    let colorListenerRemovals = 0;
    let releases = 0;
    let resolveSession;
    const session = { remove: () => releases++ };
    const sessionPromise = delayedSession
        ? new Promise((resolve) => {
              resolveSession = resolve;
          })
        : Promise.resolve(session);
    const getSharedRoutingState = () => sharedState;
    const addSharedRoutingStateListener = () => {};
    const sharedCluster = loadModule(
        '../../../../../packages/automotive/cluster-surface.js',
        {
            './cluster-state.js': { getAutoPlayClusterState },
            react: {
                useEffect: (effect) => effects.push(effect),
                useSyncExternalStore(subscribe, snapshot) {
                    assert.equal(subscribe, addSharedRoutingStateListener);
                    return snapshot();
                },
            },
            'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
            '@iternio/react-native-auto-play': {
                AutoPlayCluster: {
                    addListenerColorScheme(listener) {
                        colorSchemeListener = listener;
                        return () => colorListenerRemovals++;
                    },
                },
            },
        },
    );
    const { AutoPlayClusterSurface } = loadModule(
        '../../auto-play-cluster-surface.js',
        {
            '@shared/automotive/cluster-surface': sharedCluster,
            './auto-play-cluster-state': {
                AUTO_PLAY_CLUSTER_PLATFORM_CONFIG,
                getAutoPlayClusterState,
            },
            './auto-play-map-surface': {
                setAutoPlayMapColorScheme: (colorScheme) =>
                    colorSchemes.push(colorScheme),
                createAutoPlayMapSurface(config) {
                    assert.equal(config.followPitch, 60);
                    assert.equal(config.hostOwnsNavigationUI, true);
                    assert.equal(config.isClusterMapSurface, true);
                    return () => {};
                },
            },
            './map/road-matching-session': {
                retainRoadMatchingSessionAsync(options) {
                    sessionOptions.push(options);
                    return sessionPromise;
                },
            },
            './map/shared-routing-state': {
                addSharedRoutingStateListener,
                getSharedRoutingState,
                hydrateSharedRoutingStateAsync: async () => {},
            },
        },
    );
    return {
        effects,
        colorSchemes,
        emitColorScheme: (id, colorScheme) =>
            colorSchemeListener(id, colorScheme),
        colorListenerRemovals: () => colorListenerRemovals,
        sessionOptions,
        releases: () => releases,
        resolveSession: () => resolveSession(session),
        render: () => AutoPlayClusterSurface({ id: 'cluster-1' }).props,
        setRoutingState: (state) => {
            sharedState = state;
        },
    };
}

test('the cluster follows route changes and cancellation without the center-screen state', () => {
    const cluster = makeClusterSurface();
    const firstRoute = { selectedRouteKey: 'private' };
    const rerouted = { selectedRouteKey: 'reroute' };
    assert.equal(cluster.render().stateOverride.directionsRoute, null);
    for (const route of [firstRoute, rerouted]) {
        cluster.setRoutingState({
            directionsRoute: route,
            drivingModeIsActive: true,
        });
        const rendered = cluster.render();
        assert.equal(rendered.id, 'cluster-1');
        assert.equal(rendered.stateOverride.directionsRoute, route);
        assert.equal(rendered.stateOverride.isNavigating, true);
    }
    cluster.setRoutingState({
        directionsRoute: null,
        drivingModeIsActive: false,
    });
    assert.equal(cluster.render().stateOverride.directionsRoute, null);
});

for (const delayedSession of [false, true]) {
    test(`cluster location ownership releases after unmount, including delayed acquisition: ${delayedSession}`, async () => {
        const cluster = makeClusterSurface({ delayedSession });
        cluster.render();
        const cleanup = cluster.effects[1]();
        assert.deepEqual(cluster.sessionOptions, [{ persistent: true }]);
        if (!delayedSession) await Promise.resolve();
        cleanup();
        if (delayedSession) cluster.resolveSession();
        await Promise.resolve();
        assert.equal(cluster.releases(), 1);
    });
}

test('a cluster-only session follows host day and night changes and releases its listener', () => {
    const cluster = makeClusterSurface();
    cluster.render();
    const cleanup = cluster.effects[0]();
    cluster.emitColorScheme('another-cluster', 'dark');
    cluster.emitColorScheme('cluster-1', 'dark');
    cluster.emitColorScheme('cluster-1', 'light');
    assert.deepEqual(cluster.colorSchemes, ['dark', 'light']);
    cleanup();
    assert.equal(cluster.colorListenerRemovals(), 1);
});

test('the cluster keeps only the selected route line and hides waypoint pins', () => {
    const selected = { properties: { selected: true } };
    const traveled = { properties: { selected: true, traveled: true } };
    const alternate = { properties: { selected: false } };
    const resolve = (isClusterMapSurface) =>
        evaluateDeclaration('directionsRouteFeatureCollection', {
            useMemo: (fn) => fn(),
            autoPlayState: { isNavigating: true },
            makeDirectionsRouteFeatureCollection: () => ({
                type: 'FeatureCollection',
                features: [traveled, selected, alternate],
            }),
            displayedDirectionsRoute: {},
            isClusterMapSurface,
        });
    assert.deepEqual(resolve(true).features, [traveled, selected]);
    assert.deepEqual(resolve(false).features, [traveled, selected, alternate]);
    assert.deepEqual(
        evaluateDeclaration('directionsWaypointMarkers', {
            useMemo: (fn) => fn(),
            isClusterMapSurface: true,
            displayedDirectionsRoute: {},
            makeAutoPlayDirectionsWaypointMarkers: () =>
                assert.fail('cluster waypoint pins'),
        }),
        [],
    );
});

test('the cluster uses the shared speed zoom hook with 60 degree pitch', () => {
    const navigationRoute = { selectedRouteKey: 'private' };
    const options = evaluateDeclaration('followLocationMode', {
        useFollowLocationMode: (options) => options,
        cameraUpdatesAreAllowed() {},
        cameraRef: {},
        centersPuckInSafeArea: false,
        viewportMetrics: { cameraPadding: {}, height: 400 },
        clampZoomLevel: (zoom) => zoom,
        currentZoomRef: {},
        drivingMapViewFollowConfiguration: { pitch: 55 },
        drivingMapViewMode: 'perspective',
        DRIVING_MAP_VIEW_NORTH_UP,
        DRIVING_MAP_VIEW_ROUTE_OVERVIEW: 'route-overview',
        followPitch: AUTO_PLAY_CLUSTER_PLATFORM_CONFIG.followPitch,
        navigationSurface: 'cluster',
        presenceCameraIsLocked: false,
        navigationRoute,
        followViewportAnchorY: 280,
        isDrivingMode: true,
        locationTrackingMode: 'follow',
        locationTrackingModeRef: {},
        markerLoadsEnabledRef: {},
        setTrackingMode() {},
        userLocationRef: {},
    });
    assert.equal(options.followPitch, 60);
    assert.equal(
        resolveNavigationTuning({
            surface: options.navigationSurface,
            mode: options.navigationViewMode,
        }).zoomOffset,
        0,
    );
    assert.equal(options.followIsEnabled, true);
    assert.equal(options.followSpeedZoomEnabled, true);
    assert.equal(options.navigationRoute, undefined);
    assert.equal(options.followViewportAnchorY, 280);
    assert.deepEqual(options.cameraViewportInsets, {});
    assert.match(
        sourceAt(
            '../../../../../packages/map-ui/camera/use-follow-location-mode.js',
        ),
        /speedZoomController\.update/,
    );
    assert.match(
        sourceAt(
            '../../../../../packages/map-ui/camera/use-follow-location-mode.js',
        ),
        /const LOCATION_FOLLOW_CAMERA_PITCH = 55;/,
    );
    assert.match(
        surfaceSource,
        /MapCanvas=\{MapCanvas\}[\s\S]*?weatherEffectsEnabled=\{!isClusterMapSurface\}/,
    );
    assert.match(
        readMapCanvasSource(),
        /weatherEffectsEnabled \? \(\s*<WeatherEffect/,
    );
});

test('automotive north-up centers in the safe area until guidance starts', () => {
    for (const { windowInfo, safeAreaInsets, activeDirectionsRoute = null } of [
        { windowInfo: { width: 600, height: 400 }, safeAreaInsets: {} },
        {
            windowInfo: { width: 600, height: 400 },
            safeAreaInsets: { top: 40.75, bottom: 80.5, left: 100, right: 20 },
        },
        {
            windowInfo: { width: 600, height: 400 },
            safeAreaInsets: { top: 16, bottom: 160, left: 240, right: 0 },
        },
        {
            windowInfo: { width: 400, height: 600 },
            safeAreaInsets: { top: 80, bottom: 40, left: 20, right: 100 },
            activeDirectionsRoute: {},
        },
    ]) {
        const viewportMetrics = getAutoPlayViewportMetrics({
            windowInfo,
            safeAreaInsets,
        });
        const followViewportAnchorY = viewportMetrics.visibleRect.bottom - 60;
        const centersPuckInSafeArea = evaluateDeclaration(
            'centersPuckInSafeArea',
            {
                activeDirectionsRoute,
                drivingMapViewMode: DRIVING_MAP_VIEW_NORTH_UP,
                DRIVING_MAP_VIEW_NORTH_UP,
            },
        );
        assert.equal(centersPuckInSafeArea, !activeDirectionsRoute);
        const options = evaluateDeclaration('followLocationMode', {
            useFollowLocationMode: (options) => options,
            cameraUpdatesAreAllowed() {},
            cameraRef: {},
            centersPuckInSafeArea,
            viewportMetrics,
            clampZoomLevel: (zoom) => zoom,
            currentZoomRef: {},
            drivingMapViewFollowConfiguration:
                getDrivingMapViewFollowConfiguration(DRIVING_MAP_VIEW_NORTH_UP),
            drivingMapViewMode: DRIVING_MAP_VIEW_NORTH_UP,
            DRIVING_MAP_VIEW_NORTH_UP,
            DRIVING_MAP_VIEW_ROUTE_OVERVIEW: 'route-overview',
            followPitch: 60,
            navigationSurface: 'automotive',
            presenceCameraIsLocked: false,
            navigationRoute: null,
            followViewportAnchorY,
            isDrivingMode: true,
            locationTrackingMode: 'follow',
            locationTrackingModeRef: {},
            markerLoadsEnabledRef: {},
            setTrackingMode() {},
            userLocationRef: {},
        });
        assert.equal(options.followPitch, 0);
        assert.equal(options.followHeading, 0);
        assert.equal(options.followIsEnabled, true);
        assert.equal(options.followSpeedZoomEnabled, true);
        assert.equal(
            options.followViewportAnchorY,
            centersPuckInSafeArea ? undefined : followViewportAnchorY,
        );
        const padding = getFollowCameraPadding({
            followViewportAnchorY: options.followViewportAnchorY,
            viewportHeight: options.viewportHeight,
            viewportInsets: options.cameraViewportInsets,
        });
        assert.equal(
            getFollowCameraAnchorY({
                viewportHeight: options.viewportHeight,
                viewportInsets: padding,
            }),
            centersPuckInSafeArea
                ? viewportMetrics.center.y
                : followViewportAnchorY,
        );
        assert.equal(
            (viewportMetrics.width +
                padding.paddingLeft -
                padding.paddingRight) /
                2,
            viewportMetrics.center.x,
        );
    }
});

test('secondary surfaces update follow zoom for every shared location without publishing another fix', () => {
    const pending = [
        parse(surfaceSource, { sourceType: 'module', plugins: ['jsx'] }),
    ];
    let effect;
    while (pending.length) {
        const node = pending.pop();
        if (!node || typeof node !== 'object') continue;
        if (
            node.type === 'CallExpression' &&
            node.callee.name === 'useEffect' &&
            surfaceSource
                .slice(node.arguments[0].start, node.arguments[0].end)
                .includes('\n            locationUpdatesEnabled ||')
        ) {
            effect = surfaceSource.slice(
                node.arguments[0].start,
                node.arguments[0].end,
            );
            break;
        }
        pending.push(
            ...Object.values(node)
                .flat()
                .filter((value) => value && typeof value === 'object'),
        );
    }
    assert.ok(effect);
    const locations = [];
    const context = {
        locationUpdatesEnabled: false,
        cameraUpdatesAreAllowed: () => true,
        locationAccessGranted: true,
        userLocation: { speed: 5, recordedAt: 1000 },
        mapBrowsingContextIsActiveRef: { current: false },
        locationTrackingModeRef: { current: 'follow' },
        LOCATION_TRACKING_NONE: 'none',
        isDrivingMode: true,
        followLocationMode: {
            start: () => assert.fail('already following'),
            handleLocationUpdate: (mode, location) =>
                locations.push({ mode, location }),
        },
        lockOnLocationMode: {
            start: () => assert.fail('cluster stays in follow'),
        },
    };
    const run = () =>
        new Function(...Object.keys(context), `return (${effect})();`)(
            ...Object.values(context),
        );
    run();
    context.userLocation = { speed: 29, recordedAt: 2000 };
    run();
    assert.deepEqual(
        locations.map(({ location }) => location.speed),
        [5, 29],
    );

    context.locationUpdatesEnabled = true;
    run();
    assert.equal(locations.length, 2);
});

test('cluster automatic zoom shares the baseline through speed changes', () => {
    const source = sourceAt(
        '../../../../../packages/map-ui/camera/use-follow-location-mode.js',
    );
    for (const followSpeedZoomEnabled of [false, true]) {
        for (const baseZoom of [13.75, 16.5, 18.5, 22]) {
            const results = [];
            for (const followZoomOffset of [
                0,
                AUTO_PLAY_CLUSTER_PLATFORM_CONFIG.followZoomOffset,
            ]) {
                const currentZoomRef = { current: 0 };
                const context = {
                    useCallback: (fn) => fn,
                    clampZoomLevel: (zoom) => Math.min(22, Math.max(0, zoom)),
                    currentZoomRef,
                    followSpeedZoomEnabled,
                    tuning: resolveNavigationTuning(),
                    followZoomOffset,
                    getFollowZoomLevel: () => baseZoom,
                    isDrivingMode: true,
                    navigationRouteRef: { current: {} },
                    nativeFollowZoomLevelRef: { current: 0 },
                    lastFollowSpeedZoomUpdateAtRef: { current: null },
                    userZoomOverrideIsActiveRef: { current: false },
                    getFollowZoomUpdate: () => ({ shouldUpdate: true }),
                    setNativeFollowZoomLevel: (zoom) => {
                        context.nativeFollowZoomLevelRef.current = zoom;
                    },
                };
                const sync = evaluateDeclaration(
                    'syncNativeFollowZoomLevel',
                    context,
                    source,
                );
                const expected = Math.min(22, baseZoom + followZoomOffset);
                assert.equal(sync({ recordedAt: 1000 }), expected);
                assert.equal(sync({ recordedAt: 2000 }), expected);
                assert.equal(currentZoomRef.current, expected);
                results.push(expected);
            }
            assert.equal(results[1], results[0]);
        }
    }
});

test('the CarPlay adapter registers the shared cluster renderer', () => {
    const registrations = [];
    const ClusterSurface = () => {};
    const { autoPlayPlatform } = loadModule('../../auto-play-platform.ios.js', {
        '@shared/automotive/carplay-platform.js': { createCarPlayPlatform },
        './map/carplay-e2e-fixture': {
            getCarPlayE2EVoice: (voice) => voice,
        },
        './auto-play-carplay-voice-search': {
            createCarPlayVoiceSearchController: () => ({ cancel() {} }),
        },
        './auto-play-search-template-lifecycle': {
            prepareCarPlaySearchMap() {},
        },
        './carplay-dashboard-surface': { CarPlayDashboardSurface() {} },
        './carplay-map-surface': { CarPlayMapSurface() {} },
        './auto-play-cluster-surface': {
            AutoPlayClusterSurface: ClusterSurface,
        },
        '../car-display-config': require('../../../car-display-config.js'),
    });
    autoPlayPlatform.registerPlatformListeners({
        autoPlayModule: {
            AutoPlayCluster: {
                setComponent: async (component) =>
                    registrations.push(component),
            },
            CarPlayDashboard: {
                setComponent() {},
                setButtons() {},
                addListener() {},
            },
            ErrorUtil: { isVoiceInputCanceledError() {} },
            HybridAutoPlay: { addListenerRenderState() {} },
        },
        getPrimaryLocations: () => ({}),
        makeGlyphImage: (name) => name,
        onDashboardAction() {},
        onSessionRenderState() {},
        onVoiceNavigation() {},
    });
    assert.deepEqual(registrations, [ClusterSurface]);
});
