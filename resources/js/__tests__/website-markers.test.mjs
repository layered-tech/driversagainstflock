import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL, URLSearchParams } from 'node:url';
import test from 'node:test';
import { createWebsiteMarkerLoader } from '../website-markers.js';
import {
    loadMarkerCoverage,
    markerDimensions,
    MILES_PER_DEGREE,
} from '@shared/map-ui/camera/marker-coverage.js';

function view(width, height, west = 0) {
    const half = height / 2 / MILES_PER_DEGREE;
    return {
        getSouthWest: () => ({ lng: west, lat: -half }),
        getNorthEast: () => ({
            lng: west + width / MILES_PER_DEGREE,
            lat: half,
        }),
    };
}

const dense = { status: 422, data: { code: 'marker_area_too_dense' } };
const ok = (points, metadata = {}) => ({
    status: 200,
    data: { points, ...metadata },
});
const marker = (osm_id, osm_version = 1) => ({
    properties: { osm_id, osm_version },
});
function harness(fetchArea) {
    const shown = [];
    let failures = 0;
    const loader = createWebsiteMarkerLoader({
        fetchArea,
        show: (points) => shown.push(points),
        loading() {},
        failed: () => failures++,
    });
    return { ...loader, shown, failures: () => failures };
}

test('only the current viewport can publish after a nationwide/local switch', async (t) => {
    const requests = [];
    const loader = harness(
        (area, signal) =>
            new Promise((resolve) => requests.push({ area, signal, resolve })),
    );
    t.after(loader.pause);
    const wide = loader.update(view(31, 15));
    assert.equal(requests[0].area, null);
    const local = loader.update(view(30, 30));
    assert.equal(requests[0].signal.aborted, true);
    assert.equal(requests[1].area.mode, 'browsing');
    requests[1].resolve(ok([marker(1)]));
    await local;
    requests[0].resolve(ok([]));
    await wide;
    assert.deepEqual(loader.shown, [[marker(1)]]);
    const national = loader.update(view(15, 31));
    await loader.update(view(70, 70));
    assert.equal(requests.length, 3);
    requests[2].resolve(ok([marker(2)]));
    await national;
    await loader.update(view(100, 100));
    assert.equal(requests.length, 3);
    assert.deepEqual(loader.shown.at(-1), [marker(2)]);
});

test('stationary views refresh by original age, pause, resume, and skip polling the nationwide file', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 100000 });
    let count = 0;
    const loader = harness(async () =>
        ok([marker(++count)], { age_ms: count === 1 ? 55000 : 0 }),
    );
    t.after(loader.pause);
    await loader.update(view(10, 10));
    t.mock.timers.tick(4999);
    assert.equal(count, 1);
    t.mock.timers.tick(1);
    await new Promise(globalThis.setImmediate);
    assert.equal(count, 2);
    loader.pause();
    t.mock.timers.tick(60001);
    assert.equal(count, 2);
    await loader.update(view(10, 10));
    assert.equal(count, 3);
    await loader.update(view(32, 5));
    t.mock.timers.tick(180000);
    assert.equal(count, 4);
});

test('a missing snapshot or failed local response leaves the previous markers visible', async (t) => {
    let n = 0;
    const loader = harness(async () =>
        ++n === 1 ? ok([marker(4)]) : { status: 503, data: {} },
    );
    t.after(loader.pause);
    await loader.update(view(15, 15));
    await loader.update(view(70, 70));
    await loader.update(view(16, 16));
    assert.deepEqual(loader.shown, [[marker(4)]]);
    assert.equal(loader.failures(), 2);
});

test('merges every dense quadrant at the date line by newest OSM version', async (t) => {
    const requests = [];
    const loader = harness(async (bounds) => {
        requests.push(bounds);
        if (requests.length === 1) return dense;
        return ok([marker(1, 6 - requests.length), marker(requests.length)], {
            bounds,
        });
    });
    t.after(loader.pause);
    await loader.update(view(20, 20, 179.9));
    assert.equal(requests.length, 5);
    assert.ok(requests[0].sw_lng > requests[0].ne_lng);
    for (const part of requests.slice(1)) {
        assert.ok(Math.abs(markerDimensions(part).width - 10) < 0.01);
    }
    assert.deepEqual(loader.shown, [
        [marker(1, 4), marker(2), marker(3), marker(4), marker(5)],
    ]);
});

test('rejects reduced areas, partial results and repeated overflow without uncontrolled retries', async () => {
    const bounds = { sw_lng: 0, sw_lat: 0, ne_lng: 0.1, ne_lat: 0.1 };
    for (const request of [
        () => ok([], { reduced: true }),
        () => ok([], { bounds: { ...bounds, ne_lng: 0.05 } }),
        (i) => (i === 1 ? dense : i === 3 ? { status: 500 } : ok([])),
        () => dense,
    ]) {
        let count = 0;
        await assert.rejects(
            loadMarkerCoverage(
                bounds,
                async () => request(++count),
                new globalThis.AbortController().signal,
            ),
        );
        assert.ok(count <= 9);
    }
});

test('a link to a camera resolves by OSM ID when the local marker arrives', async (t) => {
    const source = readFileSync(
        new URL('../Pages/Map.vue', import.meta.url),
        'utf8',
    );
    const context = {
        window: {
            location: { search: '?marker=old-1&osm_id=42&lng=-88&lat=43' },
        },
        URLSearchParams,
        normalizeLngLat: (coordinates) => coordinates.map(Number),
        arrayProperty: (nodes) => nodes ?? [],
        setSelectedMarkerFromFeature: (feature) => selected.push(feature),
    };
    const selected = [];
    const apply = new Function(
        ...Object.keys(context),
        `
        ${source.slice(source.indexOf('function initialSelectedMarkerFromUrl'), source.indexOf('function initialSelectedMarkerValue'))}
        ${source.slice(source.indexOf('function reconcilePendingSelectedMarker'), source.indexOf('function syncMarkerSources'))}
        const link = initialSelectedMarkerFromUrl();
        const pendingSelectedMarkerId = {value:link.id};
        const pendingSelectedMarkerOsmId = {value:link.osmId};
        const markerFeatures = {value:{features:[]}};
        return (points) => {
            markerFeatures.value.features = points;
            reconcilePendingSelectedMarker();
        };
    `,
    )(...Object.values(context));
    const loader = createWebsiteMarkerLoader({
        fetchArea: async (area) => ok(area ? [marker(42)] : []),
        show: apply,
        loading() {},
        failed: () => assert.fail('unexpected marker failure'),
    });
    t.after(loader.pause);
    await loader.update(view(45, 40));
    assert.deepEqual(selected, []);
    await loader.update(view(10, 10));
    assert.deepEqual(selected, [marker(42)]);
});
