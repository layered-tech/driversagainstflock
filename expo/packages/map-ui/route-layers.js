import Mapbox from '@rnmapbox/maps';

const SELECTED_DIRECTIONS_ROUTE_FILTER = ['==', ['get', 'selected'], true];
const ALTERNATE_DIRECTIONS_ROUTE_FILTER = ['!=', ['get', 'selected'], true];

export function RouteLayers({
    directionsRouteFeatureCollection,
    locationPuckMapLoadEpoch,
    isDuskNightMapLightPreset,
    mapLayerSlots,
    mapRoutePalette,
    selectedDirectionsRouteColorExpression,
}) {
    return (
        <Mapbox.ShapeSource
            id="directions-route-source"
            key={`directions-route-source-${locationPuckMapLoadEpoch}`}
            shape={directionsRouteFeatureCollection}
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
