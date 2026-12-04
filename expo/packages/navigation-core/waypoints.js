import { getLocationCoordinate } from './coordinates.js';
import { getCurrentLocationRoadHint } from './route-snapping.js';

export const CURRENT_LOCATION_DIRECTIONS_WAYPOINT_ID = 'current-location';

export function createCurrentLocationDirectionsWaypoint(location) {
    const coordinate = getLocationCoordinate(location);

    if (!coordinate) {
        return null;
    }

    return {
        id: CURRENT_LOCATION_DIRECTIONS_WAYPOINT_ID,
        inputValue: 'Current location',
        kind: CURRENT_LOCATION_DIRECTIONS_WAYPOINT_ID,
        label: 'Current location',
        location: {
            ...location,
            latitude: coordinate[1],
            longitude: coordinate[0],
        },
        subtitle: '',
    };
}

export function getDirectionsWaypointCoordinate(waypoint) {
    return getLocationCoordinate(waypoint?.location);
}

export function getDirectionsWaypointApiCoord(
    waypoint,
    { rerouteHeading = null, now } = {},
) {
    const coordinate = getDirectionsWaypointCoordinate(waypoint);

    if (!coordinate) {
        return null;
    }

    if (
        waypoint?.kind === CURRENT_LOCATION_DIRECTIONS_WAYPOINT_ID &&
        rerouteHeading !== null
    ) {
        return {
            latitude: coordinate[1],
            longitude: coordinate[0],
            heading: rerouteHeading,
        };
    }

    const roadHint =
        waypoint?.kind === CURRENT_LOCATION_DIRECTIONS_WAYPOINT_ID
            ? getCurrentLocationRoadHint(waypoint.location, now)
            : null;

    return {
        latitude: coordinate[1],
        longitude: coordinate[0],
        ...(roadHint ? { road_hint: roadHint } : {}),
    };
}
