import { getCoordinateDistanceMeters } from '../navigation-core/coordinates.js';

export function getFiniteNumber(value) {
    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

export function normalizeCoordinatePair(coordinate) {
    if (!Array.isArray(coordinate) || coordinate.length < 2) {
        return null;
    }

    const longitude = getFiniteNumber(coordinate[0]);
    const latitude = getFiniteNumber(coordinate[1]);

    if (
        latitude === null ||
        longitude === null ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        return null;
    }

    return [longitude, latitude];
}

export function getAutoPlayDestinationDistanceMeters(
    userLocation,
    destinationCoordinate,
) {
    const userCoordinate = normalizeCoordinatePair([
        userLocation?.longitude,
        userLocation?.latitude,
    ]);
    const destination = normalizeCoordinatePair(destinationCoordinate);

    if (!userCoordinate || !destination) {
        return null;
    }

    return getCoordinateDistanceMeters(userCoordinate, destination);
}

export function getAutoPlayLocation(coordinates) {
    const latitude = getFiniteNumber(coordinates?.lat);
    const longitude = getFiniteNumber(coordinates?.lon);

    if (
        latitude === null ||
        longitude === null ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        return null;
    }

    return {
        latitude,
        longitude,
    };
}

export function getLocationFromPosition(position) {
    const latitude = getFiniteNumber(position?.coords?.latitude);
    const longitude = getFiniteNumber(position?.coords?.longitude);

    if (
        latitude === null ||
        longitude === null ||
        latitude < -90 ||
        latitude > 90
    ) {
        return null;
    }

    return {
        latitude,
        longitude,
        recordedAt: position.timestamp,
        accuracy: getFiniteNumber(position?.coords?.accuracy),
        heading: position.coords.heading ?? position.coords.course,
        roadMatch: position.roadMatch,
    };
}
