import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import {
    markerAreaFits,
    markerDimensions,
    MILES_PER_DEGREE,
} from '@shared/map-ui/camera/marker-coverage.js';
import {
    DRIVING_MARKER_REQUIRED_RADIUS_METERS,
    expandBoundsForMarkerRequest,
    getDrivingMarkerRequiredBounds,
    markerRequestBoundsContainCameraBounds,
    resolveMarkerLoadBounds,
    shouldSkipMarkerLoadRequest,
} from '../marker-load-bounds.js';

const CHICAGO_LOCATION = {
    latitude: 41.8781,
    longitude: -87.6298,
};
const markerLoaderSource = readFileSync(
    new URL('../use-marker-loader.js', import.meta.url),
    'utf8',
);

describe('driving marker load bounds', () => {
    test('does not replace an active request for a late cached viewport', () => {
        const cachedRequestBounds = {
            sw_lng: -88,
            sw_lat: 41,
            ne_lng: -87,
            ne_lat: 42,
        };
        const lateCachedCameraBounds = {
            sw: [-87.9, 41.1],
            ne: [-87.1, 41.9],
        };

        assert.equal(
            shouldSkipMarkerLoadRequest({
                activeRequestContainsBounds: false,
                cameraBounds: lateCachedCameraBounds,
                lastLoadedRequestBounds: cachedRequestBounds,
                pendingRequestBounds: null,
            }),
            true,
        );
    });

    test('uses the same vehicle square at every heading and horizon distance', () => {
        for (const latitude of [0, 43, 79]) {
            const userLocation = { latitude, longitude: 179.95 };
            const expected = getDrivingMarkerRequiredBounds(userLocation);
            const area = expandBoundsForMarkerRequest(expected);
            const { width, height } = markerDimensions(area);
            assert.ok(
                Math.abs(width - 20) < 1e-8 && Math.abs(height - 20) < 1e-8,
            );
            assert.ok(markerAreaFits(area));
            assert.ok(area.sw_lng > area.ne_lng);
            for (const cameraBounds of [
                { sw: [179.7, latitude - 5], ne: [-178, latitude + 2] },
                { sw: [179.94, latitude], ne: [179.96, latitude + 0.01] },
            ]) {
                assert.deepEqual(
                    resolveMarkerLoadBounds({
                        cameraBounds,
                        drivingFollowIsActive: true,
                        userLocation,
                    }),
                    expected,
                );
            }
        }
    });

    test('reuses the vehicle area until the driver moves three miles', () => {
        const area = expandBoundsForMarkerRequest(
            getDrivingMarkerRequiredBounds(CHICAGO_LOCATION),
        );
        for (const miles of [0, 0.05, 2.99, 3.01, 8]) {
            const moved = getDrivingMarkerRequiredBounds({
                ...CHICAGO_LOCATION,
                latitude: CHICAGO_LOCATION.latitude + miles / MILES_PER_DEGREE,
            });
            assert.equal(
                markerRequestBoundsContainCameraBounds(area, moved),
                miles < 3,
            );
        }
    });

    test('limits browsing padding to the thirty-mile local request', () => {
        for (const miles of [10, 20, 29, 30, 30.01]) {
            const area = expandBoundsForMarkerRequest({
                sw: [0, 0],
                ne: [0.1, miles / MILES_PER_DEGREE],
            });
            assert.equal(markerAreaFits(area), miles <= 30);
            if (miles <= 30)
                assert.ok(markerDimensions(area).height <= 30.000001);
        }
    });

    test('uses the file below zoom eight and the entire live region from eight onward', () => {
        const cameraBounds = { sw: [-88.6, 41], ne: [-86.7, 43] };
        const resolve = (zoomLevel) =>
            resolveMarkerLoadBounds({
                cameraBounds,
                drivingFollowIsActive: false,
                zoomLevel,
            });
        for (const zoom of [1, 6, 7.999]) {
            assert.deepEqual(resolve(zoom), { mode: 'file' });
        }
        for (const zoom of [8, 8.001, 9]) {
            const request = expandBoundsForMarkerRequest(resolve(zoom));
            assert.equal(request.mode, 'browsing');
            assert.ok(markerDimensions(request).height > 100);
            assert.ok(
                markerRequestBoundsContainCameraBounds(request, cameraBounds),
            );
        }
        const local = resolveMarkerLoadBounds({
            cameraBounds: { sw: [-87.7, 41.8], ne: [-87.6, 41.9] },
            drivingFollowIsActive: false,
            zoomLevel: 12,
        });
        assert.equal(expandBoundsForMarkerRequest(local).mode, 'browsing');
        assert.equal(
            resolveMarkerLoadBounds({
                cameraBounds,
                drivingFollowIsActive: true,
                userLocation: CHICAGO_LOCATION,
                zoomLevel: 7,
            }).mode,
            'driving',
        );
    });

    test('keeps viewport bounds outside active driving follow', () => {
        const cameraBounds = {
            sw: [-88, 41],
            ne: [-87, 42],
        };

        assert.equal(
            resolveMarkerLoadBounds({
                cameraBounds,
                drivingFollowIsActive: false,
                userLocation: CHICAGO_LOCATION,
            }),
            cameraBounds,
        );
    });

    test('waits for a valid vehicle location instead of requesting the horizon', () => {
        const cameraBounds = {
            sw: [-88, 41],
            ne: [-87, 42],
        };

        assert.equal(
            resolveMarkerLoadBounds({
                cameraBounds,
                drivingFollowIsActive: true,
                userLocation: null,
                zoomLevel: 7,
            }),
            null,
        );
    });

    test('builds a ten-mile radius and crosses the antimeridian safely', () => {
        const equatorialBounds = getDrivingMarkerRequiredBounds(
            {
                latitude: 0,
                longitude: 0,
            },
            null,
        );
        const antimeridianBounds = getDrivingMarkerRequiredBounds(
            {
                latitude: 0,
                longitude: 179.95,
            },
            null,
        );
        const expectedLatitudeRadiusDegrees =
            (DRIVING_MARKER_REQUIRED_RADIUS_METERS / 6371008.8) *
            (180 / Math.PI);

        assert.ok(
            Math.abs(equatorialBounds.ne[1] - expectedLatitudeRadiusDegrees) <
                0.000001,
        );
        assert.ok(antimeridianBounds.sw[0] > antimeridianBounds.ne[0]);
    });
});

test('wires stable driving coverage into phone and automotive maps', () => {
    const phoneControllerSource = readFileSync(
        new URL('../use-map-location-controller.js', import.meta.url),
        'utf8',
    );
    const autoPlayControllerSource = readFileSync(
        new URL('../../auto-play-map-surface-content.js', import.meta.url),
        'utf8',
    );

    for (const source of [phoneControllerSource, autoPlayControllerSource]) {
        assert.match(source, /resolveMarkerLoadBounds\(\{/);
        assert.match(
            source,
            /locationTrackingModeRef\.current ===\s*LOCATION_TRACKING_FOLLOW/,
        );
        assert.match(source, /followLocationMode\.getRecenterIsNeeded\(\)/);
        assert.match(source, /manualPanIsStarting/);
    }
});

test('keeps the active-bound containment helper available to the marker loader', () => {
    assert.match(
        markerLoaderSource,
        /markerRequestBoundsContainCameraBounds,[\s\S]*?shouldSkipMarkerLoadRequest,/,
    );
    assert.match(
        markerLoaderSource,
        /const activeMarkerRequestContainsBounds[\s\S]*?markerRequestBoundsContainCameraBounds\(/,
    );
});
