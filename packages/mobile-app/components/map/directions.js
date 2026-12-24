import product from '@shared/mobile-app/product';
import {
    getStoredNumber,
    normalizeRouteCoordinate,
} from '@shared/navigation-core/coordinates.js';
import { createRouteGuidance } from '@shared/navigation-core/guidance.js';
import {
    applyRouteOption,
    getRouteOptions,
    getSelectedRouteOption,
    normalizeRouteGeometry,
} from '@shared/navigation-core/route-options.js';
import { EMPTY_FEATURE_COLLECTION } from './constants';
import {
    getPlaceAddress,
    getPlaceCoordinate,
    getPlaceDisplayName,
    getPlaceTypeLabel,
} from './place-formatters';

export * from '@shared/navigation-core/formatters.js';
export * from '@shared/navigation-core/waypoints.js';

export const DIRECTIONS_FIELD_START = 'start';
export const DIRECTIONS_FIELD_STOP = 'stop';
export const DIRECTIONS_FIELD_DESTINATION = 'destination';
export const DIRECTIONS_MODE_SEARCH = 'search';
export const DIRECTIONS_MODE_DIRECTIONS = 'directions';
export const DIRECTIONS_ROUTE_FASTEST = 'direct';
export const DIRECTIONS_ROUTE_PRIVATE = 'ideal';
export const DIRECTIONS_DEBUG_AVOID_POLYGONS = 'avoid_polygons';
export const DIRECTIONS_DEBUG_DESTINATION_LINE = 'destination_line';
export const DIRECTIONS_DEBUG_ENDPOINT_BUFFERS = 'endpoint_buffers';
export const DIRECTIONS_DEBUG_SEARCH_ZONE = 'search_zone';

const DIRECTIONS_DEBUG_ROLES = new Set([
    DIRECTIONS_DEBUG_AVOID_POLYGONS,
    DIRECTIONS_DEBUG_DESTINATION_LINE,
    DIRECTIONS_DEBUG_ENDPOINT_BUFFERS,
    DIRECTIONS_DEBUG_SEARCH_ZONE,
]);

const ROUTE_LABELS = {
    [DIRECTIONS_ROUTE_FASTEST]: 'Fastest',
    [DIRECTIONS_ROUTE_PRIVATE]: 'Private',
};

export function createPlaceDirectionsWaypoint({
    address,
    name,
    place,
    result,
}) {
    const coordinate = getPlaceCoordinate(place);

    if (!coordinate) {
        return null;
    }

    const displayName = name || getPlaceDisplayName(place, result);
    const displayAddress = address || getPlaceAddress(place, result);
    const typeLabel = getPlaceTypeLabel(place);
    const subtitle = [typeLabel, displayAddress].filter(Boolean).join(' - ');

    return {
        id: result?.placeId || place?.id || result?.id || displayName,
        inputValue: displayAddress || displayName,
        kind: 'place',
        label: displayName,
        location: {
            latitude: coordinate[1],
            longitude: coordinate[0],
        },
        place,
        placeId: result?.placeId || place?.id || result?.id || null,
        result,
        subtitle,
    };
}

function coordinatesAreEqual(firstCoordinate, secondCoordinate) {
    return (
        Array.isArray(firstCoordinate) &&
        Array.isArray(secondCoordinate) &&
        firstCoordinate.length >= 2 &&
        secondCoordinate.length >= 2 &&
        firstCoordinate[0] === secondCoordinate[0] &&
        firstCoordinate[1] === secondCoordinate[1]
    );
}

function normalizeDebugLineStringCoordinates(coordinates) {
    if (!Array.isArray(coordinates)) {
        return [];
    }

    return coordinates.map(normalizeRouteCoordinate).filter(Boolean);
}

function normalizeDebugLinearRing(ring) {
    const coordinates = normalizeDebugLineStringCoordinates(ring);

    if (coordinates.length < 3) {
        return [];
    }

    const firstCoordinate = coordinates[0];
    const lastCoordinate = coordinates[coordinates.length - 1];

    return coordinatesAreEqual(firstCoordinate, lastCoordinate)
        ? coordinates
        : [...coordinates, firstCoordinate];
}

function normalizeDebugPolygonCoordinates(coordinates) {
    if (!Array.isArray(coordinates)) {
        return [];
    }

    return coordinates.map(normalizeDebugLinearRing).filter((ring) => {
        return ring.length >= 4;
    });
}

function normalizeDebugMultiPolygonCoordinates(coordinates) {
    if (!Array.isArray(coordinates)) {
        return [];
    }

    return coordinates
        .map(normalizeDebugPolygonCoordinates)
        .filter((polygon) => polygon.length > 0);
}

function normalizeDirectionsDebugGeometry(geometry) {
    switch (geometry?.type) {
        case 'LineString': {
            const coordinates = normalizeDebugLineStringCoordinates(
                geometry.coordinates,
            );

            return coordinates.length >= 2
                ? { type: 'LineString', coordinates }
                : null;
        }
        case 'Polygon': {
            const coordinates = normalizeDebugPolygonCoordinates(
                geometry.coordinates,
            );

            return coordinates.length > 0
                ? { type: 'Polygon', coordinates }
                : null;
        }
        case 'MultiPolygon': {
            const coordinates = normalizeDebugMultiPolygonCoordinates(
                geometry.coordinates,
            );

            return coordinates.length > 0
                ? { type: 'MultiPolygon', coordinates }
                : null;
        }
        default:
            return null;
    }
}

function getDirectionsDebugFeatureRole(feature, fallbackRole) {
    const role =
        typeof feature?.properties?.debugRole === 'string'
            ? feature.properties.debugRole
            : typeof feature?.properties?.debug_role === 'string'
              ? feature.properties.debug_role
              : fallbackRole;

    return DIRECTIONS_DEBUG_ROLES.has(role) ? role : fallbackRole;
}

function normalizeDirectionsDebugFeature(feature, fallbackRole = null) {
    if (!feature || typeof feature !== 'object' || Array.isArray(feature)) {
        return null;
    }

    const geometry = normalizeDirectionsDebugGeometry(
        feature.type === 'Feature' ? feature.geometry : feature,
    );

    if (!geometry) {
        return null;
    }

    const properties =
        feature.properties &&
        typeof feature.properties === 'object' &&
        !Array.isArray(feature.properties)
            ? feature.properties
            : {};
    const debugRole = getDirectionsDebugFeatureRole(feature, fallbackRole);

    if (!debugRole) {
        return null;
    }

    return {
        type: 'Feature',
        geometry,
        properties: {
            ...properties,
            debugRole,
        },
    };
}

function getExclusionZoneDebugFeature(exclusionZone) {
    if (!exclusionZone) {
        return null;
    }

    return normalizeDirectionsDebugFeature(
        exclusionZone.type === 'Feature'
            ? {
                  ...exclusionZone,
                  properties: {
                      ...(exclusionZone.properties ?? {}),
                      debugRole: DIRECTIONS_DEBUG_AVOID_POLYGONS,
                  },
              }
            : {
                  type: 'Feature',
                  geometry: exclusionZone,
                  properties: {
                      debugRole: DIRECTIONS_DEBUG_AVOID_POLYGONS,
                  },
              },
        DIRECTIONS_DEBUG_AVOID_POLYGONS,
    );
}

function normalizeCameraDirection(direction) {
    const start = getStoredNumber(direction?.start);
    const end = getStoredNumber(direction?.end);

    if (start === null || end === null) {
        return null;
    }

    return {
        end,
        isRange: direction?.is_range === true || direction?.isRange === true,
        start,
    };
}

function normalizeRouteCameraNode(candidate) {
    const coordinate = normalizeRouteCoordinate(candidate?.coordinate);
    const progressFraction = getStoredNumber(
        candidate?.route_progress_fraction ?? candidate?.routeProgressFraction,
    );
    const progressMeters = getStoredNumber(
        candidate?.route_progress_meters ?? candidate?.routeProgressMeters,
    );
    const osmId = candidate?.osm_id ?? candidate?.osmId ?? null;

    if (!coordinate) {
        return null;
    }

    const directions = Array.isArray(candidate?.directions)
        ? candidate.directions.map(normalizeCameraDirection).filter(Boolean)
        : [];

    return {
        coordinate,
        directionKnown:
            candidate?.direction_known === true ||
            candidate?.directionKnown === true ||
            directions.length > 0,
        directions,
        label:
            typeof (candidate?.label ?? candidate?.name) === 'string'
                ? (candidate.label ?? candidate.name).trim() || null
                : null,
        operator:
            typeof candidate?.operator === 'string'
                ? candidate.operator.trim() || null
                : null,
        osmId:
            osmId === null || osmId === undefined || String(osmId).trim() === ''
                ? null
                : String(osmId),
        routeProgressFraction:
            progressFraction === null
                ? null
                : Math.min(1, Math.max(0, progressFraction)),
        routeProgressMeters:
            progressMeters === null ? null : Math.max(0, progressMeters),
    };
}

function mergeRouteMonitoringCameraNodes(cameraNodes) {
    const stableCamerasById = new Map();
    const camerasWithoutStableIds = [];

    for (const cameraNode of cameraNodes) {
        if (!cameraNode) {
            continue;
        }

        if (!cameraNode.osmId) {
            camerasWithoutStableIds.push(cameraNode);
            continue;
        }

        const existingCamera = stableCamerasById.get(cameraNode.osmId);

        stableCamerasById.set(cameraNode.osmId, {
            ...existingCamera,
            ...cameraNode,
            directions:
                cameraNode.directions.length > 0
                    ? cameraNode.directions
                    : (existingCamera?.directions ?? []),
            label: cameraNode.label ?? existingCamera?.label ?? null,
            operator: cameraNode.operator ?? existingCamera?.operator ?? null,
        });
    }

    return [...stableCamerasById.values(), ...camerasWithoutStableIds];
}

export function normalizeDirectionsRoute(route, routeKey) {
    const geometry = normalizeRouteGeometry(route);
    const resolvedRouteKey =
        routeKey || route?.routeKey || route?.key || DIRECTIONS_ROUTE_PRIVATE;

    const rawCameraCandidates = Array.isArray(route?.camera_candidates)
        ? route.camera_candidates
        : Array.isArray(route?.cameraCandidates)
          ? route.cameraCandidates
          : [];
    const normalizedCameraCandidates = rawCameraCandidates
        .map(normalizeRouteCameraNode)
        .filter(Boolean);
    const rawMonitoringCameraNodes = Array.isArray(
        route?.monitoring_camera_nodes,
    )
        ? route.monitoring_camera_nodes
        : Array.isArray(route?.monitoringCameraNodes)
          ? route.monitoringCameraNodes
          : [];
    const normalizedMonitoringCameraNodes = rawMonitoringCameraNodes
        .map(normalizeRouteCameraNode)
        .filter(Boolean);
    const monitoringCameraNodes = mergeRouteMonitoringCameraNodes([
        ...normalizedCameraCandidates,
        ...normalizedMonitoringCameraNodes,
    ]);
    const cameraContractShapeIsComplete =
        normalizedCameraCandidates.length === rawCameraCandidates.length &&
        normalizedMonitoringCameraNodes.length ===
            rawMonitoringCameraNodes.length;
    const cameraCandidatesHaveStableIds = normalizedCameraCandidates.every(
        (camera) => camera.osmId !== null,
    );
    const cameraDirectionsAreUsable = monitoringCameraNodes.every(
        (camera) =>
            camera.directionKnown !== true || camera.directions.length > 0,
    );

    return {
        avoidanceSearchComplete:
            route?.avoidance_search_complete === true ||
            route?.avoidanceSearchComplete === true,
        cameraCandidates: normalizedCameraCandidates.filter(
            (candidate) => candidate.osmId !== null,
        ),
        cameraCoverageComplete:
            cameraContractShapeIsComplete &&
            cameraCandidatesHaveStableIds &&
            cameraDirectionsAreUsable &&
            (route?.camera_coverage_complete === true ||
                route?.cameraCoverageComplete === true),
        ...geometry,
        monitoringCameraNodes,
        nodeCount: getStoredNumber(
            route?.node_count ?? route?.fastest_route_node_count,
        ),
        scoredNodeCount: getStoredNumber(
            route?.scored_node_count ?? route?.scoredNodeCount,
        ),
        routeKey: resolvedRouteKey,
        routeLabel: ROUTE_LABELS[resolvedRouteKey] || 'Route',
    };
}

export function getDirectionsRouteOptions(route) {
    if (route?.routes && typeof route.routes === 'object') {
        return [DIRECTIONS_ROUTE_PRIVATE, DIRECTIONS_ROUTE_FASTEST]
            .map((routeKey) => route.routes[routeKey])
            .filter((routeOption) => routeOption?.coordinates?.length >= 2);
    }

    return getRouteOptions(route);
}

export function getSelectedDirectionsRouteOption(route) {
    const options = getDirectionsRouteOptions(route);
    const selected = getSelectedRouteOption(options, route?.selectedRouteKey);
    return selected?.routeKey ? selected : null;
}

export function getSelectedDirectionsRouteKey(route) {
    return (
        getSelectedDirectionsRouteOption(route)?.routeKey ||
        DIRECTIONS_ROUTE_FASTEST
    );
}

export function selectDirectionsRoute(route, routeKey) {
    const options = getDirectionsRouteOptions(route);
    const selectedRoute =
        options.find((option) => option.routeKey === routeKey) ??
        getSelectedDirectionsRouteOption(route);
    if (!selectedRoute) return route;

    return {
        ...applyRouteOption(route, selectedRoute),
        cameraCandidates: selectedRoute.cameraCandidates,
        cameraCoverageComplete: selectedRoute.cameraCoverageComplete,
        monitoringCameraNodes: selectedRoute.monitoringCameraNodes,
        nodeCount: selectedRoute.nodeCount,
        scoredNodeCount: selectedRoute.scoredNodeCount,
    };
}

function navigationRouteLabel(path, index, usedLabels) {
    let roads = path.main_roads;
    if (!Array.isArray(roads) || !roads.length) {
        const distances = new Map();
        for (const maneuver of path.maneuvers ?? []) {
            const name = maneuver.name?.trim();
            if (name && maneuver.distance > 0) {
                distances.set(
                    name,
                    (distances.get(name) ?? 0) + Number(maneuver.distance),
                );
            }
        }
        roads = [...distances.keys()].sort(
            (a, b) => distances.get(b) - distances.get(a),
        );
    }

    const [main, secondary] = roads.map((road) =>
        road.trim().replace(/^(I|US|[A-Z]{2})\s+(\d+[A-Z]?)$/, '$1-$2'),
    );
    if (!main) return index === 0 ? 'Direct' : `Alternate ${index}`;

    const primary = `Via ${main}`;
    let label = primary;
    if (usedLabels.has(label) && secondary) label += ` & ${secondary}`;
    if (usedLabels.has(label)) label = `${primary} (${index + 1})`;
    usedLabels.add(label);
    return label;
}

export function normalizeDirectionsRouteResponse(result) {
    const directSource = result?.routes?.direct ?? result?.direct ?? null;
    if (product.slug === 'navigator') {
        // Older servers and saved fixtures may only expose the direct path.
        const paths =
            result?.navigation_routes ?? (directSource ? [directSource] : []);
        if (!Array.isArray(paths) || !paths.length) {
            throw new Error('Directions response did not include a route.');
        }

        const usedLabels = new Set();
        const routeOptions = paths.map((path, index) => ({
            ...normalizeRouteGeometry(path),
            routeKey:
                index === 0 ? DIRECTIONS_ROUTE_FASTEST : `alternate-${index}`,
            routeLabel: navigationRouteLabel(path, index, usedLabels),
        }));

        return selectDirectionsRoute(
            { routeOptions },
            DIRECTIONS_ROUTE_FASTEST,
        );
    }

    const idealSource =
        result?.routes?.ideal ?? result?.ideal ?? result?.route ?? null;
    const fastestRouteNodeCount = getStoredNumber(
        result?.fastest_route_node_count ??
            directSource?.node_count ??
            directSource?.fastest_route_node_count,
    );
    const direct = directSource
        ? normalizeDirectionsRoute(
              {
                  ...directSource,
                  node_count: directSource.node_count ?? fastestRouteNodeCount,
                  fastest_route_node_count:
                      directSource.fastest_route_node_count ??
                      fastestRouteNodeCount,
              },
              DIRECTIONS_ROUTE_FASTEST,
          )
        : null;
    const ideal = idealSource
        ? normalizeDirectionsRoute(idealSource, DIRECTIONS_ROUTE_PRIVATE)
        : null;

    if (!direct && !ideal) {
        throw new Error('Directions response did not include a route.');
    }

    return selectDirectionsRoute(
        {
            avoidanceSearchComplete:
                result?.avoidance_search_complete === true ||
                result?.avoidanceSearchComplete === true,
            fastestRouteNodeCount:
                fastestRouteNodeCount ?? direct?.nodeCount ?? 0,
            routes: {
                ...(direct ? { [DIRECTIONS_ROUTE_FASTEST]: direct } : {}),
                ...(ideal ? { [DIRECTIONS_ROUTE_PRIVATE]: ideal } : {}),
            },
        },
        ideal ? DIRECTIONS_ROUTE_PRIVATE : DIRECTIONS_ROUTE_FASTEST,
    );
}

export function normalizeDirectionsDebugFeatureCollection(
    debugGeometry,
    exclusionZone = null,
) {
    let features = [];

    if (debugGeometry?.type === 'FeatureCollection') {
        features = Array.isArray(debugGeometry.features)
            ? debugGeometry.features
                  .map((feature) => normalizeDirectionsDebugFeature(feature))
                  .filter(Boolean)
            : [];
    } else {
        const feature = normalizeDirectionsDebugFeature(debugGeometry);

        features = feature ? [feature] : [];
    }

    if (features.length === 0) {
        const exclusionZoneFeature =
            getExclusionZoneDebugFeature(exclusionZone);

        if (exclusionZoneFeature) {
            features = [exclusionZoneFeature];
        }
    }

    return features.length > 0
        ? {
              type: 'FeatureCollection',
              features,
          }
        : EMPTY_FEATURE_COLLECTION;
}

export function makeDirectionsRouteFeatureCollection(
    route,
    { isNavigating = false } = {},
) {
    const routeOptions = getDirectionsRouteOptions(route);

    if (routeOptions.length === 0) {
        return EMPTY_FEATURE_COLLECTION;
    }

    const selectedRouteKey = getSelectedDirectionsRouteKey(route);
    const visibleOptions =
        product.slug === 'navigator' && isNavigating
            ? routeOptions.filter(
                  (option) => option.routeKey === selectedRouteKey,
              )
            : routeOptions;

    return {
        type: 'FeatureCollection',
        features: [
            ...(route.traveledSegments ?? []).map((coordinates) => ({
                type: 'Feature',
                geometry: { type: 'LineString', coordinates },
                properties: {
                    selected: true,
                    traveled: true,
                    routeKey: selectedRouteKey,
                },
            })),
            ...visibleOptions.map((routeOption) => {
                const selected = routeOption.routeKey === selectedRouteKey;

                return {
                    type: 'Feature',
                    geometry: {
                        type: 'LineString',
                        coordinates: routeOption.coordinates,
                    },
                    properties: {
                        routeKey: routeOption.routeKey,
                        routeLabel: routeOption.routeLabel,
                        selected,
                    },
                };
            }),
        ],
    };
}

export function makeDirectionsDebugFeatureCollection(
    route,
    debugOverlayIsVisible,
) {
    if (!debugOverlayIsVisible) {
        return EMPTY_FEATURE_COLLECTION;
    }

    return normalizeDirectionsDebugFeatureCollection(
        route?.debugGeometry,
        route?.exclusionZone,
    );
}

export const {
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
} = createRouteGuidance({
    getDirectionsRouteOptions,
    getSelectedDirectionsRouteOption,
});
