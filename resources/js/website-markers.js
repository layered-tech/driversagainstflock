import { normalizeLongitude } from '@shared/navigation-core/coordinates.js';
import {
    loadMarkerCoverage,
    MARKER_FRESH_MS,
    markerAreaFits,
} from '@shared/map-ui/camera/marker-coverage.js';

function liveArea(view) {
    const sw = view.getSouthWest();
    const ne = view.getNorthEast();
    if (Math.abs(ne.lng - sw.lng) >= 360) return null;
    const area = {
        sw_lng: normalizeLongitude(sw.lng),
        sw_lat: sw.lat,
        ne_lng: normalizeLongitude(ne.lng),
        ne_lat: ne.lat,
        mode: 'browsing',
    };
    return markerAreaFits(area) ? area : null;
}

export function createWebsiteMarkerLoader({
    fetchArea,
    show,
    failed,
    loading,
}) {
    let active = null;
    let displayed = null;
    let expires = 0;
    let timer;
    let view;

    function pause() {
        clearTimeout(timer);
        active?.controller.abort();
        active = null;
        loading(false);
    }

    async function refresh() {
        if (!view) return;
        const area = liveArea(view);
        const key = JSON.stringify(area);
        if (active?.key === key) return;
        pause();

        if (displayed === key && expires > Date.now()) {
            if (area) timer = setTimeout(refresh, expires - Date.now());
            return;
        }

        const controller = new AbortController();
        active = { key, controller };
        const { signal } = controller;
        loading(displayed !== key);
        try {
            const result = area
                ? await loadMarkerCoverage(area, fetchArea, signal)
                : (await fetchArea(null, signal)).data;
            if (signal.aborted) return;
            if (!Array.isArray(result?.points))
                throw new Error('Invalid marker data');
            show(result.points);
            displayed = key;
            expires = area ? result.loadedAt + MARKER_FRESH_MS : Infinity;
            if (area)
                timer = setTimeout(
                    refresh,
                    Math.max(1000, expires - Date.now()),
                );
        } catch {
            if (signal.aborted) return;
            failed();
            timer = setTimeout(refresh, MARKER_FRESH_MS);
        } finally {
            if (!signal.aborted) {
                active = null;
                loading(false);
            }
        }
    }

    return {
        pause,
        update(bounds) {
            view = bounds;
            return refresh();
        },
    };
}
