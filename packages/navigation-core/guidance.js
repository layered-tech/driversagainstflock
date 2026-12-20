import {
    ACTIVE_ROUTE_DEVIATION_THRESHOLD_METERS,
    getActiveRouteDeviationDistanceMeters,
} from './active-route-deviation.js';
import {
    getCoordinateBearingDegrees,
    getLocationCoordinate,
    getRouteBoundsFromCoordinates,
    getStoredNumber,
    normalizeRouteCoordinate,
} from './coordinates.js';
import { getDirectionsManeuverTypeLabel } from './formatters.js';
import { shouldKeepCurrentManeuverActive } from './navigation-advancement.js';
import { shouldHoldRoundaboutManeuver } from './roundabout-guidance.js';
import {
    getRemainingRouteWaypoints,
    getRouteProjectionPath,
    projectCoordinateOntoRoute,
} from './route-projection.js';
import { getRouteOptions, getSelectedRouteOption } from './route-options.js';
import { getDirectionsWaypointCoordinate } from './waypoints.js';

const DIRECTIONS_PROGRESS_JITTER_TOLERANCE_METERS = 25;

function getStepWaypointIndex(step, fallbackIndex = 0) {
    const waypoint = Array.isArray(step?.way_points)
        ? getStoredNumber(step.way_points[fallbackIndex])
        : null;

    return waypoint === null ? null : Math.max(0, Math.round(waypoint));
}

function getClosestRoutePosition(
    projectionPath,
    userCoordinate,
    previousProgress,
) {
    const projection = projectCoordinateOntoRoute(
        projectionPath,
        userCoordinate,
        {
            previousDistanceAlongRouteMeters:
                previousProgress?.alongRouteDistance,
        },
    );

    if (projection) {
        return projection;
    }

    return {
        alongRouteDistance: 0,
        coordinateIndex: 0,
        distanceFromRoute: null,
        segmentFraction: 0,
    };
}

function clampRouteCoordinateIndex(index, coordinatesLength) {
    if (coordinatesLength <= 0 || index === null) {
        return 0;
    }

    return Math.min(coordinatesLength - 1, Math.max(0, Math.round(index)));
}

function getRouteManeuversWithProgress(
    maneuvers,
    coordinates,
    cumulativeDistances,
) {
    return maneuvers.map((maneuver) => {
        const startWaypointIndex = clampRouteCoordinateIndex(
            getStepWaypointIndex(maneuver, 0),
            coordinates.length,
        );
        const endWaypointIndex = clampRouteCoordinateIndex(
            getStepWaypointIndex(maneuver, 1) ?? startWaypointIndex,
            coordinates.length,
        );
        const normalizedStartWaypointIndex = Math.min(
            startWaypointIndex,
            endWaypointIndex,
        );
        const normalizedEndWaypointIndex = Math.max(
            startWaypointIndex,
            endWaypointIndex,
        );
        const startDistance =
            cumulativeDistances[normalizedStartWaypointIndex] ?? 0;
        const endDistance =
            cumulativeDistances[normalizedEndWaypointIndex] ?? startDistance;

        return {
            ...maneuver,
            endDistance,
            endWaypointIndex: normalizedEndWaypointIndex,
            startDistance,
            startWaypointIndex: normalizedStartWaypointIndex,
        };
    });
}

function decorateActiveManeuver(maneuver, distanceToManeuver) {
    if (!maneuver) {
        return null;
    }

    return {
        ...maneuver,
        distanceToManeuver,
        typeLabel: getDirectionsManeuverTypeLabel(maneuver),
    };
}

function getUpcomingManeuver(maneuvers, progressDistance) {
    return (
        maneuvers.find(
            (maneuver) => maneuver.startDistance > progressDistance,
        ) ?? null
    );
}

function getRemainingSegmentDuration(
    segments,
    cumulativeDistances,
    progressDistance,
) {
    let nextIndex = 0;
    let remainingDuration = 0;
    for (const segment of segments) {
        const [start, end] = segment?.way_points ?? [];
        const duration = getStoredNumber(segment?.duration);
        if (
            !Number.isInteger(start) ||
            !Number.isInteger(end) ||
            start !== nextIndex ||
            end < start ||
            end >= cumulativeDistances.length ||
            duration === null ||
            duration < 0
        ) {
            return null;
        }
        const startDistance = cumulativeDistances[start];
        const endDistance = cumulativeDistances[end];
        const fractionRemaining =
            endDistance > startDistance
                ? Math.min(
                      1,
                      Math.max(
                          0,
                          (endDistance - progressDistance) /
                              (endDistance - startDistance),
                      ),
                  )
                : progressDistance < endDistance
                  ? 1
                  : 0;
        remainingDuration += duration * fractionRemaining;
        nextIndex = end;
    }
    return nextIndex === cumulativeDistances.length - 1
        ? remainingDuration
        : null;
}

function getCurrentManeuver(maneuvers, progressDistance) {
    return (
        maneuvers.find((maneuver, index) => {
            const isLastManeuver = index === maneuvers.length - 1;

            return (
                progressDistance >= maneuver.startDistance &&
                (progressDistance < maneuver.endDistance || isLastManeuver)
            );
        }) ?? null
    );
}

export function createRouteGuidance({
    getDirectionsRouteOptions = getRouteOptions,
    getSelectedDirectionsRouteOption = (route) =>
        getSelectedRouteOption(
            getDirectionsRouteOptions(route),
            route?.selectedRouteKey,
        ),
} = {}) {
    const routeProgressDataCache = new WeakMap();

    function getDirectionsRouteBounds(route) {
        const activeBounds = getRouteBoundsFromCoordinates(
            getSelectedDirectionsRouteOption(route)?.coordinates ??
                route?.coordinates,
        );
        if (!activeBounds || !route?.traveledSegments) return activeBounds;
        const corners = [activeBounds.sw, activeBounds.ne];
        const origin = getDirectionsWaypointCoordinate(route.originalStart);
        if (origin) corners.push(origin);
        for (const segment of route.traveledSegments) {
            const bounds = getRouteBoundsFromCoordinates(segment);
            if (bounds) corners.push(bounds.sw, bounds.ne);
        }
        return getRouteBoundsFromCoordinates(corners);
    }

    /** Fit the driver and remaining route with a 100-meter buffer. */
    function createNavigationOverviewBoundsTracker() {
        const tracker = createDirectionsRouteProgressTracker();

        return (route, userLocation) => {
            const coordinates =
                getSelectedDirectionsRouteOption(route)?.coordinates;
            const userCoordinate = getLocationCoordinate(userLocation);
            const progress = tracker.update(route, userLocation);
            if (
                !userCoordinate ||
                !progress?.coordinate ||
                !coordinates?.length
            ) {
                return getDirectionsRouteBounds(route);
            }

            const bounds = getRouteBoundsFromCoordinates([
                userCoordinate,
                progress.coordinate,
                ...coordinates.slice(progress.coordinateIndex + 1),
            ]);
            if (!bounds) {
                return getDirectionsRouteBounds(route);
            }

            const latitudeBuffer = 100 / 111195;
            const middleLatitude = (bounds.ne[1] + bounds.sw[1]) / 2;
            const longitudeBuffer =
                latitudeBuffer /
                Math.max(0.01, Math.cos((middleLatitude * Math.PI) / 180));
            return {
                sw: [
                    Math.max(-180, bounds.sw[0] - longitudeBuffer),
                    Math.max(-85, bounds.sw[1] - latitudeBuffer),
                ],
                ne: [
                    Math.min(180, bounds.ne[0] + longitudeBuffer),
                    Math.min(85, bounds.ne[1] + latitudeBuffer),
                ],
            };
        };
    }

    function getDirectionsRouteOptionsBounds(route) {
        return getRouteBoundsFromCoordinates(
            getDirectionsRouteOptions(route).flatMap(
                (routeOption) => routeOption.coordinates ?? [],
            ),
        );
    }

    function getRouteProgressData(route) {
        const selectedRoute = getSelectedDirectionsRouteOption(route);
        const coordinates = selectedRoute?.coordinates ?? [];
        const maneuvers = selectedRoute?.maneuvers ?? [];
        const cachedData =
            selectedRoute && typeof selectedRoute === 'object'
                ? routeProgressDataCache.get(selectedRoute)
                : null;

        if (
            cachedData?.coordinates === coordinates &&
            cachedData?.maneuvers === maneuvers
        ) {
            return cachedData;
        }

        const projectionPath = getRouteProjectionPath(coordinates);
        const { cumulativeDistances } = projectionPath;
        const progressData = {
            coordinates,
            cumulativeDistances,
            maneuvers,
            maneuversWithProgress: getRouteManeuversWithProgress(
                maneuvers,
                coordinates,
                cumulativeDistances,
            ),
            projectionPath,
        };

        if (selectedRoute && typeof selectedRoute === 'object') {
            routeProgressDataCache.set(selectedRoute, progressData);
        }

        return progressData;
    }

    function getDirectionsRouteProgress(
        route,
        userLocation,
        previousProgress = null,
    ) {
        const { coordinates, projectionPath } = getRouteProgressData(route);

        if (coordinates.length < 2) {
            return null;
        }

        const userCoordinate = getLocationCoordinate(userLocation);

        if (!userCoordinate) {
            return null;
        }

        return getClosestRoutePosition(
            projectionPath,
            userCoordinate,
            previousProgress,
        );
    }

    function createDirectionsRouteProgressTracker() {
        let coordinates = null;
        let requestedAt = null;
        let previousProgress = null;
        let latestProgress = null;
        let latestRecordedAt = null;

        function reset() {
            coordinates = null;
            requestedAt = null;
            previousProgress = null;
            latestProgress = null;
            latestRecordedAt = null;
        }

        function update(route, userLocation) {
            const nextCoordinates =
                getSelectedDirectionsRouteOption(route)?.coordinates ?? null;
            const nextRequestedAt = route?.requestedAt ?? null;

            if (
                coordinates !== nextCoordinates ||
                requestedAt !== nextRequestedAt
            ) {
                reset();
                coordinates = nextCoordinates;
                requestedAt = nextRequestedAt;
            }

            if (!userLocation) {
                return null;
            }

            const recordedAt = getStoredNumber(
                userLocation.recordedAt ?? userLocation.timestamp,
            );

            if (
                recordedAt !== null &&
                latestRecordedAt !== null &&
                recordedAt < latestRecordedAt
            ) {
                return latestProgress;
            }

            let progress = getDirectionsRouteProgress(
                route,
                userLocation,
                userLocation.roadMatch?.isTeleport
                    ? null
                    : (previousProgress ?? { alongRouteDistance: 0 }),
            );

            if (!progress) {
                return null;
            }

            const isOnRoute =
                getActiveRouteDeviationDistanceMeters({
                    routeProgress: progress,
                    userLocation,
                }) <= ACTIVE_ROUTE_DEVIATION_THRESHOLD_METERS;
            const backwardDistance =
                (previousProgress?.alongRouteDistance ?? 0) -
                progress.alongRouteDistance;

            if (
                isOnRoute &&
                !userLocation.roadMatch?.isTeleport &&
                backwardDistance > 0 &&
                backwardDistance <= DIRECTIONS_PROGRESS_JITTER_TOLERANCE_METERS
            ) {
                progress = {
                    ...previousProgress,
                    distanceFromRoute: progress.distanceFromRoute,
                    distanceFromRouteMeters: progress.distanceFromRouteMeters,
                    distanceFromPathMeters: progress.distanceFromPathMeters,
                };
            }

            latestProgress = progress;
            latestRecordedAt = recordedAt ?? latestRecordedAt;

            if (isOnRoute) {
                previousProgress = progress;
            }

            return progress;
        }

        return { reset, update };
    }

    function getRemainingDirectionsStopWaypoints(route, routeProgress) {
        const { projectionPath } = getRouteProgressData(route);

        return getRemainingRouteWaypoints({
            path: projectionPath,
            progressDistanceMeters: routeProgress?.alongRouteDistance,
            waypoints: route?.stopWaypoints,
        });
    }

    function getRemainingDirectionsRouteValues(
        route,
        userLocation,
        progress = getDirectionsRouteProgress(route, userLocation),
    ) {
        const option = getSelectedDirectionsRouteOption(route);
        const { cumulativeDistances, maneuvers } = getRouteProgressData(route);
        const geometryDistance = cumulativeDistances.at(-1) ?? 0;
        const totalDistance = getStoredNumber(option?.distance);
        const totalDuration = getStoredNumber(option?.duration);
        const progressDistance = Math.min(
            geometryDistance,
            Math.max(0, progress?.alongRouteDistance ?? 0),
        );
        const remainingFraction =
            geometryDistance > 0 ? 1 - progressDistance / geometryDistance : 1;
        const detailedDuration =
            progress && geometryDistance > 0
                ? (getRemainingSegmentDuration(
                      option?.timingSegments ?? [],
                      cumulativeDistances,
                      progressDistance,
                  ) ??
                  getRemainingSegmentDuration(
                      maneuvers,
                      cumulativeDistances,
                      progressDistance,
                  ))
                : null;

        return {
            distanceRemaining:
                totalDistance === null
                    ? null
                    : Math.max(0, totalDistance * remainingFraction),
            durationRemaining:
                detailedDuration ??
                (totalDuration === null
                    ? null
                    : Math.max(0, totalDuration * remainingFraction)),
        };
    }

    function getActiveDirectionsManeuver(
        route,
        userLocation,
        routeProgress = getDirectionsRouteProgress(route, userLocation),
    ) {
        const { coordinates, maneuvers, maneuversWithProgress } =
            getRouteProgressData(route);

        if (coordinates.length < 2 || maneuvers.length === 0) {
            return null;
        }

        if (!routeProgress) {
            const firstManeuver =
                maneuvers.find((maneuver) => maneuver.type !== 11) ??
                maneuvers[0];

            return decorateActiveManeuver(
                firstManeuver,
                getStoredNumber(firstManeuver?.distance),
            );
        }

        const progressDistance = routeProgress.alongRouteDistance;
        const currentManeuver = getCurrentManeuver(
            maneuversWithProgress,
            progressDistance,
        );
        const upcomingManeuver = getUpcomingManeuver(
            maneuversWithProgress,
            progressDistance,
        );

        if (currentManeuver) {
            if (currentManeuver.type === 11 && upcomingManeuver) {
                return decorateActiveManeuver(
                    upcomingManeuver,
                    Math.max(
                        0,
                        upcomingManeuver.startDistance - progressDistance,
                    ),
                );
            }

            if (shouldHoldRoundaboutManeuver(currentManeuver, userLocation)) {
                return decorateActiveManeuver(currentManeuver, 0);
            }

            if (
                shouldKeepCurrentManeuverActive({
                    currentManeuver,
                    progressDistance,
                    upcomingManeuver,
                })
            ) {
                return decorateActiveManeuver(currentManeuver, 0);
            }
        }

        if (upcomingManeuver) {
            return decorateActiveManeuver(
                upcomingManeuver,
                Math.max(0, upcomingManeuver.startDistance - progressDistance),
            );
        }

        return decorateActiveManeuver(
            maneuversWithProgress[maneuversWithProgress.length - 1],
            0,
        );
    }

    function getNextDirectionsManeuver(
        route,
        userLocation,
        routeProgress = getDirectionsRouteProgress(route, userLocation),
    ) {
        const { coordinates, maneuvers, maneuversWithProgress } =
            getRouteProgressData(route);

        if (coordinates.length < 2 || maneuvers.length < 2) {
            return null;
        }

        const progressDistance = routeProgress?.alongRouteDistance ?? 0;
        const activeManeuver = getActiveDirectionsManeuver(
            route,
            userLocation,
            routeProgress,
        );

        const nextManeuver =
            maneuversWithProgress.find((maneuver) => {
                if (maneuver.type === 11) {
                    return false;
                }

                if (
                    activeManeuver?.stepIndex !== undefined &&
                    maneuver.stepIndex <= activeManeuver.stepIndex
                ) {
                    return false;
                }

                return maneuver.startDistance >= progressDistance;
            }) ?? null;

        return decorateActiveManeuver(
            nextManeuver,
            nextManeuver
                ? Math.max(0, nextManeuver.startDistance - progressDistance)
                : 0,
        );
    }

    function getDirectionsManeuverCoordinate(route, maneuver) {
        return (
            getSelectedDirectionsRouteOption(route)?.coordinates?.[
                getStepWaypointIndex(maneuver)
            ] ?? normalizeRouteCoordinate(maneuver?.maneuver?.location)
        );
    }

    function getDirectionsStepHeading(route, stepIndex) {
        const option = getSelectedDirectionsRouteOption(route);
        const step = option?.maneuvers?.find(
            (item) => item.stepIndex === stepIndex,
        );
        const index = getStepWaypointIndex(step);
        const coordinates = option?.coordinates ?? [];
        const coordinate = coordinates[index];
        if (index === null || !coordinate) return null;

        // Skip repeated vertices; at arrival use the final incoming segment.
        for (let next = index + 1; next < coordinates.length; next += 1) {
            if (
                coordinates[next][0] !== coordinate[0] ||
                coordinates[next][1] !== coordinate[1]
            ) {
                return getCoordinateBearingDegrees(
                    coordinate,
                    coordinates[next],
                );
            }
        }
        for (let previous = index - 1; previous >= 0; previous -= 1) {
            if (
                coordinates[previous][0] !== coordinate[0] ||
                coordinates[previous][1] !== coordinate[1]
            ) {
                return getCoordinateBearingDegrees(
                    coordinates[previous],
                    coordinate,
                );
            }
        }
        return null;
    }

    function getDirectionsSteps(route, activeManeuver) {
        const option = getSelectedDirectionsRouteOption(route);
        const maneuvers = option?.maneuvers ?? [];
        const activeIndex = maneuvers.findIndex(
            (step) => step.stepIndex === activeManeuver?.stepIndex,
        );

        return maneuvers.map((step, index) => ({
            ...step,
            coordinate: getDirectionsManeuverCoordinate(route, step),
            typeLabel: getDirectionsManeuverTypeLabel(step),
            isCurrent: index === activeIndex,
            displayDistance:
                index === activeIndex
                    ? activeManeuver.distanceToManeuver
                    : step.distance,
        }));
    }

    return {
        getDirectionsRouteBounds,
        createNavigationOverviewBoundsTracker,
        getDirectionsRouteOptionsBounds,
        getDirectionsRouteProgress,
        createDirectionsRouteProgressTracker,
        getRemainingDirectionsStopWaypoints,
        getRemainingDirectionsRouteValues,
        getActiveDirectionsManeuver,
        getNextDirectionsManeuver,
        getDirectionsManeuverCoordinate,
        getDirectionsStepHeading,
        getDirectionsSteps,
    };
}
