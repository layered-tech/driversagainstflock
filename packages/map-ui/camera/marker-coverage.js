import { normalizeLongitude } from '@shared/navigation-core/coordinates.js';

export const MARKER_FRESH_MS = 60_000;
export const BROWSING_MILES = 30;
export const DRIVING_MILES = 20;
export const MILES_PER_DEGREE = (6371008.8 * Math.PI) / 180 / 1609.344;
const MAX_REQUESTS = 9;
const MAX_DEPTH = 2;

export function markerDimensions(bounds) {
    const { sw_lng: west, ne_lng: east, sw_lat: south, ne_lat: north } = bounds;
    const longitudeSpan = east - west + (east < west ? 360 : 0);
    const longitudeScale =
        MILES_PER_DEGREE * Math.cos(((south + north) * Math.PI) / 360);
    return {
        longitudeSpan,
        longitudeScale,
        width: longitudeSpan * longitudeScale,
        height: (north - south) * MILES_PER_DEGREE,
    };
}

export function markerAreaFits(bounds) {
    const { width, height } = markerDimensions(bounds);
    const limit = bounds.mode === 'driving' ? DRIVING_MILES : BROWSING_MILES;
    return width >= 0 && height >= 0 && Math.max(width, height) <= limit + 1e-8;
}

function quarters(bounds) {
    const lat = (bounds.sw_lat + bounds.ne_lat) / 2;
    const lng = normalizeLongitude(
        bounds.sw_lng + markerDimensions(bounds).longitudeSpan / 2,
    );
    return [
        { ...bounds, ne_lat: lat, ne_lng: lng },
        { ...bounds, ne_lat: lat, sw_lng: lng },
        { ...bounds, sw_lat: lat, ne_lng: lng },
        { ...bounds, sw_lat: lat, sw_lng: lng },
    ];
}

// Fetch serially under one cancellation signal. Only publish a complete area.
export async function loadMarkerCoverage(bounds, fetchArea, signal) {
    let remaining = MAX_REQUESTS;
    async function load(area, depth) {
        if (signal.aborted || remaining-- <= 0) {
            throw new Error(
                'Marker request stopped before coverage was complete',
            );
        }
        const started = Date.now();
        const { status, data } = await fetchArea(area, signal);
        if (
            status === 422 &&
            data?.code === 'marker_area_too_dense' &&
            depth < MAX_DEPTH
        ) {
            const merged = new Map();
            let loadedAt = started;
            for (const part of quarters(area)) {
                const entry = await load(part, depth + 1);
                loadedAt = Math.min(loadedAt, entry.loadedAt);
                for (const point of entry.points) {
                    const { osm_id: id, osm_version: version } =
                        point.properties;
                    if (id == null) throw new Error('Missing marker ID');
                    const previous = merged.get(id);
                    if (
                        !previous ||
                        Number(version) >
                            Number(previous.properties.osm_version ?? 0)
                    ) {
                        merged.set(id, point);
                    }
                }
            }
            return { bounds: area, points: [...merged.values()], loadedAt };
        }
        if (status !== 200)
            throw new Error(`Markers request failed with ${status}`);
        const points = data?.points?.data ?? data?.points;
        if (!Array.isArray(points)) throw new Error('Invalid marker response');
        if (
            data.reduced ||
            (data.bounds &&
                ['sw_lng', 'sw_lat', 'ne_lng', 'ne_lat'].some(
                    (key) =>
                        !Number.isFinite(data.bounds[key]) ||
                        Math.abs(data.bounds[key] - area[key]) > 1e-8,
                ))
        ) {
            throw new Error('Incomplete marker coverage');
        }
        return {
            bounds: { ...area, ...data.bounds },
            points,
            loadedAt: Number.isFinite(data.age_ms)
                ? started - Math.max(0, data.age_ms)
                : Math.min(started, data.read_at_ms ?? started),
        };
    }
    return load(bounds, 0);
}
