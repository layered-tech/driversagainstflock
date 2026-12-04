import {
    getRouteBoundsFromCoordinates,
    getStoredNumber,
    normalizeRouteCoordinate,
} from './coordinates.js';

function normalizeDirectionsManeuver(maneuver, index) {
    if (!maneuver || typeof maneuver !== 'object' || Array.isArray(maneuver)) {
        return null;
    }

    const wayPoints = Array.isArray(maneuver.way_points)
        ? maneuver.way_points
              .map((waypoint) => {
                  const numericWaypoint = Number(waypoint);

                  return Number.isFinite(numericWaypoint)
                      ? numericWaypoint
                      : null;
              })
              .filter((waypoint) => waypoint !== null)
        : [];

    return {
        ...maneuver,
        distance: getStoredNumber(maneuver.distance),
        duration: getStoredNumber(maneuver.duration),
        instruction:
            typeof maneuver.instruction === 'string'
                ? maneuver.instruction
                : '',
        maneuver:
            maneuver.maneuver &&
            typeof maneuver.maneuver === 'object' &&
            !Array.isArray(maneuver.maneuver)
                ? maneuver.maneuver
                : null,
        name: typeof maneuver.name === 'string' ? maneuver.name : '',
        stepIndex: index,
        type: getStoredNumber(maneuver.type),
        way_points: wayPoints,
    };
}

export function normalizeRouteGeometry(route) {
    const coordinates = Array.isArray(route?.coordinates)
        ? route.coordinates.map(normalizeRouteCoordinate).filter(Boolean)
        : [];

    if (coordinates.length < 2) {
        throw new Error('Directions route did not include enough coordinates.');
    }

    return {
        coordinates,
        distance: getStoredNumber(route?.distance),
        duration: getStoredNumber(route?.duration),
        timingSegments: Array.isArray(
            route?.timing_segments ?? route?.timingSegments,
        )
            ? (route.timing_segments ?? route.timingSegments)
            : [],
        snappedWaypoints: Array.isArray(
            route?.snapped_waypoints ?? route?.snappedWaypoints,
        )
            ? (route.snapped_waypoints ?? route.snappedWaypoints)
                  .map(normalizeRouteCoordinate)
                  .filter(Boolean)
            : [],
        maneuvers: Array.isArray(route?.maneuvers)
            ? route.maneuvers.map(normalizeDirectionsManeuver).filter(Boolean)
            : [],
    };
}

export function getRouteOptions(route) {
    const options = Array.isArray(route?.routeOptions)
        ? route.routeOptions
        : [route];
    return options.filter(
        (option) =>
            Array.isArray(option?.coordinates) &&
            option.coordinates.length >= 2,
    );
}

export function getSelectedRouteOption(options, selectedRouteKey) {
    return (
        options.find((option) => option.routeKey === selectedRouteKey) ??
        options[0] ??
        null
    );
}

export function applyRouteOption(route, option) {
    return {
        ...route,
        bounds: getRouteBoundsFromCoordinates(option.coordinates),
        coordinates: option.coordinates,
        distance: option.distance,
        duration: option.duration,
        timingSegments: option.timingSegments,
        snappedWaypoints: option.snappedWaypoints,
        maneuvers: option.maneuvers,
        routeKey: option.routeKey,
        routeLabel: option.routeLabel,
        selectedRouteKey: option.routeKey,
    };
}
