export const MIN_ZOOM_LEVEL = 1;
export const MAX_ZOOM_LEVEL = 20;
export const MAX_WEB_MERCATOR_LATITUDE = 85.05112878;

export function clampLatitude(latitude) {
    return Math.min(
        MAX_WEB_MERCATOR_LATITUDE,
        Math.max(-MAX_WEB_MERCATOR_LATITUDE, latitude),
    );
}

export function roundCoordinate(coordinate) {
    return Number(coordinate.toFixed(6));
}

export function getLongitudeIntervals(westLongitude, eastLongitude) {
    if (westLongitude <= eastLongitude) {
        return [[westLongitude, eastLongitude]];
    }

    return [
        [westLongitude, 180],
        [-180, eastLongitude],
    ];
}
