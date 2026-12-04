import { getFiniteNumber, normalizeCoordinatePair } from './location.js';
import {
    formatDirectionsDistance,
    formatDirectionsDuration,
    getDirectionsDistanceEstimate,
} from '../navigation-core/formatters.js';
import {
    getAutoPlayRouteChoiceText,
    getAutoPlayTripEstimateValues,
    makeAutoPlayTripSteps,
} from './template-state.js';

function getTimezone() {
    return (
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago'
    );
}

export function getTripPointFromCoordinate(coordinate, name, estimates) {
    const normalizedCoordinate = normalizeCoordinatePair(coordinate);

    if (!normalizedCoordinate) {
        return null;
    }

    return {
        latitude: normalizedCoordinate[1],
        longitude: normalizedCoordinate[0],
        name,
        travelEstimates: estimates,
    };
}

function getWaypointLocationCoordinate(waypoint) {
    if (
        waypoint?.location?.latitude === null ||
        waypoint?.location?.latitude === undefined ||
        waypoint?.location?.longitude === null ||
        waypoint?.location?.longitude === undefined
    ) {
        return null;
    }

    const latitude = getFiniteNumber(waypoint?.location?.latitude);
    const longitude = getFiniteNumber(waypoint?.location?.longitude);

    return normalizeCoordinatePair([longitude, latitude]);
}

export function makeTravelEstimates(distanceMeters, durationSeconds, tripText) {
    const distanceRemaining = getDirectionsDistanceEstimate(distanceMeters) ?? {
        unit: 'feet',
        value: 0,
    };

    return {
        distanceRemaining,
        timeRemaining: {
            seconds: Math.max(0, Math.round(Number(durationSeconds) || 0)),
            timezone: getTimezone(),
        },
        ...(tripText ? { tripText: { text: tripText } } : {}),
    };
}

function getManeuverCoordinate(routeOption, maneuver, fallbackIndex) {
    const waypointIndex = Array.isArray(maneuver?.way_points)
        ? Math.max(0, Math.round(Number(maneuver.way_points[0]) || 0))
        : fallbackIndex;

    return (
        normalizeCoordinatePair(routeOption.coordinates?.[waypointIndex]) ??
        normalizeCoordinatePair(maneuver?.maneuver?.location) ??
        normalizeCoordinatePair(routeOption.coordinates?.[fallbackIndex]) ??
        normalizeCoordinatePair(routeOption.coordinates?.[0])
    );
}

function makeTripSteps(routeOption, route, { includeOrigin = false } = {}) {
    const maneuvers = routeOption?.maneuvers ?? [];
    const steps = [];
    const estimateValues = getAutoPlayTripEstimateValues(routeOption);

    maneuvers.forEach((maneuver, index) => {
        const coordinate = getManeuverCoordinate(routeOption, maneuver, index);
        const instruction =
            maneuver.instruction ||
            maneuver.name ||
            (index === 0 ? 'Start route' : 'Continue');
        const step = getTripPointFromCoordinate(
            coordinate,
            instruction,
            makeTravelEstimates(
                estimateValues.maneuverEstimates[index]?.distanceMeters,
                estimateValues.maneuverEstimates[index]?.durationSeconds,
                instruction,
            ),
        );

        if (step) {
            steps.push(step);
        }
    });

    const destinationCoordinate =
        normalizeCoordinatePair(
            routeOption.coordinates?.[routeOption.coordinates.length - 1],
        ) ?? getWaypointLocationCoordinate(route?.destination);
    const destinationName =
        route?.destination?.label ||
        route?.destination?.inputValue ||
        'Destination';
    const destinationStep = getTripPointFromCoordinate(
        destinationCoordinate,
        destinationName,
        makeTravelEstimates(
            estimateValues.destination.distanceMeters,
            estimateValues.destination.durationSeconds,
            destinationName,
        ),
    );

    const startCoordinate =
        getWaypointLocationCoordinate(route?.start) ??
        normalizeCoordinatePair(routeOption?.coordinates?.[0]);
    const startStep = getTripPointFromCoordinate(
        startCoordinate,
        route?.start?.label || 'Start',
        makeTravelEstimates(
            estimateValues.origin.distanceMeters,
            estimateValues.origin.durationSeconds,
            'Start',
        ),
    );

    return makeAutoPlayTripSteps({
        destinationStep,
        includeOrigin,
        maneuverSteps: steps,
        originStep: startStep,
    });
}

export function makeAutoPlayRouteChoice(
    routeOption,
    route,
    { includeOrigin = false, selectionSummary } = {},
) {
    const routeLabel = routeOption?.routeLabel || 'Route';
    const routeSummary =
        selectionSummary ||
        [
            formatDirectionsDuration(routeOption?.duration),
            formatDirectionsDistance(routeOption?.distance),
        ]
            .filter(Boolean)
            .join(' - ');
    const steps = makeTripSteps(routeOption, route, { includeOrigin });
    const routeChoiceText = getAutoPlayRouteChoiceText({
        routeLabel,
        selectionSummary: routeSummary,
    });

    if (steps.length < 2) {
        return null;
    }

    return {
        ...routeChoiceText,
        id: routeOption?.routeKey || 'route',
        steps,
    };
}
