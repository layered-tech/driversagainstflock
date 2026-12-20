import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    useWindowDimensions,
    View,
} from 'react-native';
import {
    getPrimaryLocationLabel,
    PRIMARY_LOCATION_HOME,
} from '../../places/primary-locations.js';
import { useBottomSheetPresentedState } from './use-bottom-sheet-presented-state';

export function SelectedPlaceSheet({ ui, state, duo }) {
    const {
        Icon,
        Button,
        IconButton,
        NavigationAction,
        Sheet,
        SheetScrollView,
        colors,
        Text,
    } = ui;
    const [modalGeneration, setModalGeneration] = useState(0);
    const { height: windowHeight, width } = useWindowDimensions();
    const paneHeaderControls =
        width >= 768 &&
        (Platform?.isPad || (Platform?.OS === 'android' && duo));
    const {
        bottomSheetBackgroundStyle,
        bottomSheetHandleIndicatorStyle,
        bottomSheetAnimatedPosition,
        handleClearSelectedSearchResult,
        handleGetDirectionsToSelectedPlace,
        handleSetSelectedPlaceAsPrimaryLocation,
        handleSelectedPlaceBackToSearchResults,
        handleToggleSelectedPlaceFavorite,
        insets,
        mapPreferencesAreLoaded,
        placeSheetRef,
        placeSheetTrackingHandlers,
        primaryLocationSaveError,
        primaryLocationSaveIsLoading,
        primaryLocationTypeBeingSet,
        searchPrimaryIconColor,
        selectedPlaceAddress,
        selectedPlaceCanReturnToSearchResults,
        selectedPlaceDetails,
        selectedPlaceHeaderSubtitle,
        selectedPlaceIsFavorite,
        selectedPlaceIsLoading,
        selectedPlaceName,
        selectedPlacePrimaryLocationType,
        selectedSearchResult,
    } = state;
    const {
        bottomSheetIsPresented,
        handleBottomSheetChange,
        handleBottomSheetDismiss,
    } = useBottomSheetPresentedState({
        onChange: placeSheetTrackingHandlers.onChange,
        onDismiss: placeSheetTrackingHandlers.onDismiss,
    });
    const handleModalDismiss = useCallback(
        (...args) => {
            // Returning from directions can reopen the same place, so its ID
            // alone cannot reset a modal whose native sheet is tearing down.
            setModalGeneration((generation) => generation + 1);
            handleBottomSheetDismiss(...args);
        },
        [handleBottomSheetDismiss],
    );
    const selectedPlaceSheetKey = `${selectedSearchResult?.placeId || selectedSearchResult?.id || 'empty'}-${modalGeneration}`;
    const selectedPlacePrimaryLocationLabel = getPrimaryLocationLabel(
        selectedPlacePrimaryLocationType,
    );

    if (!mapPreferencesAreLoaded) {
        return null;
    }

    const contentGap = 16;
    const bottomContentPadding = Math.max(insets.bottom + 12, 20);

    return (
        <Sheet
            nativeCloseAction={false}
            key={selectedPlaceSheetKey}
            ref={placeSheetRef}
            accessible={false}
            index={0}
            // Intentionally no `snapPoints`: dynamic sizing gives a single content-fit
            // detent (capped at 50%), so the sheet cannot be dragged open any further.
            // `enablePanDownToClose` still lets the user drag it down to dismiss.
            enableDynamicSizing
            maxDynamicContentSize={windowHeight * 0.5}
            enableOverDrag={false}
            enablePanDownToClose
            backgroundStyle={bottomSheetBackgroundStyle}
            handleIndicatorStyle={bottomSheetHandleIndicatorStyle}
            animatedPosition={bottomSheetAnimatedPosition}
            onAnimate={placeSheetTrackingHandlers.onAnimate}
            onChange={handleBottomSheetChange}
            onDismiss={handleModalDismiss}
        >
            {selectedSearchResult ? (
                <SheetScrollView
                    className="bg-ui-card dark:bg-ui-surface-dark"
                    testID={
                        bottomSheetIsPresented
                            ? 'selected-place-sheet-presented'
                            : undefined
                    }
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{
                        gap: contentGap,
                        paddingBottom: bottomContentPadding,
                        paddingHorizontal: 24,
                        paddingTop: 4,
                    }}
                >
                    {selectedPlaceCanReturnToSearchResults ? (
                        <NavigationAction railOnly kind="back" priority={10}>
                            <Pressable
                                accessibilityHint="Returns to the expanded search results list."
                                accessibilityLabel="Back to search results"
                                accessibilityRole="button"
                                className="flex-row items-center gap-2 self-start rounded-uiMd border border-ui-border px-3 py-2 active:bg-ui-surface-alt dark:border-ui-border-dark dark:active:bg-ui-surface-inverse"
                                hitSlop={6}
                                onPress={handleSelectedPlaceBackToSearchResults}
                                testID="selected-place-back-to-results-button"
                            >
                                <Icon
                                    color={searchPrimaryIconColor}
                                    name="chevron-left"
                                    size={13}
                                />
                                <Text className="text-sm font-semibold text-ui-text-secondary dark:text-neutral-200">
                                    Back to results
                                </Text>
                            </Pressable>
                        </NavigationAction>
                    ) : null}

                    <View className="flex-row items-start gap-3">
                        <View className="min-w-0 flex-1 gap-1">
                            <Text
                                className="font-uiDisplay text-[21px] font-bold leading-7 text-ui-text-primary dark:text-ui-onDark"
                                numberOfLines={2}
                                testID="selected-place-title"
                            >
                                {selectedPlaceName}
                            </Text>
                            {selectedPlaceHeaderSubtitle ? (
                                <Text
                                    className="text-[13px] font-normal leading-5 text-ui-text-secondary dark:text-ui-muted"
                                    numberOfLines={1}
                                    testID="selected-place-subtitle"
                                >
                                    {selectedPlaceHeaderSubtitle}
                                </Text>
                            ) : null}
                        </View>
                        {paneHeaderControls ? (
                            <Pressable
                                accessibilityLabel="Close place details"
                                accessibilityRole="button"
                                className="h-10 w-10 items-center justify-center rounded-uiPill bg-ui-surface-alt active:opacity-70 dark:bg-ui-surface-inverse"
                                onPress={handleClearSelectedSearchResult}
                                testID={
                                    Platform.isPad
                                        ? 'tablet-place-details-close-button'
                                        : 'place-details-close-button'
                                }
                            >
                                <Icon
                                    name="x"
                                    size={20}
                                    color={searchPrimaryIconColor}
                                />
                            </Pressable>
                        ) : null}
                    </View>

                    <View className="gap-3">
                        {selectedPlaceAddress ? (
                            <View className="flex-row items-start gap-3">
                                <Icon
                                    color={colors.secondaryIcon}
                                    name="map-pin"
                                    size={18}
                                />
                                <Text
                                    className="min-w-0 flex-1 text-[13px] font-normal leading-5 text-ui-text-secondary dark:text-ui-muted"
                                    selectable
                                    testID="selected-place-address"
                                >
                                    {selectedPlaceAddress}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    {selectedPlacePrimaryLocationType ? (
                        <Pressable
                            accessibilityHint={`Saves this destination on this device as ${selectedPlacePrimaryLocationLabel}.`}
                            accessibilityLabel={`Set as ${selectedPlacePrimaryLocationLabel}`}
                            accessibilityRole="button"
                            accessibilityState={{
                                busy: primaryLocationSaveIsLoading,
                                disabled: primaryLocationSaveIsLoading,
                            }}
                            className={`flex-row items-center gap-3 rounded-uiMd border border-ui-border bg-ui-card p-3 active:bg-ui-surface-alt dark:border-ui-border-dark dark:bg-ui-surface-dark dark:active:bg-ui-surface-inverse ${
                                primaryLocationSaveIsLoading ? 'opacity-60' : ''
                            }`}
                            disabled={primaryLocationSaveIsLoading}
                            onPress={handleSetSelectedPlaceAsPrimaryLocation}
                            testID={`selected-place-set-${selectedPlacePrimaryLocationType}-button`}
                        >
                            <View className="bg-ui-accent/12 h-[34px] w-[34px] items-center justify-center rounded-uiSm dark:bg-ui-accent/20">
                                <Icon
                                    color={colors.accentIcon}
                                    name={
                                        selectedPlacePrimaryLocationType ===
                                        PRIMARY_LOCATION_HOME
                                            ? 'home'
                                            : 'briefcase'
                                    }
                                    size={18}
                                />
                            </View>
                            <View className="min-w-0 flex-1">
                                <Text className="text-[14.5px] font-semibold text-ui-text-primary dark:text-ui-onDark">
                                    Set as {selectedPlacePrimaryLocationLabel}
                                </Text>
                                <Text className="mt-0.5 text-[12.5px] font-normal text-ui-text-tertiary dark:text-ui-subtle">
                                    {primaryLocationTypeBeingSet ===
                                    selectedPlacePrimaryLocationType
                                        ? 'Save for one-tap directions'
                                        : selectedPlacePrimaryLocationType ===
                                            PRIMARY_LOCATION_HOME
                                          ? 'Suggested for residential addresses'
                                          : 'Suggested for businesses'}
                                </Text>
                            </View>
                            {primaryLocationSaveIsLoading ? (
                                <ActivityIndicator
                                    color={searchPrimaryIconColor}
                                    size="small"
                                />
                            ) : (
                                <Icon
                                    color={colors.secondaryIcon}
                                    name="chevron-right"
                                    size={18}
                                />
                            )}
                        </Pressable>
                    ) : null}

                    {primaryLocationSaveError ? (
                        <Text
                            accessibilityLiveRegion="polite"
                            className="rounded-uiMd bg-red-50 px-3 py-3 text-sm font-medium leading-5 text-red-700 dark:bg-red-950/30 dark:text-red-200"
                            selectable
                            testID="selected-place-primary-location-error"
                        >
                            {primaryLocationSaveError}
                        </Text>
                    ) : null}

                    <View className="flex-row gap-2">
                        <Button
                            accessibilityLabel="Get directions to this place"
                            className="min-w-0 flex-1"
                            disabled={
                                selectedPlaceIsLoading ||
                                !selectedPlaceDetails?.location
                            }
                            icon="navigation"
                            onPress={handleGetDirectionsToSelectedPlace}
                            testID="selected-place-get-directions-button"
                        >
                            Directions
                        </Button>
                        <IconButton
                            accessibilityHint={
                                selectedPlaceIsFavorite
                                    ? 'Removes this place from favorites.'
                                    : 'Adds this place to favorites.'
                            }
                            accessibilityLabel={
                                selectedPlaceIsFavorite
                                    ? 'Remove place from favorites'
                                    : 'Add place to favorites'
                            }
                            color={
                                selectedPlaceIsFavorite
                                    ? colors.danger
                                    : searchPrimaryIconColor
                            }
                            icon="heart"
                            onPress={handleToggleSelectedPlaceFavorite}
                            selected={selectedPlaceIsFavorite}
                            tone="alert"
                        />
                    </View>
                </SheetScrollView>
            ) : null}
        </Sheet>
    );
}
