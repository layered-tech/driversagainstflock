import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { normalizeLongitude } from '@shared/navigation-core/coordinates.js';
import { createMarkerCache, MARKER_CACHE_FRESH_MS } from '../marker-cache.js';
import * as boundsHelpers from '../marker-load-bounds.js';
import * as markerMerge from '../marker-point-merge.js';
import * as coverage from '@shared/map-ui/camera/marker-coverage.js';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const { parse } = require('@babel/parser');
const sourceAt = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const geoSource = sourceAt('../geo.js');
const geoFunctions = parse(geoSource, { sourceType: 'module' })
    .program.body.map((node) => node.declaration ?? node)
    .filter((node) =>
        [
            'getLongitudeSpanDegrees',
            'getMarkerBoundsKey',
            'getMarkerRequestBoundsSpan',
        ].includes(node.id?.name),
    )
    .map((node) => geoSource.slice(node.start, node.end))
    .join('\n');
const geo = new Function(
    'normalizeLongitude',
    `${geoFunctions}\nreturn { getMarkerBoundsKey, getMarkerRequestBoundsSpan };`,
)(normalizeLongitude);

function createHarness({
    stored = null,
    readCache,
    product = require('@shared/mobile-app/product'),
} = {}) {
    const timers = new Map();
    const requests = [];
    const cleanups = [];
    let timerId = 0;
    const dependencies = {
        '@shared/mobile-app/product': product,
        react: {
            useRef: () => ({ current: null }),
            useSyncExternalStore: (subscribe, getSnapshot) => {
                cleanups.push(subscribe(() => {}));
                return getSnapshot;
            },
        },
        '../../lib/mobile-user': {
            fetchMobileApi: (url, options) =>
                new Promise((resolve, reject) =>
                    requests.push({ url, ...options, resolve, reject }),
                ),
        },
        '../../lib/private-cache-storage': {
            getPrivateCacheItem: readCache ?? (async () => stored),
            setPrivateCacheItem: async (_, value) => {
                stored = value;
            },
        },
        './marker-cache': { createMarkerCache, MARKER_CACHE_FRESH_MS },
        '../../lib/crashlytics': { addCrashlyticsLog: () => {} },
        './api-mocks': { mapApiMocksAreEnabled: () => false },
        './config': {
            buildApiURL: (route, bounds) =>
                `https://example.test/api/${route}?${new URLSearchParams(bounds)}`,
        },
        './constants': {
            MARKER_LOAD_DEBOUNCE_MS: 200,
            MARKER_LOADING_MIN_VISIBLE_MS: 500,
        },
        './geo': { ...boundsHelpers, ...geo },
        './marker-point-merge': markerMerge,
        '@shared/map-ui/camera/marker-coverage.js': coverage,
    };
    const { code } = transformSync(sourceAt('../use-marker-loader.js'), {
        babelrc: false,
        configFile: false,
        plugins: ['@babel/plugin-transform-modules-commonjs'],
    });
    const module = { exports: {} };
    new Function(
        'require',
        'module',
        'exports',
        'setTimeout',
        'clearTimeout',
        code,
    )(
        (name) => {
            assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
            return dependencies[name];
        },
        module,
        module.exports,
        (callback, delay = 0) => {
            timers.set(++timerId, { callback, delay });
            return timerId;
        },
        (id) => timers.delete(id),
    );
    return {
        ...module.exports,
        requests,
        cleanups,
        timers,
        async flushTimers(maxDelay = Infinity) {
            const pending = [...timers.entries()].filter(
                ([, timer]) => timer.delay <= maxDelay,
            );
            pending.forEach(([id]) => timers.delete(id));
            pending.forEach(([, timer]) => timer.callback());
            await new Promise(setImmediate);
        },
        async respond(index, points) {
            requests[index].resolve({
                ok: true,
                status: 200,
                json: async () => ({ points: { data: points } }),
            });
            await new Promise(setImmediate);
        },
    };
}

const bounds = boundsHelpers.getDrivingMarkerRequiredBounds({
    latitude: 41.88,
    longitude: -87.63,
});
const marker = {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [-87.63, 41.88] },
    properties: { osm_id: 123 },
};

test('both car surfaces use one API request and the exact same marker snapshot', async () => {
    const harness = createHarness();
    const center = harness.useMarkerLoader({ shared: true });
    const cluster = harness.useMarkerLoader({ shared: true });
    assert.strictEqual(center, cluster);
    center().scheduleMarkerLoad(bounds, 0);
    cluster().scheduleMarkerLoad(bounds, 0);
    assert.equal(harness.timers.size, 1, 'coalesce pending requests');
    await harness.flushTimers();
    cluster().scheduleMarkerLoad(bounds, 0);
    assert.equal(harness.requests.length, 1, 'coalesce in-flight requests');
    assert.equal(new URL(harness.requests[0].url).pathname, '/api/markers');
    await harness.respond(0, [marker]);
    assert.strictEqual(center(), cluster());
    assert.deepEqual(center().markerPoints, [marker]);
    assert.ok(cluster().markerCoverage);
    center().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 1, 'reuse loaded coverage');
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('either screen can disconnect during the shared request without aborting the remaining screen', async () => {
    for (const disconnectIndex of [0, 1]) {
        const harness = createHarness();
        const center = harness.useMarkerLoader({ shared: true });
        const cluster = harness.useMarkerLoader({ shared: true });
        center().scheduleMarkerLoad(bounds, 0);
        await harness.flushTimers();
        harness.cleanups[disconnectIndex]();
        assert.equal(harness.requests[0].signal.aborted, false);
        await harness.respond(0, [marker]);
        assert.deepEqual(cluster().markerPoints, [marker]);
        const reconnected = harness.useMarkerLoader({ shared: true });
        assert.strictEqual(reconnected().markerPoints, center().markerPoints);
        harness.cleanups[1 - disconnectIndex]();
        harness.cleanups[2]();
        assert.equal(harness.timers.size, 0);
    }
});

test('last disconnect cancels requests and stale responses cannot replace reconnected data', async () => {
    const harness = createHarness();
    const center = harness.useMarkerLoader({ shared: true });
    center().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    harness.cleanups[0]();
    assert.equal(harness.requests[0].signal.aborted, true);
    const reconnected = harness.useMarkerLoader({ shared: true });
    reconnected().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    await harness.respond(1, [marker]);
    await harness.respond(0, []);
    assert.deepEqual(reconnected().markerPoints, [marker]);
    harness.cleanups[1]();
});

test('request errors allow recovery through the other screen and local phone loaders stay isolated', async () => {
    const harness = createHarness();
    const center = harness.useMarkerLoader({ shared: true });
    const cluster = harness.useMarkerLoader({ shared: true });
    const phone = harness.useMarkerLoader();
    center().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    harness.requests[0].reject(new Error('offline'));
    await new Promise(setImmediate);
    assert.equal(cluster().markerLoadError, 'Markers could not be loaded.');
    cluster().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    await harness.respond(1, [marker]);
    assert.equal(center().markerLoadError, '');
    assert.deepEqual(center().markerPoints, [marker]);
    assert.deepEqual(phone().markerPoints, []);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('the common car surface owns an independent viewport loader', () => {
    assert.match(
        sourceAt('../../auto-play-map-surface-content.js'),
        /const markerLoader = useMarkerLoader\(\)/,
    );
});

test('three display viewports can load and pan without cancelling or replacing each other', async () => {
    const harness = createHarness();
    const displays = Array.from({ length: 3 }, () => harness.useMarkerLoader());
    const viewports = [
        bounds,
        ...[42, 43].map((latitude) =>
            boundsHelpers.getDrivingMarkerRequiredBounds({
                latitude,
                longitude: -88,
            }),
        ),
    ];
    displays.forEach((display, index) =>
        display().scheduleMarkerLoad(viewports[index], 0),
    );
    await harness.flushTimers();
    assert.equal(harness.requests.length, 3);
    assert.ok(harness.requests.every((request) => !request.signal.aborted));
    for (const index of [2, 0, 1]) {
        await harness.respond(index, [{ ...marker, id: index }]);
    }
    displays.forEach((display, index) =>
        assert.equal(display().markerPoints[0].id, index),
    );
    displays[0]().scheduleMarkerLoad(
        boundsHelpers.getDrivingMarkerRequiredBounds({
            latitude: 44,
            longitude: -89,
        }),
        0,
    );
    await harness.flushTimers();
    await harness.respond(3, [{ ...marker, id: 'panned-phone' }]);
    assert.equal(displays[0]().markerPoints[0].id, 'panned-phone');
    assert.equal(displays[1]().markerPoints[0].id, 1);
    assert.equal(displays[2]().markerPoints[0].id, 2);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('rapid pans keep one request active and load only the latest queued area', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    const middle = boundsHelpers.getDrivingMarkerRequiredBounds({
        latitude: 42,
        longitude: -87.63,
    });
    const latest = boundsHelpers.getDrivingMarkerRequiredBounds({
        latitude: 43,
        longitude: -87.63,
    });

    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    phone().scheduleMarkerLoad(middle, 0);
    await harness.flushTimers(1000);
    phone().scheduleMarkerLoad(latest, 0);
    await harness.flushTimers(1000);

    assert.equal(harness.requests.length, 1);
    assert.equal(harness.requests[0].signal.aborted, false);
    await harness.respond(0, [{ ...marker, id: 'superseded' }]);
    assert.deepEqual(phone().markerPoints, []);
    await harness.flushTimers(1000);

    assert.equal(harness.requests.length, 2);
    assert.equal(
        new URL(harness.requests[1].url).searchParams.get('sw_lat'),
        String(boundsHelpers.expandBoundsForMarkerRequest(latest).sw_lat),
    );
    const returningDisplay = harness.useMarkerLoader();
    returningDisplay().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 2, 'cache the completed older area');
    assert.equal(returningDisplay().markerPoints[0].id, 'superseded');
    assert.deepEqual(phone().markerPoints, []);
    await harness.respond(1, [{ ...marker, id: 'latest' }]);
    assert.equal(phone().markerPoints[0].id, 'latest');
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('independent displays share compatible downloads but keep independent state', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    const car = harness.useMarkerLoader();

    phone().scheduleMarkerLoad(
        {
            sw: bounds.sw.map((coordinate) => coordinate - 0.02),
            ne: bounds.ne.map((coordinate) => coordinate + 0.02),
        },
        0,
    );
    car().scheduleMarkerLoad({ sw: bounds.sw, ne: bounds.ne }, 0);
    await harness.flushTimers();

    assert.equal(harness.requests.length, 1);
    harness.cleanups[0]();
    assert.equal(harness.requests[0].signal.aborted, false);
    await harness.respond(0, [marker]);
    assert.deepEqual(car().markerPoints, [marker]);
    assert.deepEqual(phone().markerPoints, []);
    harness.cleanups[1]();
    assert.equal(harness.requests[0].signal.aborted, false);
});

test('the last independent consumer disconnect aborts the shared download and rejects late data', async () => {
    for (const disconnectOrder of [
        [0, 1],
        [1, 0],
    ]) {
        const harness = createHarness();
        const displays = [harness.useMarkerLoader(), harness.useMarkerLoader()];
        displays.forEach((display) => display().scheduleMarkerLoad(bounds, 0));
        await harness.flushTimers(1000);
        assert.equal(harness.requests.length, 1);
        harness.cleanups[disconnectOrder[0]]();
        assert.equal(harness.requests[0].signal.aborted, false);
        harness.cleanups[disconnectOrder[1]]();
        assert.equal(harness.requests[0].signal.aborted, true);
        assert.equal(harness.timers.size, 0);

        const reconnected = harness.useMarkerLoader();
        reconnected().scheduleMarkerLoad(bounds, 0);
        await harness.flushTimers(1000);
        assert.equal(harness.requests.length, 2);
        await harness.respond(1, [marker]);
        await harness.respond(0, []);
        assert.deepEqual(reconnected().markerPoints, [marker]);
        harness.cleanups[2]();
    }
});

test('returning to the active area drops queued work without restarting the download', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    phone().scheduleMarkerLoad(
        boundsHelpers.getDrivingMarkerRequiredBounds({
            latitude: 44,
            longitude: -89,
        }),
        0,
    );
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 1);
    assert.equal(harness.requests[0].signal.aborted, false);
    await harness.respond(0, [marker]);
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 1);
    assert.deepEqual(phone().markerPoints, [marker]);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('repeated scheduling does not bypass marker retry backoff', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    harness.requests[0].reject(new Error('offline'));
    await new Promise(setImmediate);

    for (let index = 0; index < 5; index++) {
        phone().scheduleMarkerLoad(bounds, 0);
    }
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 1);

    await harness.flushTimers();
    assert.equal(harness.requests.length, 2);
    await harness.respond(1, [marker]);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('retry exhaustion stays bounded under repeated scheduling', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    harness.requests[0].reject(new Error('offline'));
    await new Promise(setImmediate);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 2);
    harness.requests[1].reject(new Error('still offline'));
    await new Promise(setImmediate);

    for (let index = 0; index < 5; index++) {
        phone().scheduleMarkerLoad(bounds, 0);
        await harness.flushTimers(1000);
    }
    assert.equal(harness.requests.length, 2);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 2, 'only one automatic retry');
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 3, 'recovery after backoff');
    await harness.respond(2, [marker]);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('a failed download retries only the latest queued area after backoff', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    const latest = boundsHelpers.getDrivingMarkerRequiredBounds({
        latitude: 44,
        longitude: -89,
    });
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    phone().scheduleMarkerLoad(latest, 0);
    harness.requests[0].reject(new Error('offline'));
    await new Promise(setImmediate);
    phone().scheduleMarkerLoad(latest, 0);
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 1);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 2);
    assert.equal(
        new URL(harness.requests[1].url).searchParams.get('sw_lat'),
        String(boundsHelpers.expandBoundsForMarkerRequest(latest).sw_lat),
    );
    await harness.respond(1, [marker]);
    assert.deepEqual(phone().markerPoints, [marker]);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('panning back into loaded coverage cancels the obsolete viewport request', async () => {
    for (const inFlight of [false, true]) {
        const harness = createHarness();
        const phone = harness.useMarkerLoader();
        phone().scheduleMarkerLoad(bounds, 0);
        await harness.flushTimers();
        await harness.respond(0, [marker]);
        await harness.flushTimers();
        phone().scheduleMarkerLoad(
            boundsHelpers.getDrivingMarkerRequiredBounds({
                latitude: 44,
                longitude: -89,
            }),
            0,
        );
        if (inFlight) await harness.flushTimers();
        phone().scheduleMarkerLoad(bounds, 0);
        await harness.flushTimers();
        if (inFlight) {
            assert.equal(harness.requests[1].signal.aborted, true);
            await harness.respond(1, []);
        } else {
            assert.equal(harness.requests.length, 1);
        }
        assert.deepEqual(phone().markerPoints, [marker]);
        assert.equal(phone().markersAreLoading, false);
        harness.cleanups.forEach((cleanup) => cleanup());
    }
});

test('shared marker updates notify both subscribers and reconnect reuses fresh coverage', async () => {
    const harness = createHarness();
    const loader = harness.createMarkerLoader();
    let centerUpdates = 0;
    let clusterUpdates = 0;
    const cleanupCenter = loader.subscribe(() => centerUpdates++);
    const cleanupCluster = loader.subscribe(() => clusterUpdates++);
    loader.getSnapshot().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    await harness.respond(0, [marker]);
    assert.ok(centerUpdates > 0);
    assert.equal(centerUpdates, clusterUpdates);
    await harness.flushTimers();
    assert.equal(loader.getSnapshot().markerLoadingIndicatorIsVisible, false);
    loader.getSnapshot().handleMarkerLoadingIndicatorHidden();
    assert.equal(loader.getSnapshot().renderMarkerLoadingIndicator, false);
    cleanupCenter();
    cleanupCluster();
    const cleanupReconnected = loader.subscribe(() => {});
    loader.getSnapshot().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 1);
    assert.deepEqual(loader.getSnapshot().markerPoints, [marker]);
    cleanupReconnected();
});

test('another display reuses downloaded coverage without sharing viewport state', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    await harness.respond(0, [marker]);
    const car = harness.useMarkerLoader();
    car().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 1);
    assert.deepEqual(car().markerPoints, [marker]);
    assert.notStrictEqual(phone, car);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('malformed responses preserve markers and remain retryable', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    await harness.respond(0, [marker]);
    const elsewhere = boundsHelpers.getDrivingMarkerRequiredBounds({
        latitude: 44,
        longitude: -89,
    });
    phone().scheduleMarkerLoad(elsewhere, 0);
    await harness.flushTimers();
    harness.requests[1].resolve({
        ok: true,
        json: async () => ({ message: 'unavailable' }),
    });
    await new Promise(setImmediate);
    assert.deepEqual(phone().markerPoints, [marker]);
    assert.equal(phone().markerLoadError, 'Markers could not be loaded.');
    phone().scheduleMarkerLoad(elsewhere, 0);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 3);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('a hung download times out and allows another request for the same bounds', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    await harness.flushTimers();
    assert.equal(harness.requests[0].signal.aborted, true);
    assert.equal(phone().markersAreLoading, false);
    assert.equal(phone().markerLoadError, 'Markers could not be loaded.');
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    await harness.respond(1, [marker]);
    await harness.respond(0, []);
    assert.deepEqual(phone().markerPoints, [marker]);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('contribution updates invalidate cached coverage before another display loads it', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    await harness.respond(0, [marker]);
    phone().upsertMarkerPoints([
        { ...marker, properties: { osm_id: 123, updated: true } },
    ]);
    assert.equal(phone().markerPoints[0].properties.updated, true);
    const car = harness.useMarkerLoader();
    car().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 2);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('contributions prevent shared in-flight responses from restoring invalidated coverage', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    const car = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    car().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 1);
    const updated = { ...marker, properties: { osm_id: 123, updated: true } };
    phone().upsertMarkerPoints([updated]);
    assert.equal(harness.requests[0].signal.aborted, false);
    await harness.respond(0, [marker]);
    assert.deepEqual(phone().markerPoints, [updated]);
    assert.deepEqual(car().markerPoints, []);
    const reconnected = harness.useMarkerLoader();
    reconnected().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 2, 'invalidated data is not cached');
    await harness.respond(1, [updated]);
    assert.deepEqual(reconnected().markerPoints, [updated]);
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('restart restores stale markers while an offline refresh fails, and retries without camera movement', async () => {
    const entry = {
        bounds: boundsHelpers.expandBoundsForMarkerRequest(bounds),
        points: [marker],
        loadedAt: Date.now() - MARKER_CACHE_FRESH_MS - 1000,
    };
    const harness = createHarness({ stored: JSON.stringify([entry]) });
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    assert.deepEqual(phone().markerPoints, [marker]);
    assert.equal(phone().markerCoverage.loadedAt, entry.loadedAt);
    harness.requests[0].reject(Error('offline'));
    await new Promise(setImmediate);
    assert.deepEqual(phone().markerPoints, [marker]);
    await harness.flushTimers();
    assert.equal(
        harness.requests.length,
        2,
        'automatic recovery without a pan',
    );
    await harness.respond(1, []);
    assert.deepEqual(
        phone().markerPoints,
        [],
        'successful empty area removes deleted cameras',
    );
    assert.equal(phone().markerLoadError, '');
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('late disk hydration cannot overwrite the newer viewport', async () => {
    let resolveCache;
    const harness = createHarness({
        readCache: () =>
            new Promise((resolve) => {
                resolveCache = resolve;
            }),
    });
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    const elsewhere = boundsHelpers.getDrivingMarkerRequiredBounds({
        latitude: 44,
        longitude: -89,
    });
    phone().scheduleMarkerLoad(elsewhere, 0);
    await harness.flushTimers();
    resolveCache(
        JSON.stringify([
            {
                bounds: boundsHelpers.expandBoundsForMarkerRequest(bounds),
                points: [marker],
                loadedAt: Date.now(),
            },
        ]),
    );
    await new Promise(setImmediate);
    assert.deepEqual(phone().markerPoints, []);
    assert.equal(harness.requests.length, 1);
    assert.equal(
        new URL(harness.requests[0].url).searchParams.get('sw_lat'),
        String(boundsHelpers.expandBoundsForMarkerRequest(elsewhere).sw_lat),
    );
    harness.cleanups.forEach((cleanup) => cleanup());
});

test('Navigator never schedules or hydrates ALPR markers on phone or car', async () => {
    const harness = createHarness({
        product: { slug: 'navigator' },
        readCache: () => assert.fail('unexpected camera cache read'),
    });
    for (const shared of [false, true]) {
        const loader = harness.useMarkerLoader({ shared });
        loader().scheduleMarkerLoad(bounds, 0);
        await harness.flushTimers();
        assert.equal(loader().markerPoints.length, 0);
    }
    assert.equal(harness.requests.length, 0);
});

const phoneView = (
    zoomLevel,
    cameraBounds = { sw: [-88.6, 41], ne: [-86.7, 43] },
) =>
    boundsHelpers.resolveMarkerLoadBounds({
        zoomLevel,
        cameraBounds,
        drivingFollowIsActive: false,
    });

test('the phone file cancels live work and keeps the confirmation inventory separate', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    await harness.respond(0, [marker]);
    phone().scheduleMarkerLoad(phoneView(8));
    await harness.flushTimers(1000);
    const url = new URL(harness.requests[1].url);
    assert.equal(url.searchParams.get('mode'), 'browsing');
    assert.equal(Number(url.searchParams.get('sw_lat')), 41);
    assert.equal(Number(url.searchParams.get('ne_lat')), 43);
    phone().scheduleMarkerLoad(phoneView(7.999));
    assert.equal(harness.requests[1].signal.aborted, true);
    await harness.respond(1, []);
    for (const zoom of [7, 6, 2]) {
        phone().scheduleMarkerLoad(phoneView(zoom));
        await harness.flushTimers();
    }
    assert.equal(harness.requests.length, 2);
    assert.equal(phone().markersAreLoading, false);
    assert.equal(phone().markerLoadError, '');
    assert.deepEqual(phone().drivingInventory.markerPoints, [marker]);
    phone().scheduleMarkerLoad(phoneView(8));
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 3);
    await harness.respond(2, []);
    assert.equal(phone().markerCoverage.bounds.mode, 'browsing');
    assert.deepEqual(phone().markerPoints, []);
    assert.deepEqual(phone().drivingInventory.markerPoints, [marker]);
    harness.cleanups[0]();
});

test('recentring immediately cancels an in-flight regional request', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(phoneView(8));
    await harness.flushTimers(1000);
    phone().scheduleMarkerLoad(bounds, 0);
    assert.equal(harness.requests[0].signal.aborted, true);
    await harness.flushTimers(1000);
    assert.equal(
        new URL(harness.requests[1].url).searchParams.get('mode'),
        'driving',
    );
    await harness.respond(1, [marker]);
    await harness.respond(0, []);
    assert.deepEqual(phone().markerPoints, [marker]);
    assert.equal(phone().markerCoverage.bounds.mode, 'driving');
    harness.cleanups[0]();
});

test('driving preempts a browsing retry and waits for GPS without using the horizon', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(phoneView(8));
    await harness.flushTimers(1000);
    harness.requests[0].reject(Error('offline'));
    await new Promise(setImmediate);
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers(1000);
    assert.equal(harness.requests.length, 2);
    assert.equal(phone().markerLoadError, '');
    phone().scheduleMarkerLoad(null);
    assert.equal(harness.requests[1].signal.aborted, true);
    await harness.respond(1, [marker]);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 2);
    assert.equal(phone().markerCoverage, null);
    harness.cleanups[0]();
});

test('a file view cancels both a pending live request and its retry timer', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(phoneView(8));
    phone().scheduleMarkerLoad(phoneView(7));
    await harness.flushTimers();
    assert.equal(harness.requests.length, 0);
    phone().scheduleMarkerLoad(phoneView(8));
    await harness.flushTimers(1000);
    harness.requests[0].reject(Error('offline'));
    await new Promise(setImmediate);
    assert.ok(phone().markerLoadError);
    phone().scheduleMarkerLoad(phoneView(7));
    await harness.flushTimers();
    assert.equal(harness.requests.length, 1);
    assert.equal(phone().markerLoadError, '');
    harness.cleanups[0]();
});

test('a tablet region splits across the dateline, retries density and only publishes the complete view', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    const view = phoneView(8, { sw: [178, -1], ne: [-178, 1] });
    phone().scheduleMarkerLoad(view);
    await harness.flushTimers(1000);
    harness.requests[0].resolve({
        ok: false,
        status: 422,
        json: async () => ({ code: 'marker_area_too_dense' }),
    });
    await new Promise(setImmediate);
    const version = (osm_version) => ({
        ...marker,
        properties: { osm_id: 123, osm_version },
    });
    for (let index = 1; index <= 4; index++) {
        assert.equal(phone().markerCoverage, null);
        await harness.respond(index, [version(index)]);
    }
    assert.equal(harness.requests.length, 5);
    for (const { url } of harness.requests) {
        const params = Object.fromEntries(new URL(url).searchParams);
        assert.equal(params.mode, 'browsing');
    }
    assert.deepEqual(phone().markerPoints, [version(4)]);
    assert.ok(
        boundsHelpers.markerRequestBoundsContainCameraBounds(
            phone().markerCoverage.bounds,
            view,
        ),
    );
    harness.cleanups[0]();
});

test('switching to the nationwide file hides live points and preserves confirmation inventory', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    assert.equal(
        new URL(harness.requests[0].url).searchParams.get('mode'),
        'driving',
    );
    await harness.respond(0, [marker]);
    phone().scheduleMarkerLoad({ sw: [-88, 42], ne: [-87.98, 42.05] }, 0);
    await harness.flushTimers(1000);
    assert.equal(
        new URL(harness.requests[1].url).searchParams.get('mode'),
        'browsing',
    );
    phone().scheduleMarkerLoad(phoneView(7), 0);
    assert.equal(harness.requests[1].signal.aborted, true);
    await harness.respond(1, [marker]);
    assert.equal(phone().markerLoadError, '');
    assert.deepEqual(phone().markerPoints, []);
    assert.equal(phone().markerCoverage, null);
    assert.deepEqual(phone().drivingInventory.markerPoints, [marker]);
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    assert.deepEqual(phone().markerPoints, [marker]);
    assert.equal(phone().markerLoadError, '');
    harness.cleanups[0]();
});

test('keeps verified edits until the reader catches up and then honors removal', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    const version = (osm_version) => ({
        ...marker,
        properties: { osm_id: 123, osm_version },
    });
    phone().upsertMarkerPoints([version(2)]);
    for (const [index, returned, expected] of [
        [0, [], [version(2)]],
        [1, [version(1)], [version(2)]],
        [2, [version(3)], [version(3)]],
        [3, [], []],
    ]) {
        phone().scheduleMarkerLoad(bounds, 0);
        await harness.flushTimers(1000);
        harness.requests[index].resolve({
            status: 200,
            ok: true,
            json: async () => ({ points: returned, age_ms: 60000 }),
        });
        await new Promise(setImmediate);
        assert.deepEqual(phone().markerPoints, expected);
    }
    harness.cleanups[0]();
});

test('a failed dense subarea preserves the previous complete coverage', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    phone().scheduleMarkerLoad(bounds, 0);
    await harness.flushTimers();
    await harness.respond(0, [marker]);
    const previous = phone().markerCoverage;
    phone().scheduleMarkerLoad(
        boundsHelpers.getDrivingMarkerRequiredBounds({
            latitude: 45,
            longitude: -90,
        }),
        0,
    );
    await harness.flushTimers(1000);
    harness.requests[1].resolve({
        ok: false,
        status: 422,
        json: async () => ({ code: 'marker_area_too_dense' }),
    });
    await new Promise(setImmediate);
    await harness.respond(2, []);
    harness.requests[3].reject(Error('offline'));
    await new Promise(setImmediate);
    assert.equal(phone().markerCoverage, previous);
    assert.deepEqual(phone().markerPoints, [marker]);
    assert.ok(phone().markerLoadError);
    harness.cleanups[0]();
});

test('the active map refreshes at expiry, retries offline, and stops while inactive', (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
    const { code } = transformSync(sourceAt('../use-marker-refresh.js'), {
        babelrc: false,
        configFile: false,
        plugins: ['@babel/plugin-transform-modules-commonjs'],
    });
    const cleanups = [];
    const dependencies = {
        react: {
            useRef: (current) => ({ current }),
            useEffect: (effect) => {
                const cleanup = effect();
                if (cleanup) cleanups.push(cleanup);
            },
        },
        '@shared/map-ui/camera/marker-coverage.js': coverage,
    };
    const exports = {};
    new Function('require', 'exports', code)((id) => dependencies[id], exports);
    const calls = [];
    const latestMapBoundsRef = { current: bounds };
    const mount = (enabled, markerFileIsActive = false) =>
        exports.useMarkerRefresh({
            enabled,
            markerFileIsActive,
            loadedAt: 45000,
            latestMapBoundsRef,
            scheduleMarkerLoad: (b) => calls.push(b),
        });
    mount(false);
    assert.equal(calls.length, 0);
    mount(true);
    assert.deepEqual(calls, [bounds]);
    t.mock.timers.tick(4999);
    assert.equal(calls.length, 1);
    latestMapBoundsRef.current = { sw: [0, 0], ne: [0.1, 0.1] };
    t.mock.timers.tick(1);
    assert.equal(calls[1], latestMapBoundsRef.current);
    t.mock.timers.tick(15000);
    assert.equal(calls.length, 3);
    cleanups.forEach((cleanup) => cleanup());
    t.mock.timers.tick(60000);
    assert.equal(calls.length, 3);
    mount(true, true);
    assert.equal(calls.length, 4, 'recheck camera on resume');
    t.mock.timers.tick(120000);
    assert.equal(
        calls.length,
        4,
        'the nationwide file does not poll the live API',
    );
});

test('zooming out a second time cancels a debounced return to local markers', async () => {
    const harness = createHarness();
    const phone = harness.useMarkerLoader();
    const wide = phoneView(7);
    phone().scheduleMarkerLoad(wide);
    phone().scheduleMarkerLoad(bounds);
    phone().scheduleMarkerLoad(wide);
    await harness.flushTimers();
    assert.equal(harness.requests.length, 0);
    assert.equal(phone().markerLoadError, '');
    harness.cleanups[0]();
});
