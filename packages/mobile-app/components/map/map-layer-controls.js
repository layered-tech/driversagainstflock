import product from '@shared/mobile-app/product';
import mobilePalette from '@shared/mobile-ui/palette';
import { DuoText as Text } from '../design-system/duo-typography';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Platform,
    Pressable,
    Switch,
    useWindowDimensions,
    View,
} from 'react-native';
import { Icon } from '../design-system/icon';
import {
    DafButton,
    DafChip,
    DafSectionLabel,
} from '../design-system/primitives';
import { TourOverlay } from '../tour-overlay';
import { TourTarget } from '../tour-target';
import { useUserTour } from '../user-tours';
import { MAP_LAYER_STYLES, MAP_LIGHT_PRESET_OPTIONS } from './constants';
import { MapControlButton } from './map-control-button';
import { MapLayerPreview, MapLayersIcon } from './map-layer-preview';
import { MAP_OPTIONS_TOUR } from './map-options-tour';
import { useMapLayerContext } from './map-screen-context';
import {
    NativeWindBottomSheetModal,
    NativeWindBottomSheetScrollView,
} from './native-components';
import { OfflineMapControls } from './offline-map-controls';
import { useWeatherState, weatherStore } from './weather-runtime';
import { useDuoDevice } from '../root/duo-device-context';

function SettingSwitchRow({ label, onValueChange, testID, value }) {
    return (
        <View className="min-h-11 flex-row items-center gap-3">
            <Switch
                accessibilityLabel={label}
                className="shrink-0"
                onValueChange={onValueChange}
                thumbColor="#ffffff"
                trackColor={{
                    false: mobilePalette.lightBorderStrong,
                    true: mobilePalette.green500,
                }}
                value={value}
                testID={testID}
            />
            <Text className="min-w-0 flex-1 text-[15px] font-normal leading-5 text-daf-text-primary dark:text-white">
                {label}
            </Text>
        </View>
    );
}

export function MapLayerButton() {
    const {
        handleMapLayerPress,
        mapLayerAccessibilityLabel,
        mapLayerButtonClassName,
        mapLayerButtonGlassTintColor,
        mapLayerIconColor,
        mapPreferencesAreLoaded,
        selectedMapLayer,
    } = useMapLayerContext();

    if (!mapPreferencesAreLoaded) {
        return null;
    }

    return (
        <MapControlButton
            nativeGroup="map"
            nativeOrder={0}
            nativeVisibilityPriority="low"
            accessibilityHint="Opens map layer options."
            accessibilityLabel={mapLayerAccessibilityLabel}
            accessibilityRole="button"
            className={mapLayerButtonClassName}
            glassTintColor={mapLayerButtonGlassTintColor}
            onPress={handleMapLayerPress}
            testID="map-layer-button"
        >
            <MapLayersIcon
                color={mapLayerIconColor}
                layerKey={selectedMapLayer.key}
            />
        </MapControlButton>
    );
}

export function MapLayerSheet() {
    const weather = useWeatherState();
    const tour = useUserTour(MAP_OPTIONS_TOUR.id);
    const tourTargets = useRef({});
    const tourScrollRef = useRef(null);
    const tourContentRef = useRef(null);
    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const tablet = Platform?.isPad === true && windowWidth >= 768;
    const duo = useDuoDevice();
    const paneHeaderControls =
        tablet || (Platform.OS === 'android' && duo && windowWidth >= 768);
    const [mapSettingsSheetIsPresented, setMapSettingsSheetIsPresented] =
        useState(false);
    const mapSettingsSheetSnapPoints = useMemo(
        () => [Math.round(windowHeight * 0.68)],
        [windowHeight],
    );
    const {
        bottomSheetBackgroundStyle,
        bottomSheetHandleIndicatorStyle,
        cameraConesVisible,
        currentMapBounds,
        handleMapLayerSelect,
        handleMapLayerSheetAnimate,
        handleMapLayerSheetChange,
        handleMapLayerSheetDismiss,
        insets,
        layerSheetResetCount,
        layerSheetRef,
        markerClustersEnabled,
        mapLightPresetPreference,
        mapPreferencesAreLoaded,
        mapStyleURL,
        mapTrafficEnabled,
        policeAlertsVisible,
        preferPrivateRoutes,
        renderBackdrop,
        selectedMapLayer,
        setCameraConesVisible,
        setMarkerClustersEnabled,
        setMapLightPresetPreference,
        setMapTrafficEnabled,
        setPoliceAlertsVisible,
        setPreferPrivateRoutes,
        setSurveillanceMarkersVisible,
        surveillanceMarkersVisible,
    } = useMapLayerContext();

    const handleMapSettingsSheetChange = useCallback(
        (index) => {
            handleMapLayerSheetChange(index);

            if (index >= 0) {
                setMapSettingsSheetIsPresented(true);
            }
        },
        [handleMapLayerSheetChange],
    );
    const handleMapSettingsSheetDismiss = useCallback(() => {
        setMapSettingsSheetIsPresented(false);
        handleMapLayerSheetDismiss();
    }, [handleMapLayerSheetDismiss]);

    useEffect(() => {
        if (
            mapSettingsSheetIsPresented &&
            tour.progress?.status === 'pending'
        ) {
            tour.start();
        }
    }, [mapSettingsSheetIsPresented, tour.progress?.status, tour.start]);

    if (!mapPreferencesAreLoaded) {
        return null;
    }

    const handleSurveillanceMarkersChange = (isVisible) => {
        setSurveillanceMarkersVisible(isVisible);

        if (!isVisible) {
            setMarkerClustersEnabled(false);
            setCameraConesVisible(false);
        }
    };
    const handleMarkerClustersChange = (isVisible) => {
        setMarkerClustersEnabled(isVisible);
    };
    const handleCameraConesChange = (isVisible) => {
        setCameraConesVisible(isVisible);
    };

    const handleResetPress = () => {
        if (product.slug !== 'navigator') {
            setCameraConesVisible(true);
            setMarkerClustersEnabled(true);
            setPreferPrivateRoutes(false);
            setSurveillanceMarkersVisible(true);
        }
        setMapTrafficEnabled(false);
        setPoliceAlertsVisible(false);
    };
    const heading = (
        <View
            className={
                paneHeaderControls
                    ? 'flex-row items-start gap-2 px-4 pb-2 pt-3.5'
                    : 'gap-1'
            }
        >
            <View
                className={
                    paneHeaderControls ? 'min-w-0 flex-1 gap-1 pt-1' : 'gap-1'
                }
            >
                <Text className="font-dafDisplay text-[21px] font-bold text-daf-text-primary dark:text-white">
                    Map settings
                </Text>
                <Text className="text-[13px] font-normal text-daf-text-secondary dark:text-neutral-300">
                    Customize what you see
                </Text>
            </View>
            {paneHeaderControls ? (
                <Pressable
                    accessibilityLabel="Close map settings"
                    accessibilityRole="button"
                    className="h-11 w-11 items-center justify-center rounded-dafPill active:bg-daf-surface-alt dark:active:bg-daf-surface-inverse"
                    onPress={() => layerSheetRef.current?.dismiss()}
                    testID="map-settings-close-button"
                >
                    <Icon color={mobilePalette.ink400} name="x" size={20} />
                </Pressable>
            ) : null}
        </View>
    );

    return (
        <NativeWindBottomSheetModal
            ref={layerSheetRef}
            accessible={false}
            nativeCloseAction={!paneHeaderControls}
            enableDynamicSizing={false}
            snapPoints={mapSettingsSheetSnapPoints}
            enablePanDownToClose
            backdropComponent={renderBackdrop}
            backgroundStyle={bottomSheetBackgroundStyle}
            handleIndicatorStyle={bottomSheetHandleIndicatorStyle}
            onAnimate={handleMapLayerSheetAnimate}
            onChange={handleMapSettingsSheetChange}
            onDismiss={handleMapSettingsSheetDismiss}
        >
            {paneHeaderControls ? heading : null}
            <NativeWindBottomSheetScrollView
                ref={tourScrollRef}
                className="dark:bg-daf-surface-dark bg-white"
                contentContainerStyle={{
                    paddingBottom: tablet ? 24 : insets.bottom + 16,
                    paddingHorizontal: tablet ? 16 : 24,
                }}
                showsVerticalScrollIndicator={false}
                testID={
                    mapSettingsSheetIsPresented
                        ? 'map-settings-sheet'
                        : undefined
                }
            >
                <View
                    ref={tourContentRef}
                    collapsable={false}
                    className="gap-[16px]"
                >
                    {!paneHeaderControls ? heading : null}

                    <View className="gap-0.5">
                        {product.slug !== 'navigator' ? (
                            <>
                                <SettingSwitchRow
                                    label="Show surveillance markers"
                                    onValueChange={
                                        handleSurveillanceMarkersChange
                                    }
                                    testID="map-surveillance-markers-toggle"
                                    value={surveillanceMarkersVisible}
                                />
                                <SettingSwitchRow
                                    label="Cluster nearby markers"
                                    onValueChange={handleMarkerClustersChange}
                                    testID="map-marker-clusters-toggle"
                                    value={markerClustersEnabled}
                                />
                                <SettingSwitchRow
                                    label="Camera direction cones"
                                    onValueChange={handleCameraConesChange}
                                    testID="map-camera-cones-toggle"
                                    value={cameraConesVisible}
                                />
                                <SettingSwitchRow
                                    label="Prefer private routes"
                                    onValueChange={setPreferPrivateRoutes}
                                    testID="map-prefer-private-routes-toggle"
                                    value={preferPrivateRoutes}
                                />
                            </>
                        ) : null}
                        <SettingSwitchRow
                            label="Traffic overlays"
                            onValueChange={setMapTrafficEnabled}
                            testID="map-traffic-toggle"
                            value={mapTrafficEnabled}
                        />
                        <SettingSwitchRow
                            label="Rain and snow effects"
                            onValueChange={weatherStore.setEnabled}
                            testID="map-weather-toggle"
                            value={weather.preferences.enabled}
                        />
                        <TourTarget id="police-reports" targets={tourTargets}>
                            <SettingSwitchRow
                                label="Police reports (Waze)"
                                onValueChange={setPoliceAlertsVisible}
                                testID="map-police-alerts-toggle"
                                value={policeAlertsVisible}
                            />
                        </TourTarget>
                    </View>

                    <View className="gap-3">
                        <DafSectionLabel>Map layer</DafSectionLabel>
                        {MAP_LAYER_STYLES.map((mapLayer) => {
                            const isSelected =
                                mapLayer.styleURL === mapStyleURL;

                            return (
                                <Pressable
                                    key={mapLayer.key}
                                    accessibilityLabel={`Use ${mapLayer.label} map layer`}
                                    accessibilityRole="button"
                                    accessibilityState={{
                                        selected: isSelected,
                                    }}
                                    className={`${tablet ? 'min-h-[80px] rounded-dafLg p-3' : 'min-h-[104px] rounded-dafMd p-2'} flex-row items-center gap-3 border active:opacity-[0.82] ${
                                        isSelected
                                            ? 'bg-daf-brand/10 dark:bg-daf-brand/15 border-daf-brand dark:border-daf-brand'
                                            : 'dark:border-daf-border-dark dark:bg-daf-surface-dark border-daf-border bg-white'
                                    }`}
                                    onPress={() =>
                                        handleMapLayerSelect(mapLayer.styleURL)
                                    }
                                    testID={`map-layer-option-${mapLayer.key}`}
                                >
                                    <View
                                        className={`${tablet ? 'h-14 w-14' : 'h-[84px] w-32'} dark:border-daf-border-dark overflow-hidden rounded-dafSm border border-daf-border bg-daf-surface-alt dark:bg-daf-surface-inverse`}
                                    >
                                        <MapLayerPreview mapLayer={mapLayer} />
                                    </View>

                                    <View className="min-w-0 flex-1">
                                        <Text className="text-base font-semibold text-daf-text-primary dark:text-white">
                                            {mapLayer.label}
                                        </Text>
                                    </View>

                                    <View
                                        className={`h-6 w-6 items-center justify-center rounded-[12px] border ${
                                            isSelected
                                                ? 'border-daf-brand bg-daf-brand'
                                                : 'border-neutral-300 bg-white dark:border-neutral-700 dark:bg-daf-surface-inverse'
                                        }`}
                                    >
                                        {isSelected ? (
                                            <Icon
                                                color={mobilePalette.ink950}
                                                name="check"
                                                size={13}
                                            />
                                        ) : null}
                                    </View>
                                </Pressable>
                            );
                        })}
                    </View>

                    <TourTarget
                        id="time-of-day"
                        targets={tourTargets}
                        className="dark:border-daf-border-dark dark:bg-daf-surface-dark gap-3 rounded-dafMd border border-daf-border bg-white p-4"
                    >
                        <View className="flex-row items-center justify-between gap-3">
                            <Text className="text-base font-semibold text-daf-text-primary dark:text-white">
                                Map's Time of Day
                            </Text>
                            <DafChip selected tone="brand">
                                Auto-safe
                            </DafChip>
                        </View>
                        <View className="dark:border-daf-border-dark flex-row overflow-hidden rounded-dafMd border border-daf-border bg-white dark:bg-daf-surface-inverse">
                            {MAP_LIGHT_PRESET_OPTIONS.map(
                                (lightPresetOption, index) => {
                                    const isSelected =
                                        lightPresetOption.key ===
                                        mapLightPresetPreference;

                                    return (
                                        <Pressable
                                            key={lightPresetOption.key}
                                            accessibilityLabel={`Use ${lightPresetOption.label} map light preset`}
                                            accessibilityRole="button"
                                            accessibilityState={{
                                                selected: isSelected,
                                            }}
                                            className={`min-h-11 flex-1 items-center justify-center px-1 active:opacity-[0.82] ${
                                                index > 0
                                                    ? 'dark:border-daf-border-dark border-l border-daf-border'
                                                    : ''
                                            } ${
                                                isSelected
                                                    ? 'bg-daf-brand'
                                                    : 'bg-white dark:bg-daf-surface-inverse'
                                            }`}
                                            onPress={() =>
                                                setMapLightPresetPreference(
                                                    lightPresetOption.key,
                                                )
                                            }
                                            testID={`map-light-preset-option-${lightPresetOption.key}`}
                                        >
                                            <Text
                                                adjustsFontSizeToFit
                                                className={`text-[13px] font-semibold ${
                                                    isSelected
                                                        ? 'text-daf-brand-contrast'
                                                        : 'text-daf-text-secondary dark:text-neutral-200'
                                                }`}
                                                minimumFontScale={0.78}
                                                numberOfLines={1}
                                            >
                                                {lightPresetOption.label}
                                            </Text>
                                        </Pressable>
                                    );
                                },
                            )}
                        </View>
                    </TourTarget>

                    <OfflineMapControls
                        currentMapBounds={currentMapBounds}
                        mapStyleURL={mapStyleURL}
                        resetKey={layerSheetResetCount}
                        selectedMapLayer={selectedMapLayer}
                        tourTargets={tourTargets}
                    />

                    <DafButton
                        accessibilityLabel="Reset map settings"
                        className="w-full"
                        onPress={handleResetPress}
                        testID="map-settings-reset-button"
                        variant="secondary"
                    >
                        Reset
                    </DafButton>
                </View>
            </NativeWindBottomSheetScrollView>
            <TourOverlay
                contentRef={tourContentRef}
                enabled={mapSettingsSheetIsPresented}
                insets={insets}
                label={MAP_OPTIONS_TOUR.label}
                prefix="map-options-tour"
                restoreScrollOnFinish
                scrollRef={tourScrollRef}
                steps={MAP_OPTIONS_TOUR.steps}
                targets={tourTargets}
                tour={tour}
            />
        </NativeWindBottomSheetModal>
    );
}
