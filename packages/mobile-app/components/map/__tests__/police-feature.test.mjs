import assert from 'node:assert/strict';
import test from 'node:test';
import { createPoliceReportClient } from '@shared/map-alerts/police-api.js';
import { createBackgroundPoliceRefresh } from '@shared/map-alerts/police-background.js';
import { createPoliceMapFeatures } from '@shared/map-alerts/police-map.js';
import { getUpcomingPoliceReports } from '@shared/map-alerts/police-path.js';
import { getCompactPolicePresentation } from '@shared/map-alerts/police-presentation.js';
import { createPoliceReportStore } from '@shared/map-alerts/police-store.js';
import { getRouteProjectionPath } from '@shared/navigation-core/route-projection.js';

test('foreground and background consumers share a police refresh beyond eight seconds', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const center = { latitude: 40, longitude: -80 };
    const requests = [];
    const writes = [];
    const reports = [
        {
            id: 17,
            latitude: 40.001,
            longitude: -80,
            street: 'Test Road',
            city: 'Test Town',
        },
    ];
    const getWazePoliceAlerts = createPoliceReportClient({
        buildReportURL: () => 'https://local.invalid/reports',
        fetchReports: async (url, { signal }) => {
            requests.push(url);
            t.mock.timers.tick(30_000);
            assert.equal(signal.aborted, false);
            return {
                ok: true,
                json: async () => ({ result: { alerts: reports } }),
            };
        },
    });
    const store = createPoliceReportStore({
        storage: {
            getItem: async () => null,
            setItem: async (key) => writes.push(key),
        },
        storageKey: 'test.reports',
        refreshIntervalMs: 300000,
        refetchDistanceMeters: 8000,
        storageTimeoutMs: 500,
        getWazePoliceAlerts,
    });
    let reads = 0;
    const prepare = createBackgroundPoliceRefresh({
        getLivePreference: () => null,
        readStoredPreference: async () => {
            reads++;
            return true;
        },
        retryDelayMs: 20,
        readTimeoutMs: 100,
        needsRefresh: store.needsRefresh,
        refreshIfStale: store.refreshIfStale,
    });
    const first = prepare(center),
        second = prepare(center);
    await Promise.all([first(), second(), store.refreshIfStale(center)]);
    assert.deepEqual(requests, ['https://local.invalid/reports']);
    assert.equal(reads, 1);
    assert.deepEqual(writes, ['test.reports']);
    assert.equal(prepare(center), null);
    const items = store.getItems();
    const features = createPoliceMapFeatures({
        type: 'FeatureCollection',
        features: [],
    })(items);
    assert.equal(features.features[0].properties.policeAlertId, '17');
    const [alert] = getUpcomingPoliceReports(items, {
        maximumPathDistanceMeters: 1000,
        pathProjection: getRouteProjectionPath([
            [-80, 40],
            [-80, 40.01],
        ]),
    });
    const card = getCompactPolicePresentation(
        { alert, id: alert.id },
        Date.now(),
    );
    assert.equal(card.type, 'police');
    assert.equal(card.title, 'Police reported');
    assert.ok(alert.distanceMeters > 100 && alert.distanceMeters < 120);
});

test('a disabled police preference performs no background fetch', async () => {
    let fetches = 0;
    const prepare = createBackgroundPoliceRefresh({
        getLivePreference: () => false,
        readStoredPreference: () => assert.fail('live preference is available'),
        needsRefresh: () => true,
        refreshIfStale: () => fetches++,
    });
    await prepare({ latitude: 40, longitude: -80 })();
    assert.equal(fetches, 0);
});
