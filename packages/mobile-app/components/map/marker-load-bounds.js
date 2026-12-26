import {
    getCoordinateDistanceMeters,
    normalizeLongitude,
} from '@shared/navigation-core/coordinates.js';
import {
    clampLatitude,
    getLongitudeIntervals,
} from '@shared/map-ui/camera/map-bounds.js';
import {
    BROWSING_MILES,
    DRIVING_MILES,
    markerAreaFits,
    markerDimensions,
    MILES_PER_DEGREE,
} from '@shared/map-ui/camera/marker-coverage.js';

export { getLongitudeIntervals } from '@shared/map-ui/camera/map-bounds.js';

const MARKER_BOUNDS_BUFFER_RATIO = 0.25;
const MARKER_BOUNDS_CONTAINMENT_EPSILON = 0.000001;
const METERS_PER_MILE = 1609.344;
const RECENTER_METERS = 3 * METERS_PER_MILE;
const LIVE_MARKER_MIN_ZOOM = 8;

export const DRIVING_MARKER_REQUIRED_RADIUS_METERS =
    (DRIVING_MILES / 2) * METERS_PER_MILE;

function getFiniteNumber(value) {
    if (value === null || value === undefined || value === '') {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

function getLocationCoordinate(location) {
    const longitude = getFiniteNumber(
        location?.longitude ?? location?.coords?.longitude,
    );
    const latitude = getFiniteNumber(
        location?.latitude ?? location?.coords?.latitude,
    );

    if (
        longitude === null ||
        latitude === null ||
        longitude < -180 ||
        longitude > 180 ||
        latitude < -90 ||
        latitude > 90
    ) {
        return null;
    }

    return [normalizeLongitude(longitude), clampLatitude(latitude)];
}

function getCameraBoundsCoordinates(bounds) {
    if (!Array.isArray(bounds?.sw) || !Array.isArray(bounds?.ne)) {
        return null;
    }

    const westLongitude = getFiniteNumber(bounds.sw[0]);
    const eastLongitude = getFiniteNumber(bounds.ne[0]);
    const firstLatitude = getFiniteNumber(bounds.sw[1]);
    const secondLatitude = getFiniteNumber(bounds.ne[1]);

    if (
        westLongitude === null ||
        eastLongitude === null ||
        firstLatitude === null ||
        secondLatitude === null
    ) {
        return null;
    }

    return {
        eastLongitude: normalizeLongitude(eastLongitude),
        northLatitude: clampLatitude(Math.max(firstLatitude, secondLatitude)),
        southLatitude: clampLatitude(Math.min(firstLatitude, secondLatitude)),
        westLongitude: normalizeLongitude(westLongitude),
    };
}

export function getDrivingMarkerRequiredBounds(location) {
    const coordinate = getLocationCoordinate(location);
    if (!coordinate) return null;

    const [longitude, latitude] = coordinate;
    const latRadius = DRIVING_MILES / 2 / MILES_PER_DEGREE;
    const lngRadius = latRadius / Math.cos((latitude * Math.PI) / 180);
    return {
        mode: 'driving',
        sw: [normalizeLongitude(longitude - lngRadius), latitude - latRadius],
        ne: [normalizeLongitude(longitude + lngRadius), latitude + latRadius],
    };
}

export function expandBoundsForMarkerRequest(bounds) {
    if (bounds?.mode === 'driving') {
        return {
            mode: 'driving',
            sw_lng: bounds.sw[0],
            sw_lat: bounds.sw[1],
            ne_lng: bounds.ne[0],
            ne_lat: bounds.ne[1],
        };
    }
    const coordinates = getCameraBoundsCoordinates(bounds);
    if (!coordinates) return null;
    const { eastLongitude, northLatitude, southLatitude, westLongitude } =
        coordinates;
    const area = {
        mode: 'browsing',
        sw_lng: westLongitude,
        sw_lat: southLatitude,
        ne_lng: eastLongitude,
        ne_lat: northLatitude,
    };
    if (!markerAreaFits(area)) return area;

    // Spend only the unused portion of the 30 mile limit on prefetching.
    const { width, height, longitudeScale } = markerDimensions(area);
    const buffer = (span) =>
        Math.max(
            0,
            Math.min(
                span * MARKER_BOUNDS_BUFFER_RATIO,
                (BROWSING_MILES - span) / 2,
            ),
        );
    const latitudeBuffer = buffer(height) / MILES_PER_DEGREE;
    const longitudeBuffer = buffer(width) / longitudeScale;
    const expanded = {
        mode: 'browsing',
        sw_lng: normalizeLongitude(westLongitude - longitudeBuffer),
        sw_lat: clampLatitude(southLatitude - latitudeBuffer),
        ne_lng: normalizeLongitude(eastLongitude + longitudeBuffer),
        ne_lat: clampLatitude(northLatitude + latitudeBuffer),
    };
    return markerAreaFits(expanded) ? expanded : area;
}

function markerCenter(area) {
    return [
        normalizeLongitude(
            area.sw_lng + markerDimensions(area).longitudeSpan / 2,
        ),
        (area.sw_lat + area.ne_lat) / 2,
    ];
}

export function longitudeIntervalsContain(outerIntervals, innerIntervals) {
    return innerIntervals.every(([innerWest, innerEast]) =>
        outerIntervals.some(
            ([outerWest, outerEast]) =>
                innerWest >= outerWest - MARKER_BOUNDS_CONTAINMENT_EPSILON &&
                innerEast <= outerEast + MARKER_BOUNDS_CONTAINMENT_EPSILON,
        ),
    );
}

export function markerRequestBoundsContainCameraBounds(
    requestBounds,
    cameraBounds,
) {
    if (cameraBounds?.mode === 'driving' || requestBounds?.mode === 'driving') {
        if (
            cameraBounds?.mode !== 'driving' ||
            requestBounds?.mode !== 'driving'
        )
            return false;
        const distance = getCoordinateDistanceMeters(
            markerCenter(requestBounds),
            markerCenter(expandBoundsForMarkerRequest(cameraBounds)),
        );
        return distance !== null && distance < RECENTER_METERS;
    }
    const bounds = getCameraBoundsCoordinates(cameraBounds);
    const requestSouthLatitude = getFiniteNumber(requestBounds?.sw_lat);
    const requestNorthLatitude = getFiniteNumber(requestBounds?.ne_lat);
    const requestWestLongitude = getFiniteNumber(requestBounds?.sw_lng);
    const requestEastLongitude = getFiniteNumber(requestBounds?.ne_lng);

    if (
        !bounds ||
        requestSouthLatitude === null ||
        requestNorthLatitude === null ||
        requestWestLongitude === null ||
        requestEastLongitude === null ||
        bounds.southLatitude <
            requestSouthLatitude - MARKER_BOUNDS_CONTAINMENT_EPSILON ||
        bounds.northLatitude >
            requestNorthLatitude + MARKER_BOUNDS_CONTAINMENT_EPSILON
    ) {
        return false;
    }

    return longitudeIntervalsContain(
        getLongitudeIntervals(
            normalizeLongitude(requestWestLongitude),
            normalizeLongitude(requestEastLongitude),
        ),
        getLongitudeIntervals(bounds.westLongitude, bounds.eastLongitude),
    );
}

export function shouldSkipMarkerLoadRequest({
    activeRequestContainsBounds,
    cameraBounds,
    lastLoadedRequestBounds,
    pendingRequestBounds,
}) {
    return (
        activeRequestContainsBounds ||
        markerRequestBoundsContainCameraBounds(
            lastLoadedRequestBounds,
            cameraBounds,
        ) ||
        markerRequestBoundsContainCameraBounds(
            pendingRequestBounds,
            cameraBounds,
        )
    );
}

export function resolveMarkerLoadBounds({
    cameraBounds,
    drivingFollowIsActive,
    userLocation,
    zoomLevel,
}) {
    if (drivingFollowIsActive) {
        return getDrivingMarkerRequiredBounds(userLocation);
    }

    return Number.isFinite(zoomLevel) && zoomLevel < LIVE_MARKER_MIN_ZOOM
        ? { mode: 'file' }
        : cameraBounds;
}
