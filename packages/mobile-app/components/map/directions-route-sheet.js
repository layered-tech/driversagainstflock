import product from '@shared/mobile-app/product';
import mobilePalette from '@shared/mobile-ui/palette';
import { DuoText as Text } from '../design-system/duo-typography';
import { useDuoDevice } from '../root/duo-device-context';
import { useEffect } from 'react';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { Icon } from '../design-system/icon';
import { DafButton } from '../design-system/primitives';
import { getAvoidableRouteCameraCount } from '../scorecard/scorecard-engine';
import { getAdvancedRouteSettings } from './advanced-route-settings';
import { AdvancedRouteSettings } from './advanced-route-settings-controls';
import {
    DIRECTIONS_ROUTE_FASTEST,
    DIRECTIONS_ROUTE_PRIVATE,
    formatDirectionsDuration,
    getDirectionsRouteOptions,
    getSelectedDirectionsRouteKey,
} from './directions';
import { useDirectionsRouteContext } from './map-screen-context';
import {
    NativeWindBottomSheetModal,
    NativeWindBottomSheetScrollView,
} from './native-components';
import { RoutePreview } from '@shared/mobile-ui/route-preview';
import { getRoutePreviewOption } from './route-option-card';
import { useBottomSheetPresentedState } from './use-bottom-sheet-presented-state';

export function DirectionsRouteSheet() {
    const { width } = useWindowDimensions();
    const duo = useDuoDevice();
    const paneHeaderControls =
        width >= 768 &&
        (Platform?.isPad || (Platform?.OS === 'android' && duo));
    const {
        bottomSheetBackgroundStyle,
        bottomSheetHandleIndicatorStyle,
        bottomSheetAnimatedPosition,
        directionsRoute,
        directionsRouteSheetHasMountedRef,
        directionsRouteSheetRef,
        directionsRouteSheetSnapPoints,
        directionsRouteSheetTrackingHandlers,
        directionsRouteError,
        directionsRouteIsLoading,
        handleDirectionsModeDismiss,
        handleDirectionsAdvancedSettingsApply,
        handleDirectionsRouteSelect,
        handleRouteExportPress,
        handleStartDriving,
        insets,
        mapPreferencesAreLoaded,
        routeExportIsAvailable,
    } = useDirectionsRouteContext();
    const {
        bottomSheetIsPresented,
        handleBottomSheetChange,
        handleBottomSheetDismiss,
    } = useBottomSheetPresentedState({
        onChange: directionsRouteSheetTrackingHandlers.onChange,
        onDismiss: directionsRouteSheetTrackingHandlers.onDismiss,
    });
    const appliedAdvancedSettings = getAdvancedRouteSettings(directionsRoute);
    useEffect(
        () => () => {
            directionsRouteSheetHasMountedRef.current = false;
        },
        [directionsRouteSheetHasMountedRef],
    );
    useEffect(() => {
        if (!mapPreferencesAreLoaded || !directionsRoute) {
            directionsRouteSheetRef.current?.dismiss();
            return undefined;
        }

        let retry = null;
        const presentRouteSheet = () => {
            const routeSheet = directionsRouteSheetRef.current;

            if (!routeSheet) {
                return false;
            }

            routeSheet.present();

            return true;
        };
        const frame = requestAnimationFrame(() => {
            if (!presentRouteSheet()) {
                retry = setTimeout(presentRouteSheet, 300);
            }
        });

        return () => {
            cancelAnimationFrame(frame);

            if (retry !== null) {
                clearTimeout(retry);
            }
        };
    }, [directionsRoute, directionsRouteSheetRef, mapPreferencesAreLoaded]);

    if (!mapPreferencesAreLoaded) {
        return null;
    }

    const routeOptions = getDirectionsRouteOptions(directionsRoute);
    const selectedRouteKey = getSelectedDirectionsRouteKey(directionsRoute);
    const directRoute = routeOptions.find(
        (routeOption) => routeOption.routeKey === DIRECTIONS_ROUTE_FASTEST,
    );
    const privateRoute = routeOptions.find(
        (routeOption) => routeOption.routeKey === DIRECTIONS_ROUTE_PRIVATE,
    );
    const routeCount = routeOptions.length;
    const skippedCameraCount = getAvoidableRouteCameraCount(
        directionsRoute,
        DIRECTIONS_ROUTE_PRIVATE,
    );
    const privateAvoidsCameras = skippedCameraCount > 0;
    const routeCountLabel = `${routeCount} ${routeCount === 1 ? 'route' : 'routes'}`;
    const routeSubtitle =
        product.slug === 'navigator'
            ? routeCountLabel
            : `${routeCountLabel} - ${privateAvoidsCameras ? 1 : 0} avoids cameras`;
    const privateAddsDuration =
        privateRoute && directRoute
            ? formatDirectionsDuration(
                  Math.max(
                      0,
                      (privateRoute.duration ?? 0) -
                          (directRoute.duration ?? 0),
                  ),
              )
            : '';

    return (
        <NativeWindBottomSheetModal
            nativeCloseAction={false}
            ref={directionsRouteSheetRef}
            accessible={false}
            index={0}
            snapPoints={directionsRouteSheetSnapPoints}
            // Dynamic sizing gives a single content-fit detent (no fixed snap points),
            // so the sheet cannot be dragged open further; panning + pan-down-to-close
            // let the user drag it down to dismiss (mirrors the back arrow).
            enableDynamicSizing
            enableOverDrag={false}
            enablePanDownToClose
            backgroundStyle={bottomSheetBackgroundStyle}
            handleIndicatorStyle={bottomSheetHandleIndicatorStyle}
            animatedPosition={bottomSheetAnimatedPosition}
            onAnimate={directionsRouteSheetTrackingHandlers.onAnimate}
            onChange={handleBottomSheetChange}
            onDismiss={handleBottomSheetDismiss}
        >
            {directionsRoute ? (
                <RoutePreview
                    Text={Text}
                    Button={DafButton}
                    ScrollView={NativeWindBottomSheetScrollView}
                    presented={bottomSheetIsPresented}
                    bottomInset={insets.bottom}
                    subtitle={routeSubtitle}
                    closeControl={
                        paneHeaderControls ? (
                            <Pressable
                                accessibilityLabel="Back from route choices"
                                accessibilityRole="button"
                                className="h-10 w-10 items-center justify-center rounded-dafPill bg-daf-surface-alt active:opacity-70 dark:bg-daf-surface-inverse"
                                onPress={handleDirectionsModeDismiss}
                                testID={
                                    Platform.isPad
                                        ? 'tablet-route-choices-close-button'
                                        : 'directions-route-back-button'
                                }
                            >
                                <Icon name="x" size={20} color="#697583" />
                            </Pressable>
                        ) : null
                    }
                    options={routeOptions.map((routeOption) =>
                        getRoutePreviewOption({
                            routeOption,
                            directRoute,
                            fastestRouteNodeCount:
                                directionsRoute.fastestRouteNodeCount ?? 0,
                        }),
                    )}
                    selectedId={selectedRouteKey}
                    onSelect={handleDirectionsRouteSelect}
                    onExport={
                        routeExportIsAvailable
                            ? handleRouteExportPress
                            : undefined
                    }
                    onStart={handleStartDriving}
                    loading={directionsRouteIsLoading}
                >
                    {product.slug !== 'navigator' ? (
                        <>
                            <AdvancedRouteSettings
                                settings={appliedAdvancedSettings}
                                onApply={handleDirectionsAdvancedSettingsApply}
                                loading={directionsRouteIsLoading}
                                error={directionsRouteError}
                            />

                            <View className="flex-row items-center gap-2">
                                <Icon
                                    color={mobilePalette.amber500}
                                    name="triangle-alert"
                                    size={15}
                                />
                                <Text className="min-w-0 flex-1 text-xs font-medium text-daf-text-secondary dark:text-neutral-300">
                                    Private adds{' '}
                                    <Text className="font-bold text-daf-text-primary dark:text-white">
                                        {privateAddsDuration || 'a few minutes'}
                                    </Text>{' '}
                                    to skip {skippedCameraCount} monitored
                                    points
                                </Text>
                            </View>
                        </>
                    ) : null}
                </RoutePreview>
            ) : null}
        </NativeWindBottomSheetModal>
    );
}
