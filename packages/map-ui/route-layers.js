import Mapbox from '@rnmapbox/maps';
import { projectCoordinateOntoRoute } from '../navigation-core/route-projection.js';

const SELECTED_DIRECTIONS_ROUTE_FILTER = ['==', ['get', 'selected'], true];
const ALTERNATE_DIRECTIONS_ROUTE_FILTER = ['!=', ['get', 'selected'], true];

function getPressedRoute(event, routes) {
    // Mapbox can report the same route for both its casing and its line.
    const hits = new Set(
        event.features?.map((feature) => feature.properties?.routeKey),
    );
    const candidates = routes.filter(
        ({ properties }) =>
            !properties.traveled && hits.has(properties.routeKey),
    );
    if (candidates.length < 2) return candidates[0];

    let nearest;
    let nearestDistance = Infinity;
    for (const route of candidates) {
        const projection = projectCoordinateOntoRoute(
            route.geometry.coordinates,
            event.coordinates,
            { tieToleranceMeters: 0 },
        );
        if (!projection) continue;
        const distance = projection.distanceFromRouteMeters;
        if (
            distance < nearestDistance ||
            (distance === nearestDistance && route.properties.selected)
        ) {
            nearest = route;
            nearestDistance = distance;
        }
    }
    return nearest;
}

export function RouteLayers({
    directionsRouteFeatureCollection,
    locationPuckMapLoadEpoch,
    isDuskNightMapLightPreset,
    mapLayerSlots,
    mapRoutePalette,
    onRouteSelect,
    selectedDirectionsRouteColorExpression,
}) {
    function handleRoutePress(event) {
        const route = getPressedRoute(
            event,
            directionsRouteFeatureCollection.features,
        );
        if (route && !route.properties.selected) {
            onRouteSelect(route.properties.routeKey);
        }
    }

    return (
        <Mapbox.ShapeSource
            id="directions-route-source"
            key={`directions-route-source-${locationPuckMapLoadEpoch}`}
            shape={directionsRouteFeatureCollection}
            onPress={onRouteSelect ? handleRoutePress : undefined}
        >
            <Mapbox.LineLayer
                id="directions-route-alternate-casing"
                filter={ALTERNATE_DIRECTIONS_ROUTE_FILTER}
                slot={mapLayerSlots.routePath}
                style={{
                    lineCap: 'round',
                    lineColor: mapRoutePalette.alternateCasing,
                    lineElevationReference:
                        mapLayerSlots.routeLineElevationReference,
                    lineEmissiveStrength: isDuskNightMapLightPreset ? 1 : 0,
                    lineJoin: 'round',
                    lineOpacity: isDuskNightMapLightPreset ? 0.88 : 0.72,
                    lineOcclusionOpacity:
                        mapLayerSlots.routeLineOcclusionOpacity,
                    lineWidth: [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        4,
                        5,
                        12,
                        7,
                        18,
                        12,
                    ],
                    lineZOffset: mapLayerSlots.routeLineZOffset,
                }}
            />
            <Mapbox.LineLayer
                id="directions-route-alternate-line"
                filter={ALTERNATE_DIRECTIONS_ROUTE_FILTER}
                slot={mapLayerSlots.routePath}
                style={{
                    lineCap: 'round',
                    lineColor: mapRoutePalette.alternateLine,
                    lineElevationReference:
                        mapLayerSlots.routeLineElevationReference,
                    lineEmissiveStrength: isDuskNightMapLightPreset ? 1 : 0,
                    lineJoin: 'round',
                    lineOpacity: isDuskNightMapLightPreset ? 0.8 : 0.68,
                    lineOcclusionOpacity:
                        mapLayerSlots.routeLineOcclusionOpacity,
                    lineWidth: [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        4,
                        2.5,
                        12,
                        4,
                        18,
                        7,
                    ],
                    lineZOffset: mapLayerSlots.routeLineZOffset,
                }}
            />
            <Mapbox.LineLayer
                id="directions-route-casing"
                filter={SELECTED_DIRECTIONS_ROUTE_FILTER}
                slot={mapLayerSlots.routePath}
                style={{
                    lineCap: 'round',
                    lineColor: mapRoutePalette.selectedCasing,
                    lineElevationReference:
                        mapLayerSlots.routeLineElevationReference,
                    lineEmissiveStrength: isDuskNightMapLightPreset ? 1 : 0,
                    lineJoin: 'round',
                    lineOpacity: isDuskNightMapLightPreset ? 0.96 : 0.92,
                    lineOcclusionOpacity:
                        mapLayerSlots.routeLineOcclusionOpacity,
                    lineWidth: [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        4,
                        6,
                        12,
                        9,
                        18,
                        15,
                    ],
                    lineZOffset: mapLayerSlots.routeLineZOffset,
                }}
            />
            <Mapbox.LineLayer
                id="directions-route-line"
                filter={SELECTED_DIRECTIONS_ROUTE_FILTER}
                slot={mapLayerSlots.routePath}
                style={{
                    lineCap: 'round',
                    lineColor: selectedDirectionsRouteColorExpression,
                    lineElevationReference:
                        mapLayerSlots.routeLineElevationReference,
                    lineEmissiveStrength: isDuskNightMapLightPreset ? 1 : 0,
                    lineJoin: 'round',
                    lineOpacity: isDuskNightMapLightPreset ? 1 : 0.94,
                    lineOcclusionOpacity:
                        mapLayerSlots.routeLineOcclusionOpacity,
                    lineWidth: [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        4,
                        3.5,
                        12,
                        5.5,
                        18,
                        10,
                    ],
                    lineZOffset: mapLayerSlots.routeLineZOffset,
                }}
            />
        </Mapbox.ShapeSource>
    );
}
