import { getStoredNumber } from '../navigation-core/coordinates.js';
import { projectCoordinateOntoRoute } from '../navigation-core/route-projection.js';

export function normalizeElectronicHorizonCoordinate(coordinate) {
    const longitude = getStoredNumber(
        Array.isArray(coordinate) ? coordinate[0] : coordinate?.longitude,
    );
    const latitude = getStoredNumber(
        Array.isArray(coordinate) ? coordinate[1] : coordinate?.latitude,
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

    return [longitude, latitude];
}

export function makeUpcomingAlert({
    coordinate,
    id,
    maximumPathDistanceMeters,
    pathProjection,
    pathBufferMeters,
    type,
    title,
    subtitle,
    source,
}) {
    const position = projectCoordinateOntoRoute(
        pathProjection,
        normalizeElectronicHorizonCoordinate(coordinate),
        {
            allowNegativeDistanceBeforeStart: true,
            maximumDistanceFromRouteMeters: pathBufferMeters,
        },
    );

    if (
        !position ||
        position.distanceFromPathMeters > pathBufferMeters ||
        position.distanceAheadMeters < 0 ||
        position.distanceAheadMeters > maximumPathDistanceMeters
    ) {
        return null;
    }

    return {
        coordinate,
        distanceFromPathMeters: position.distanceFromPathMeters,
        distanceMeters: position.distanceAheadMeters,
        id,
        source,
        subtitle,
        title,
        type,
    };
}
