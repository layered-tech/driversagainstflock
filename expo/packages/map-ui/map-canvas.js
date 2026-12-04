import { RouteLayers } from './route-layers';

export function NavigationMapCanvas({
    MapView,
    baseLayers,
    beforeRoute,
    routeLayers,
    overlays,
    children,
    navigationPuckVariant,
    onLayout,
    mapboxBrandingIsVisible,
    mapboxAttributionPosition,
    mapViewRef,
    mapboxLogoPosition,
    cameraIsLocked,
    isDrivingMode,
    hideCompassDuringNavigation,
    mapCompassPosition,
    handleMapCameraChanged,
    handleMapFinishedLoading,
    refreshLocationPuckAfterMapAttachment,
    handleMapFinishedRenderingFrameFully,
    handleMapPress,
    preferredFramesPerSecond,
    mapLayerSlots,
    mapStyleURL,
    mapTextureViewIsRequired,
}) {
    return (
        <MapView
            persistentBase
            persistent={navigationPuckVariant !== 'auto-play'}
            onLayout={onLayout}
            attributionEnabled={mapboxBrandingIsVisible}
            attributionPosition={mapboxAttributionPosition}
            className="flex-1"
            ref={mapViewRef}
            scaleBarEnabled={false}
            logoEnabled={mapboxBrandingIsVisible}
            logoPosition={mapboxLogoPosition}
            scrollEnabled={!cameraIsLocked}
            zoomEnabled={!cameraIsLocked}
            rotateEnabled={!cameraIsLocked}
            pitchEnabled={!cameraIsLocked}
            compassEnabled={
                isDrivingMode && !hideCompassDuringNavigation && !cameraIsLocked
            }
            compassPosition={mapCompassPosition}
            onCameraChanged={handleMapCameraChanged}
            onDidFinishLoadingMap={handleMapFinishedLoading}
            onDidFinishLoadingStyle={refreshLocationPuckAfterMapAttachment}
            onDidFinishRenderingFrameFully={
                handleMapFinishedRenderingFrameFully
            }
            onPress={handleMapPress}
            preferredFramesPerSecond={preferredFramesPerSecond}
            projection={mapLayerSlots.mapProjection}
            styleURL={mapStyleURL}
            surfaceView={!mapTextureViewIsRequired}
        >
            {baseLayers}
            {beforeRoute}
            {routeLayers ? <RouteLayers {...routeLayers} /> : null}
            {overlays}
            {children}
        </MapView>
    );
}
