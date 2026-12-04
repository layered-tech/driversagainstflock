import { readMapCanvasSource } from './map-canvas-test-helpers.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from '@babel/parser';
import { createPresenceCameraDiagnostics } from '../alpr-presence-debug.js';
import {
    createLocationPuckCameraFollowLifecycle,
    getLocationPuckCameraFollowFallbackProps,
    waitForLocationPuckCameraFollowCommit,
} from '../location-puck-camera-follow-lifecycle.js';

const source = readFileSync(
    new URL('../../auto-play-map-surface-content.js', import.meta.url),
    'utf8',
);
const callbacks = source.slice(
    source.indexOf('    const focusPresenceCamera = useCallback('),
    source.indexOf('    const scheduleMarkerLoad = useCallback('),
);
const settle = () => new Promise((resolve) => setImmediate(resolve));
function harness({ environment = 'production' } = {}) {
    const events = [];
    const logs = [];
    const effects = [];
    let locked = false;
    let release;
    const viewportMetrics = { key: 'initial', cameraPadding: undefined };
    const refs = {
        isMapReadyRef: { current: true },
        isMountedRef: { current: true },
        cameraRef: {
            current: { setCamera: (camera) => events.push(['camera', camera]) },
        },
        presenceCameraGenerationRef: { current: 0 },
        manualMapGestureGenerationRef: { current: 0 },
        presenceCameraOwnerRef: { current: false },
        presenceCameraFocusRef: { current: null },
        presenceCameraDiagnosticsRef: {
            current: createPresenceCameraDiagnostics(),
        },
        viewportMetricsRef: { current: { cameraPadding: undefined } },
        presenceCameraReleaseRef: { current: null },
        presenceCameraCommitRef: { current: null },
        pendingCameraStopRef: { current: { camera: 'old' } },
        userLocationRef: { current: { latitude: 43, longitude: -88 } },
        presenceFollowModeRef: {
            current: {
                pauseUntilRecenter: () => events.push(['pause']),
                recenter: (location) => events.push(['recenter', location]),
            },
        },
        locationPuckCameraFollowReleaseRef: {
            current: (options) => {
                events.push(['release', options]);
                return options?.resumeFollow
                    ? Promise.resolve(false)
                    : new Promise((resolve) => {
                          release = resolve;
                      });
            },
        },
    };
    const values = {
        ...refs,
        APP_ENVIRONMENT: environment,
        console: { info: (value) => logs.push(value) },
        cameraUpdatesAreAllowed: () => !refs.presenceCameraOwnerRef.current,
        Platform: { OS: 'android' },
        useCallback: (callback) => callback,
        useEffect: (callback) => effects.push(callback),
        viewportMetrics,
        setPresenceCameraLockGeneration: (value) => {
            locked = value !== null;
        },
    };
    const api = new Function(
        ...Object.keys(values),
        `${source.slice(source.indexOf('    const getCameraUpdateGuard = useCallback('), source.indexOf('    const presenceFollowModeRef ='))}\n${source.slice(source.indexOf('    useEffect(() => {\n        viewportMetricsRef.current = viewportMetrics;'), source.indexOf('    const getViewportCameraPadding = useCallback('))}\n${callbacks}\nreturn { focusPresenceCamera, restorePresenceCamera, getCameraUpdateGuard };`,
    )(...Object.values(values));
    return {
        ...api,
        refs,
        events,
        logs,
        updateViewport: (padding) => {
            viewportMetrics.cameraPadding = padding;
            refs.viewportMetricsRef.current = { cameraPadding: padding };
            effects.forEach((effect) => effect());
        },
        get locked() {
            return locked;
        },
        commit: () => refs.presenceCameraCommitRef.current?.(true),
        release: () => release?.(true),
    };
}

test('E2E release retains a brief excursion even when the final camera is back on the ALPR', async () => {
    const h = harness({ environment: 'e2e' });
    const focus = { centerCoordinate: [-88, 43], pitch: 55, zoomLevel: 17 };
    const pending = h.focusPresenceCamera(focus, () => true);
    h.commit();
    await settle();
    h.release();
    await pending;
    const diagnostics = h.refs.presenceCameraDiagnosticsRef.current;
    for (const center of [
        [-88, 43],
        [-88, 43.002],
        [-88, 43],
    ]) {
        diagnostics.record({ properties: { center, zoom: 17, pitch: 55 } });
    }
    h.restorePresenceCamera();
    assert.equal(h.logs.length, 1);
    const proof = JSON.parse(
        h.logs[0].split('[E2E] presence-camera-released ')[1],
    );
    assert.equal(proof.centerOffsetMeters, 0);
    assert.equal(proof.offTargetSamples, 1);
    assert.ok(proof.maximumCenterOffsetMeters > 200);
});

test('focus waits for follow-disabled React commit and native release before applying the node camera', async () => {
    const h = harness();
    const camera = { centerCoordinate: [-88, 43], pitch: 55, zoomLevel: 17 };
    const pending = h.focusPresenceCamera(camera, () => true);
    assert.equal(h.locked, true);
    await settle();
    assert.equal(
        h.events.some(([type]) => type === 'release'),
        false,
    );
    h.commit();
    await settle();
    assert.equal(
        h.events.some(([type]) => type === 'release'),
        true,
    );
    assert.equal(
        h.events.some(([type]) => type === 'camera'),
        false,
    );
    h.release();
    assert.equal(await pending, true);
    assert.deepEqual(
        h.events.filter(([type]) => type === 'camera'),
        [['camera', camera]],
    );
    assert.equal(h.locked, true);
    h.restorePresenceCamera();
    assert.equal(h.locked, false);
    assert.deepEqual(h.events.at(-1), [
        'recenter',
        h.refs.userLocationRef.current,
    ]);
});

test('manual interruption before commit cancels a pending focus and does not resume following', async () => {
    const h = harness();
    const pending = h.focusPresenceCamera({}, () => true);
    h.restorePresenceCamera(true);
    h.commit();
    await settle();
    h.release();
    assert.equal(await pending, false);
    assert.equal(h.locked, false);
    assert.equal(
        h.events.some(([type]) => type === 'camera' || type === 'recenter'),
        false,
    );
});

test('presence uses the overview follow gate, including RNMapbox fallback after native failure', () => {
    const expression = source.match(
        /followIsEnabled:\s*([\s\S]*?),\n\s*followSpeedZoomEnabled/,
    )[1];
    const enabled = new Function(
        'drivingMapViewMode',
        'presenceCameraIsLocked',
        'DRIVING_MAP_VIEW_ROUTE_OVERVIEW',
        `return (${expression});`,
    );
    for (const [mode, locked, expected] of [
        ['perspective', false, true],
        ['perspective', true, false],
        ['route-overview', false, false],
        ['route-overview', true, false],
    ]) {
        const value = enabled(mode, locked, 'route-overview');
        assert.equal(value, expected);
        assert.equal(
            getLocationPuckCameraFollowFallbackProps({
                followProps: { enabled: value },
                mapIsReady: true,
                nativeFollowIsSupported: true,
                nativeFollowStatus: 'failed',
                platform: 'android',
            }).followUserLocation,
            expected,
        );
    }
});

test('GPS fixes update the puck but cannot start following or change zoom while confirmation owns the camera', async () => {
    const h = harness();
    const updates = [];
    const writes = [];
    const handlerSource = source.slice(
        source.indexOf('    const handleUserLocationUpdate = useCallback('),
        source.indexOf('    // While the Play Store auto-drive simulation'),
    );
    const values = {
        ...h.refs,
        useCallback: (callback) => callback,
        shouldAcceptLocationUpdate: () => true,
        getLocationUpdate: (location) => location,
        locationUpdateIsStale: () => false,
        getLocationCourseHeading: (location) => location.heading,
        getDrivingMotionState: ({ locationCourseHeading }) => ({
            courseHeading: locationCourseHeading,
        }),
        getLocationWithDrivingMotionState: ({ nextLocation }) => nextLocation,
        getSmoothedCourseHeading: (_old, next) => next,
        roadMatchedLocationWatchEnabledRef: { current: true },
        currentCourseHeadingRef: { current: 90 },
        currentCompassHeadingRef: { current: 90 },
        mapBrowsingContextIsActiveRef: { current: false },
        locationTrackingModeRef: { current: 'follow' },
        LOCATION_TRACKING_FOLLOW: 'follow',
        isDrivingMode: true,
        setUserLocation: (location) => updates.push(location),
        lockOnLocationMode: {
            handleLocationUpdate: () => {
                writes.push('lock-on');
                return false;
            },
        },
        followLocationMode: {
            start: () => writes.push('start'),
            handleLocationUpdate: () => writes.push('speed zoom'),
        },
    };
    const handleLocation = new Function(
        ...Object.keys(values),
        `${handlerSource}\nreturn handleUserLocationUpdate;`,
    )(...Object.values(values));
    const pending = h.focusPresenceCamera({}, () => true);
    for (let i = 0; i < 20; i++) {
        values.locationTrackingModeRef.current = i % 2 ? 'none' : 'follow';
        handleLocation({
            latitude: 43 + i * 0.0001,
            longitude: -88,
            speed: 20 + i / 10,
            heading: 90,
            recordedAt: 100000 + i * 1000,
        });
    }
    assert.equal(updates.length, 20);
    assert.deepEqual(writes, []);
    h.commit();
    await settle();
    h.release();
    assert.equal(await pending, true);
    h.restorePresenceCamera();
    assert.deepEqual(h.events.at(-1), ['recenter', updates.at(-1)]);
    values.locationTrackingModeRef.current = 'follow';
    handleLocation({
        latitude: 43.002,
        longitude: -88,
        recordedAt: 120000,
        heading: 90,
    });
    assert.deepEqual(writes, ['lock-on', 'speed zoom']);
});

test('Android Auto keeps the ALPR fixed while reframing for late host insets', async () => {
    const h = harness();
    const camera = {
        centerCoordinate: [-88, 43],
        pitch: 55,
        zoomLevel: 17,
        heading: 90,
        padding: {
            paddingTop: 0,
            paddingLeft: 0,
            paddingRight: 0,
            paddingBottom: 0,
        },
    };
    const pending = h.focusPresenceCamera(camera, () => true);
    h.commit();
    await settle();
    const padding = {
        paddingTop: 100,
        paddingLeft: 300,
        paddingRight: 20,
        paddingBottom: 40,
    };
    h.updateViewport(padding);
    assert.equal(
        h.events.some(([type]) => type === 'camera'),
        false,
    );
    h.release();
    assert.equal(await pending, true);
    assert.deepEqual(h.events.at(-1), ['camera', { ...camera, padding }]);
    const updatedPadding = { ...padding, paddingTop: 180 };
    h.updateViewport(updatedPadding);
    assert.deepEqual(
        h.events.filter(([type]) => type === 'camera'),
        [
            ['camera', { ...camera, padding }],
            ['camera', { ...camera, padding: updatedPadding }],
        ],
    );
    h.restorePresenceCamera(true);
    const eventCount = h.events.length;
    h.updateViewport(padding);
    assert.equal(h.events.length, eventCount);
});

test('a bounds fit started before confirmation cannot overwrite it after native release', async () => {
    const h = harness();
    let releaseFit;
    const camera = { centerCoordinate: [-88.1, 43.1] };
    const values = {
        ...h.refs,
        useCallback: (callback) => callback,
        AUTO_PLAY_ROUTE_PREVIEW_CAMERA_FIT_DURATION_MS: 500,
        getCameraPadding: (padding) => padding,
        getViewportCameraPadding: () => ({}),
        mergeCameraPadding: (padding) => padding,
        getBoundsFitCameraStop: () => ({ zoomLevel: 12 }),
        isDrivingMode: true,
        followLocationMode: h.refs.presenceFollowModeRef.current,
        setTrackingMode: () => {},
        markerLoadsEnabledRef: { current: true },
        currentZoomRef: { current: 17 },
        getCameraUpdateGuard: h.getCameraUpdateGuard,
    };
    const fitSource = source.slice(
        source.indexOf('    const fitCameraToBounds = useCallback('),
        source.indexOf('    const pauseFollowForManualMapGesture'),
    );
    const fit = new Function(
        ...Object.keys(values),
        `${fitSource}\nreturn fitCameraToBounds;`,
    )(...Object.values(values));
    const originalRelease = h.refs.locationPuckCameraFollowReleaseRef.current;
    h.refs.locationPuckCameraFollowReleaseRef.current = () =>
        new Promise((resolve) => {
            releaseFit = resolve;
        });
    const fitting = fit({});
    h.refs.locationPuckCameraFollowReleaseRef.current = originalRelease;
    const focusing = h.focusPresenceCamera(camera, () => true);
    h.commit();
    await settle();
    h.release();
    assert.equal(await focusing, true);
    releaseFit(true);
    assert.equal(await fitting, false);
    assert.deepEqual(
        h.events.filter(([type]) => type === 'camera'),
        [['camera', camera]],
    );
});

for (const finishAfterDismissal of [false, true]) {
    test(`location hydration cannot restore an obsolete owner (dismissed: ${finishAfterDismissal})`, async () => {
        const h = harness();
        let finishLocation;
        const started = [];
        const values = {
            ...h.refs,
            getCameraUpdateGuard: h.getCameraUpdateGuard,
            Location: {
                getForegroundPermissionsAsync: async () => ({ granted: true }),
            },
            hasPreciseLocation: () => true,
            isActive: true,
            setLocationAccessGranted: () => {},
            setLocationError: () => {},
            locationUpdatesEnabledRef: { current: true },
            findCurrentLocation: () =>
                new Promise((resolve) => {
                    finishLocation = resolve;
                }),
            isDrivingModeRef: { current: true },
            mapBrowsingContextIsActiveRef: { current: false },
            followLocationMode: { start: (value) => started.push(value) },
            lockOnLocationMode: { start: (value) => started.push(value) },
        };
        const hydrationSource = source.slice(
            source.indexOf('        async function hydrateLocationAccess()'),
            source.indexOf('        hydrateLocationAccess();'),
        );
        const hydrate = new Function(
            ...Object.keys(values),
            `${hydrationSource}\nreturn hydrateLocationAccess;`,
        )(...Object.values(values));
        const hydrating = hydrate();
        await settle();
        const focusing = h.focusPresenceCamera({}, () => true);
        h.commit();
        await settle();
        h.release();
        assert.equal(await focusing, true);
        if (finishAfterDismissal) h.restorePresenceCamera(true);
        finishLocation({ latitude: 43, longitude: -88 });
        await hydrating;
        assert.deepEqual(started, []);
    });
}

test('replacement confirmation and unmount cancel obsolete focus requests', async () => {
    const h = harness();
    const first = h.focusPresenceCamera({ zoomLevel: 14 }, () => true);
    h.restorePresenceCamera(true);
    const second = h.focusPresenceCamera({ zoomLevel: 17 }, () => true);
    h.commit();
    await settle();
    h.release();
    assert.equal(await first, false);
    assert.equal(await second, true);
    assert.deepEqual(
        h.events.filter(([type]) => type === 'camera'),
        [['camera', { zoomLevel: 17 }]],
    );
    h.restorePresenceCamera(true);
    const third = h.focusPresenceCamera({}, () => true);
    h.commit();
    await settle();
    h.refs.isMountedRef.current = false;
    h.release();
    assert.equal(await third, false);
    assert.equal(h.events.filter(([type]) => type === 'camera').length, 1);
});

for (const [name, end, args] of [
    ['handleZoomPress', 'handleMarkerSourcePress', [1]],
    ['handleMarkerSourcePress', 'refreshLocationPermission', [{}]],
    ['handleLocationRecenterPress', 'handleLocationTrackingPress', []],
    ['handleDrivingRecenterPress', 'fitCameraToBounds', []],
    ['pauseFollowForManualMapGesture', 'fitDrivingCameraToBounds', []],
]) {
    test(`${name} cannot release or move the confirmation camera`, async () => {
        const section = source.slice(
            source.indexOf(`    const ${name} = useCallback`),
            source.indexOf(`    const ${end} = useCallback`),
        );
        const statement = parse(section, {
            sourceType: 'module',
            plugins: ['jsx'],
        }).program.body[0];
        const handler = statement.declarations[0].init.arguments[0];
        const callbackSource = section.slice(handler.start, handler.end);
        const dependencies = {
            presenceCameraOwnerRef: { current: true },
            cameraUpdatesAreAllowed: () => false,
            presenceInterruptRef: {
                current: () => assert.fail('released confirmation'),
            },
            getCameraUpdateGuard: () => () => false,
        };
        const callback = new Function(
            ...Object.keys(dependencies),
            `return (${callbackSource});`,
        )(...Object.values(dependencies));
        await callback(...args);
    });
}

for (const [name, end, args] of [
    ['handlePan', 'handleZoomGesture', [{ x: 30, y: 20 }]],
    ['handleZoomGesture', 'isFollowing', [{ x: 200, y: 100 }, 2]],
]) {
    test(`${name} ignores gestures while locked and gestures queued before lock`, async () => {
        for (const wasAlreadyLocked of [false, true]) {
            let finishRelease;
            const generation = { current: 1 };
            const section = source.slice(
                source.indexOf(`    const ${name} = useCallback`),
                source.indexOf(`    const ${end} =`),
            );
            const callbackSource = section.slice(
                section.indexOf('useCallback(') + 12,
            );
            const values = {
                markerLoadsEnabledRef: { current: true },
                manualMapGestureGenerationRef: generation,
                pauseFollowForManualMapGesture: () =>
                    wasAlreadyLocked
                        ? Promise.resolve(false)
                        : new Promise((resolve) => {
                              finishRelease = resolve;
                          }),
                cameraRef: {
                    current: {
                        moveBy: () => assert.fail('panned locked camera'),
                        scaleBy: () => assert.fail('zoomed locked camera'),
                    },
                },
            };
            const callback = new Function(
                ...Object.keys(values),
                `return (${callbackSource.slice(0, callbackSource.lastIndexOf('},') + 1)});`,
            )(...Object.values(values));
            const pending = callback(...args);
            if (!wasAlreadyLocked) {
                generation.current += 1;
                finishRelease(true);
            }
            await pending;
        }
    });
}

test('native touch gestures and the compass cannot bypass the confirmation lock', () => {
    const canvas = readMapCanvasSource();
    for (const prop of [
        'scrollEnabled',
        'zoomEnabled',
        'rotateEnabled',
        'pitchEnabled',
        'compassEnabled',
    ]) {
        const expression = canvas.match(new RegExp(`${prop}=\\{([^}]+)\\}`))[1];
        const enabled = new Function(
            'cameraIsLocked',
            'isDrivingMode',
            'hideCompassDuringNavigation',
            `return (${expression});`,
        );
        assert.equal(enabled(true, true, false), false, prop);
        assert.equal(enabled(false, true, false), true, prop);
    }
    const context = readFileSync(
        new URL('../map-screen-context.js', import.meta.url),
        'utf8',
    );
    assert.match(context, /cameraIsLocked: controller\.presenceCameraIsLocked/);
});

for (const platform of ['android', 'ios']) {
    test(`${platform} repeatedly focuses and restores confirmation while handset frames are paused`, async () => {
        const h = harness();
        const mapViewRef = { current: { id: 'automotive-map' } };
        let nativeIsFollowing = false;
        const lifecycle = createLocationPuckCameraFollowLifecycle({
            canFollow: () => !h.refs.presenceCameraOwnerRef.current,
            configureCameraFollow: async (_mapView, props) => {
                nativeIsFollowing = props.enabled;
                return true;
            },
            verifyCameraFollow: async () => nativeIsFollowing,
            waitForCameraCommit: () =>
                waitForLocationPuckCameraFollowCommit({
                    platform,
                    waitForFrameCommit: () => new Promise(() => {}),
                }),
        });
        const resume = () =>
            lifecycle.request({
                attachmentKey: 1,
                followProps: { enabled: true },
                force: true,
                mapViewRef,
            });
        h.refs.locationPuckCameraFollowReleaseRef.current = (options) =>
            options?.resumeFollow
                ? resume()
                : lifecycle.release({ attachmentKey: 1, mapViewRef });
        const timeout = Symbol('timed-out');
        const withinDeadline = async (operation) => {
            let timer;
            const result = await Promise.race([
                operation,
                new Promise((resolve) => {
                    timer = setTimeout(() => resolve(timeout), 100);
                }),
            ]);
            clearTimeout(timer);
            assert.notEqual(
                result,
                timeout,
                'confirmation handoff must finish without handset frames',
            );
            return result;
        };
        for (let event = 0; event < 3; event += 1) {
            // A native activation in flight must also release for confirmation.
            const following = resume();
            await settle();
            const camera = {
                centerCoordinate: [-88 + event * 0.001, 43],
                zoomLevel: 17,
            };
            const focusing = h.focusPresenceCamera(camera, () => true);
            h.commit();
            assert.equal(await withinDeadline(focusing), true);
            await withinDeadline(following);
            assert.equal(nativeIsFollowing, false);
            assert.equal(h.locked, true);
            assert.deepEqual(h.events.at(-1), ['camera', camera]);
            h.restorePresenceCamera();
            await settle();
            assert.equal(h.locked, false);
            assert.equal(nativeIsFollowing, true);
        }
        assert.equal(h.events.filter(([type]) => type === 'camera').length, 3);
    });
}

test('Android fallback idle acknowledgement reads the native viewport on the main queue', () => {
    const android = readFileSync(
        new URL(
            '../../../modules/map-location-puck/android/src/main/java/expo/modules/maplocationpuck/MapLocationPuckModule.kt',
            import.meta.url,
        ),
        'utf8',
    );
    assert.match(
        android,
        /AsyncFunction\("isLocationPuckCameraIdle"\) \{ viewTag: Int ->[\s\S]*?val mapView = requireMapView\(viewTag\)[\s\S]*?mapView\.mapView\.viewport\.status is ViewportStatus\.Idle[\s\S]*?\}\.runOnQueue\(Queues\.MAIN\)/,
    );
});
