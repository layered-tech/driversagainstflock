const EARTH_RADIUS_METERS = 6371008.8;

export function getStoredNumber(value) {
    if (value === null || value === undefined || value === '') {
        return null;
    }

    if (typeof value === 'string' && value.trim() === '') {
        return null;
    }

    const numericValue = Number(value);

    return Number.isFinite(numericValue) ? numericValue : null;
}

export function normalizeLongitude(longitude) {
    if (!Number.isFinite(longitude)) {
        return longitude;
    }

    let normalized = ((((longitude + 180) % 360) + 360) % 360) - 180;

    if (normalized === -180 && longitude > 0) {
        normalized = 180;
    }

    return normalized;
}

function degreesToRadians(value) {
    return (value * Math.PI) / 180;
}

function radiansToDegrees(value) {
    return (value * 180) / Math.PI;
}

export function getCoordinateDistanceMeters(fromCoordinate, toCoordinate) {
    if (
        !Array.isArray(fromCoordinate) ||
        !Array.isArray(toCoordinate) ||
        fromCoordinate.length < 2 ||
        toCoordinate.length < 2
    ) {
        return null;
    }

    const fromLongitude = Number(fromCoordinate[0]);
    const fromLatitude = Number(fromCoordinate[1]);
    const toLongitude = Number(toCoordinate[0]);
    const toLatitude = Number(toCoordinate[1]);

    if (
        !Number.isFinite(fromLongitude) ||
        !Number.isFinite(fromLatitude) ||
        !Number.isFinite(toLongitude) ||
        !Number.isFinite(toLatitude)
    ) {
        return null;
    }

    const fromLatitudeRadians = degreesToRadians(fromLatitude);
    const toLatitudeRadians = degreesToRadians(toLatitude);
    const latitudeDelta = degreesToRadians(toLatitude - fromLatitude);
    const longitudeDelta = degreesToRadians(toLongitude - fromLongitude);
    const haversine =
        Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(fromLatitudeRadians) *
            Math.cos(toLatitudeRadians) *
            Math.sin(longitudeDelta / 2) ** 2;
    const clampedHaversine = Math.min(1, Math.max(0, haversine));

    return (
        EARTH_RADIUS_METERS *
        2 *
        Math.atan2(Math.sqrt(clampedHaversine), Math.sqrt(1 - clampedHaversine))
    );
}

export function getCoordinateBearingDegrees(fromCoordinate, toCoordinate) {
    if (
        !Array.isArray(fromCoordinate) ||
        !Array.isArray(toCoordinate) ||
        fromCoordinate.length < 2 ||
        toCoordinate.length < 2
    ) {
        return null;
    }

    const fromLongitude = Number(fromCoordinate[0]);
    const fromLatitude = Number(fromCoordinate[1]);
    const toLongitude = Number(toCoordinate[0]);
    const toLatitude = Number(toCoordinate[1]);

    if (
        !Number.isFinite(fromLongitude) ||
        !Number.isFinite(fromLatitude) ||
        !Number.isFinite(toLongitude) ||
        !Number.isFinite(toLatitude)
    ) {
        return null;
    }

    const fromLatitudeRadians = degreesToRadians(fromLatitude);
    const toLatitudeRadians = degreesToRadians(toLatitude);
    const longitudeDelta = degreesToRadians(toLongitude - fromLongitude);
    const y = Math.sin(longitudeDelta) * Math.cos(toLatitudeRadians);
    const x =
        Math.cos(fromLatitudeRadians) * Math.sin(toLatitudeRadians) -
        Math.sin(fromLatitudeRadians) *
            Math.cos(toLatitudeRadians) *
            Math.cos(longitudeDelta);

    const bearing = radiansToDegrees(Math.atan2(y, x));
    return Number.isFinite(bearing) ? ((bearing % 360) + 360) % 360 : null;
}

export function getLocationCoordinate(location) {
    const latitude = getStoredNumber(location?.latitude);
    const longitude = getStoredNumber(location?.longitude);

    if (
        latitude === null ||
        longitude === null ||
        latitude < -90 ||
        latitude > 90
    ) {
        return null;
    }

    return [normalizeLongitude(longitude), latitude];
}

export function normalizeRouteCoordinate(coordinate) {
    if (!Array.isArray(coordinate) || coordinate.length < 2) {
        return null;
    }

    const firstValue = getStoredNumber(coordinate[0]);
    const secondValue = getStoredNumber(coordinate[1]);

    if (firstValue === null || secondValue === null) {
        return null;
    }

    const firstLooksLikeLatitude = firstValue >= -90 && firstValue <= 90;
    const secondLooksLikeLatitude = secondValue >= -90 && secondValue <= 90;
    const longitude =
        firstLooksLikeLatitude && !secondLooksLikeLatitude
            ? secondValue
            : firstValue;
    const latitude =
        firstLooksLikeLatitude && !secondLooksLikeLatitude
            ? firstValue
            : secondValue;

    if (latitude < -90 || latitude > 90) {
        return null;
    }

    return [normalizeLongitude(longitude), latitude];
}

export function getRouteBoundsFromCoordinates(coordinates) {
    if (!Array.isArray(coordinates) || coordinates.length < 2) {
        return null;
    }

    let west = Infinity;
    let east = -Infinity;
    let south = Infinity;
    let north = -Infinity;
    for (const [longitude, latitude] of coordinates) {
        west = Math.min(west, longitude);
        east = Math.max(east, longitude);
        south = Math.min(south, latitude);
        north = Math.max(north, latitude);
    }

    if (
        !Number.isFinite(west) ||
        !Number.isFinite(east) ||
        !Number.isFinite(south) ||
        !Number.isFinite(north)
    ) {
        return null;
    }

    return {
        ne: [east, north],
        sw: [west, south],
    };
}
