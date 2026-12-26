import { useEffect, useRef } from 'react';
import { MARKER_FRESH_MS } from '@shared/map-ui/camera/marker-coverage.js';

// The map may be stationary when an OSM update arrives. Reuse the normal
// scheduler so display sharing, active requests and offline backoff still apply.
export function useMarkerRefresh({
    enabled,
    markerFileIsActive = false,
    loadedAt,
    latestMapBoundsRef,
    scheduleMarkerLoad,
}) {
    const schedule = useRef(scheduleMarkerLoad);
    useEffect(() => {
        schedule.current = scheduleMarkerLoad;
    }, [scheduleMarkerLoad]);

    // Recheck the current view on resume even if the previous area is fresh.
    useEffect(() => {
        if (!enabled) return;
        const recheck = () => {
            if (latestMapBoundsRef.current)
                schedule.current(latestMapBoundsRef.current, 0);
        };
        recheck();
        globalThis.addEventListener?.('online', recheck);
        return () => globalThis.removeEventListener?.('online', recheck);
    }, [enabled, latestMapBoundsRef]);

    useEffect(() => {
        if (!enabled || markerFileIsActive) return;
        let timer;
        const refresh = () => {
            if (latestMapBoundsRef.current)
                schedule.current(latestMapBoundsRef.current, 0);
            // Recover without a gesture after a failed refresh or lost connection.
            timer = setTimeout(refresh, 15000);
        };
        const remaining = loadedAt
            ? loadedAt + MARKER_FRESH_MS - Date.now()
            : 15000;
        timer = setTimeout(refresh, Math.max(0, remaining));
        return () => clearTimeout(timer);
    }, [enabled, loadedAt, latestMapBoundsRef, markerFileIsActive]);
}
