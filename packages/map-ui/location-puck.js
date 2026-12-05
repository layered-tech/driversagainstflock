import Mapbox from '@rnmapbox/maps';

export function LocationPuck({
    NavigationPuckImages,
    locationPuckProviderIsReady,
    locationPuck2DFallbackIsSuppressed,
    usesAutoPlayNavigationPuckImages,
    navigationPuckSize,
    locationPuckKey,
    navigationPuckIsVisible,
    navigationPuckBearingImage,
    puckBearing,
    navigationPuckShadowImage,
    userLocationPuckVisible,
    transparentImage,
}) {
    if (!locationPuckProviderIsReady || locationPuck2DFallbackIsSuppressed)
        return null;
    return (
        <>
            <NavigationPuckImages
                autoPlayNavigationPuckSize={
                    usesAutoPlayNavigationPuckImages
                        ? navigationPuckSize
                        : undefined
                }
                navigationPuckSize={
                    usesAutoPlayNavigationPuckImages
                        ? undefined
                        : navigationPuckSize
                }
            />
            <Mapbox.LocationPuck
                key={locationPuckKey}
                bearingImage={
                    navigationPuckIsVisible
                        ? navigationPuckBearingImage
                        : undefined
                }
                puckBearing={puckBearing}
                puckBearingEnabled
                shadowImage={
                    navigationPuckIsVisible
                        ? navigationPuckShadowImage
                        : undefined
                }
                topImage={
                    navigationPuckIsVisible ? transparentImage : undefined
                }
                visible={userLocationPuckVisible}
            />
        </>
    );
}
