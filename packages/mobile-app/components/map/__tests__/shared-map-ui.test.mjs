import assert from 'node:assert/strict';
import test from 'node:test';
import { getLocationAcquisitionPresentation } from '../location-acquisition-state.js';
import * as offline from '../offline-map-utils.js';
import { createHookHarness, loadTourModule } from './tour-test-helpers.mjs';

test('DAF overlays keep their positions relative to route lines and the location puck', () => {
    const { NavigationMapCanvas } = loadTourModule(
        new URL(
            '../../../../../packages/map-ui/map-canvas.js',
            import.meta.url,
        ),
        { './route-layers': { RouteLayers: 'RouteLayers' } },
    );
    const render = (routeLayers) =>
        NavigationMapCanvas({
            MapView: 'MapView',
            baseLayers: 'base',
            beforeRoute: 'debug',
            routeLayers,
            overlays: 'markers',
            children: ['puck', 'contribution'],
            mapLayerSlots: {},
        })
            .props.children.flat()
            .map((child) => child?.type ?? child);
    assert.deepEqual(render({}), [
        'base',
        'debug',
        'RouteLayers',
        'markers',
        'puck',
        'contribution',
    ]);
    assert.deepEqual(render(null), [
        'base',
        'debug',
        null,
        'markers',
        'puck',
        'contribution',
    ]);
});

test('location loss offers retry and a recovered fix returns to centering', () => {
    const lost = getLocationAcquisitionPresentation({
        hasUserLocation: false,
        isLocating: false,
        locationError: 'GPS unavailable',
    });
    assert.equal(lost.showRetry, true);
    assert.equal(lost.description, 'GPS unavailable');
    assert.equal(
        getLocationAcquisitionPresentation({
            hasUserLocation: false,
            isLocating: true,
        }).phase,
        'locating',
    );
    const found = getLocationAcquisitionPresentation({
        hasUserLocation: true,
        isLocating: false,
    });
    assert.equal(found.phase, 'centering');
    assert.equal(found.showRetry, false);
});

test('DAF reopens and replaces its installed offline pack under the same name', async (t) => {
    const hooks = createHookHarness();
    t.after(() => hooks.cleanup());
    const bounds = { sw: [-89, 42], ne: [-88, 43] };
    const styleURL = 'mapbox://styles/mapbox/standard';
    const name = 'driversagainstflock-offline-map';
    let pack = {
        metadata: {
            bounds,
            maxZoom: 12,
            styleURL,
            source: 'driversagainstflock',
        },
        pause: async () => {},
        status: async () => ({ state: 'complete', percentage: 100 }),
    };
    const reads = [];
    const deletes = [];
    const creations = [];
    const offlineManager = {
        setProgressEventThrottle() {},
        unsubscribe() {},
        async getPack(key) {
            reads.push(key);
            return key === name ? pack : null;
        },
        async deletePack(key) {
            deletes.push(key);
            pack = null;
        },
        async createPack(options) {
            creations.push(options);
            pack = {
                metadata: options.metadata,
                status: async () => ({ state: 'complete', percentage: 100 }),
            };
        },
    };
    const { useOfflineMapPack } = loadTourModule(
        new URL('../use-offline-map-pack.js', import.meta.url),
        {
            react: hooks.react,
            './offline-map-utils': offline,
            '@rnmapbox/maps': {
                offlineManager,
                OfflinePackDownloadState: { Complete: 'complete' },
            },
        },
    );
    const render = () =>
        hooks.render(() =>
            useOfflineMapPack({
                currentMapBounds: bounds,
                mapStyleURL: styleURL,
            }),
        );
    render();
    await new Promise((resolve) => setImmediate(resolve));
    let state = render();
    assert.deepEqual(state.selectedBounds, bounds);
    assert.equal(state.selectedMaxZoom, 12);
    assert.equal(state.hasOfflinePack, true);
    state.setSelectedMaxZoom(14);
    state = render();
    await state.handlePrimaryOfflineAction();
    assert.deepEqual(deletes, [name]);
    assert.equal(creations[0].name, name);
    assert.equal(creations[0].metadata.source, 'driversagainstflock');
    assert.equal(creations[0].metadata.maxZoom, 14);
    assert.deepEqual(reads, [name, name, name]);
});
