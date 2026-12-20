import mobilePalette from '@shared/mobile-ui/palette';
import {
    DuoText as Text,
    DuoTextInput as TextInput,
} from '../design-system/duo-typography';
import { NativeNavigationAction } from '../root/native-navigation';
import { useDuoDevice } from '../root/duo-device-context';
import { getDuoPaneLayout } from './duo-bottom-sheet-layout';
import { getTabletPaneLayout } from './responsive-map-layout';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    useWindowDimensions,
    View,
} from 'react-native';
import { useSafeAreaInsets } from '../../lib/safe-area-insets';
import { Icon } from '../design-system/icon';
import {
    DIRECTIONS_FIELD_START,
    DIRECTIONS_FIELD_STOP,
    DIRECTIONS_MODE_DIRECTIONS,
} from './directions';
import { DirectionsCurrentLocationOption } from './directions-current-location-option';
import { GoogleResultsFooter } from './google-results-footer';
import { useMapSearchContext } from './map-screen-context';
import { PlaceSearchResultRow } from './place-search-result-row';
import { PrimaryLocationCards } from './primary-location-cards';
import { getPrimaryLocationLabel } from './primary-locations';
import { SavedLocationSection } from './saved-location-section';
import { SubmittedSearchResultRow } from './submitted-search-result-row';

function SearchSection({ children, title, visible = true }) {
    if (!visible) {
        return null;
    }

    return (
        <View>
            <Text className="px-4 pb-1.5 pt-3.5 text-[11px] font-normal uppercase tracking-[0.06em] text-daf-text-tertiary dark:text-neutral-400">
                {title}
            </Text>
            <View>{children}</View>
        </View>
    );
}

function EmptyMessage({ children }) {
    return (
        <View className="px-4 py-3">
            <Text className="text-sm font-medium text-daf-text-tertiary dark:text-neutral-400">
                {children}
            </Text>
        </View>
    );
}

export function MapFullScreenSearch() {
    const insets = useSafeAreaInsets();
    const duo = useDuoDevice();
    const { width, height } = useWindowDimensions();
    const tabletPane = Platform?.isPad && getTabletPaneLayout(width, insets);
    const pane = tabletPane || (duo && getDuoPaneLayout(width, insets));
    const {
        directionsActiveField,
        directionsCurrentLocationWaypoint,
        directionsDestinationValue,
        directionsSearchError,
        directionsSearchIsFocused,
        directionsSearchIsLoading,
        directionsSearchPageIsVisible,
        directionsSearchResults,
        directionsStartValue,
        directionsStopValue,
        directionsTrimmedSearchValue,
        favoriteLocations,
        handleDirectionsCurrentLocationPress,
        handleDirectionsDestinationChange,
        handleDirectionsSavedLocationPress,
        handleDirectionsSearchDismiss,
        handleDirectionsSearchResultPress,
        handleDirectionsStartChange,
        handleDirectionsStopChange,
        handlePrimaryLocationPress,
        handlePrimaryLocationUnset,
        handlePrimaryLocationSetupDismiss,
        handleSavedLocationPress,
        handleSearchChange,
        handleSearchDismiss,
        handleSearchResultPress,
        handleSearchSubmit,
        handleSubmittedSearchResultPress,
        localitySearchError,
        localitySearchIsLoading,
        mapPreferencesAreLoaded,
        primaryLocations,
        primaryLocationSaveError,
        primaryLocationTypeBeingSet,
        recentLocations,
        savedLocationsAreLoaded,
        searchFavoriteLocations,
        searchRecentLocations,
        searchError,
        searchIconColor,
        searchIsFocused,
        searchIsLoading,
        searchMode,
        searchPageIsVisible,
        searchPlaceholderColor,
        searchPrimaryIconColor,
        searchResults,
        searchSource,
        searchValue,
        submittedSearchError,
        submittedSearchIsLoading,
        submittedSearchQuery,
        submittedSearchResults,
        trimmedSearchValue,
        voiceSearchError,
        voiceSearchIsListening,
    } = useMapSearchContext();
    const searchModeIsDirections = searchMode === DIRECTIONS_MODE_DIRECTIONS;
    const primaryLocationSetupIsActive = Boolean(
        !searchModeIsDirections && primaryLocationTypeBeingSet,
    );
    const visible = searchModeIsDirections
        ? directionsSearchPageIsVisible
        : searchPageIsVisible;
    const handlePrimaryLocationLongPress = (type) => {
        const label = getPrimaryLocationLabel(type);

        Alert.alert(
            `Unset ${label}?`,
            `This removes your saved ${label.toLowerCase()} location. You can set a new ${label.toLowerCase()} location whenever you are ready.`,
            [
                { style: 'cancel', text: 'Cancel' },
                {
                    onPress: () => handlePrimaryLocationUnset(type),
                    style: 'destructive',
                    text: `Unset ${label}`,
                },
            ],
        );
    };

    if (!mapPreferencesAreLoaded || !visible) {
        return null;
    }

    const savedSections = [
        {
            icon: 'heart',
            items: searchModeIsDirections
                ? favoriteLocations
                : searchFavoriteLocations,
            key: 'favorites',
            label: 'Favorites',
            onPress: searchModeIsDirections
                ? handleDirectionsSavedLocationPress
                : handleSavedLocationPress,
        },
        {
            icon: 'clock',
            items: searchModeIsDirections
                ? recentLocations
                : searchRecentLocations,
            key: 'recent',
            label: 'Recent',
            onPress: searchModeIsDirections
                ? handleDirectionsSavedLocationPress
                : handleSavedLocationPress,
        },
    ].filter((section) => section.items.length > 0);
    const directionsValue =
        directionsActiveField === DIRECTIONS_FIELD_START
            ? directionsStartValue
            : directionsActiveField === DIRECTIONS_FIELD_STOP
              ? directionsStopValue
              : directionsDestinationValue;
    const directionsPlaceholder =
        directionsActiveField === DIRECTIONS_FIELD_START
            ? 'Choose start'
            : directionsActiveField === DIRECTIONS_FIELD_STOP
              ? 'Add stop'
              : 'Choose destination';
    const handleDirectionsChange =
        directionsActiveField === DIRECTIONS_FIELD_START
            ? handleDirectionsStartChange
            : directionsActiveField === DIRECTIONS_FIELD_STOP
              ? handleDirectionsStopChange
              : handleDirectionsDestinationChange;
    const searchQuery = searchModeIsDirections
        ? directionsTrimmedSearchValue
        : trimmedSearchValue;
    const inputValue = searchModeIsDirections ? directionsValue : searchValue;
    const inputPlaceholder = searchModeIsDirections
        ? directionsPlaceholder
        : primaryLocationSetupIsActive
          ? 'Search or enter address'
          : 'Where to?';
    const inputAccessibilityLabel = searchModeIsDirections
        ? `Search ${directionsPlaceholder.toLowerCase()}`
        : primaryLocationSetupIsActive
          ? `Search for ${getPrimaryLocationLabel(primaryLocationTypeBeingSet)}`
          : 'Search locations';
    const cancelHandler = searchModeIsDirections
        ? handleDirectionsSearchDismiss
        : handleSearchDismiss;
    const changeHandler = searchModeIsDirections
        ? handleDirectionsChange
        : handleSearchChange;
    const submitHandler = searchModeIsDirections
        ? undefined
        : handleSearchSubmit;
    const submittedResultsAreVisible =
        !searchModeIsDirections &&
        (submittedSearchIsLoading ||
            Boolean(submittedSearchQuery) ||
            submittedSearchResults.length > 0 ||
            Boolean(submittedSearchError));
    const submittedResultCount = submittedSearchResults.length;
    const submittedResultCountLabel = submittedSearchQuery
        ? `${submittedResultCount} ${
              submittedResultCount === 1 ? 'place' : 'places'
          } for "${submittedSearchQuery}"`
        : `${submittedResultCount} ${
              submittedResultCount === 1 ? 'place' : 'places'
          }`;
    const autocompleteResultsAreVisible = searchModeIsDirections
        ? directionsSearchIsFocused
        : searchIsFocused;
    const currentLocationIsVisible =
        searchModeIsDirections &&
        directionsCurrentLocationWaypoint &&
        (!directionsTrimmedSearchValue ||
            'current location'.includes(
                directionsTrimmedSearchValue.toLowerCase(),
            ));
    const autocompleteError = searchModeIsDirections
        ? directionsSearchError
        : searchError;
    const autocompleteIsLoading = searchModeIsDirections
        ? directionsSearchIsLoading
        : searchIsLoading;
    const autocompleteResults = searchModeIsDirections
        ? directionsSearchResults
        : searchResults;
    const primaryLocationCardsAreVisible =
        !searchModeIsDirections &&
        !primaryLocationSetupIsActive &&
        savedLocationsAreLoaded &&
        !searchQuery &&
        !submittedResultsAreVisible;

    return (
        <KeyboardAvoidingView
            behavior="padding"
            className={`${pane ? 'shadow-areaControl dark:border-daf-border-glass-dark absolute border border-daf-border-glass' : 'absolute inset-0'} dark:bg-mobile-ink950 z-[90] bg-daf-surface-page`}
            testID={`map-full-screen-search-${searchSource}`}
            style={
                pane
                    ? {
                          left: pane.left,
                          right: pane.right,
                          top: insets.top + (tabletPane ? 32 : 14),
                          maxHeight:
                              height -
                              insets.top -
                              (tabletPane ? 32 : 14) -
                              Math.max(insets.bottom, 14),
                          borderRadius: 24,
                          overflow: 'hidden',
                      }
                    : undefined
            }
        >
            <View
                className="dark:border-daf-border-dark dark:bg-daf-surface-dark gap-4 border-b border-daf-border bg-white px-4"
                style={{
                    paddingBottom: 14,
                    paddingLeft: pane ? 16 : insets.left + 16,
                    paddingRight: pane ? 16 : insets.right + 16,
                    paddingTop: pane ? 12 : insets.top + 12,
                }}
            >
                {primaryLocationSetupIsActive ? (
                    <View className="flex-row items-center gap-2">
                        <NativeNavigationAction
                            railOnly
                            kind="back"
                            priority={300}
                        >
                            <Pressable
                                accessibilityLabel="Back to saved locations"
                                accessibilityRole="button"
                                className="h-11 w-11 items-center justify-center rounded-dafPill active:bg-daf-surface-alt dark:active:bg-daf-surface-inverse"
                                onPress={handlePrimaryLocationSetupDismiss}
                                testID={`map-primary-location-setup-back-${searchSource}`}
                            >
                                <Icon
                                    color={searchPrimaryIconColor}
                                    name="chevron-left"
                                    size={22}
                                />
                            </Pressable>
                        </NativeNavigationAction>
                        <Text
                            className="font-dafDisplay min-w-0 flex-1 text-[17px] font-semibold text-daf-text-primary dark:text-white"
                            numberOfLines={1}
                        >
                            Set{' '}
                            {getPrimaryLocationLabel(
                                primaryLocationTypeBeingSet,
                            )}
                        </Text>
                        <NativeNavigationAction
                            railOnly
                            kind="close"
                            priority={300}
                        >
                            <Pressable
                                accessibilityLabel="Cancel setting saved location"
                                accessibilityRole="button"
                                className="min-h-11 justify-center px-1"
                                onPress={handleSearchDismiss}
                            >
                                <Text className="text-[15px] font-semibold text-daf-text-brand dark:text-daf-brand">
                                    Cancel
                                </Text>
                            </Pressable>
                        </NativeNavigationAction>
                    </View>
                ) : null}

                <View className="flex-row items-center gap-2">
                    <View className="shadow-areaControl dark:border-daf-border-dark dark:bg-daf-surface-dark min-w-0 flex-1 flex-row items-center gap-2 rounded-dafPill border border-daf-border bg-white px-3">
                        <Icon color={searchIconColor} name="search" size={18} />
                        <TextInput
                            accessibilityLabel={inputAccessibilityLabel}
                            autoFocus
                            className="h-11 min-w-0 flex-1 p-0 text-[16px] font-medium leading-6 text-daf-text-primary dark:text-white"
                            multiline={false}
                            numberOfLines={1}
                            onChangeText={changeHandler}
                            onSubmitEditing={submitHandler}
                            placeholder={inputPlaceholder}
                            placeholderTextColor={searchPlaceholderColor}
                            returnKeyType={
                                searchModeIsDirections ? 'done' : 'search'
                            }
                            style={{
                                includeFontPadding: false,
                                paddingBottom: 0,
                                paddingLeft: 0,
                                paddingRight: 0,
                                paddingTop: 0,
                            }}
                            testID={`map-full-screen-search-input-${searchSource}`}
                            value={inputValue}
                        />
                        {inputValue ? (
                            <Pressable
                                accessibilityLabel="Clear search"
                                accessibilityRole="button"
                                className="h-8 w-8 items-center justify-center rounded-dafPill active:bg-daf-surface-alt dark:active:bg-daf-surface-inverse"
                                onPress={() => changeHandler('')}
                            >
                                <Icon
                                    color={searchPlaceholderColor}
                                    name="x"
                                    size={16}
                                />
                            </Pressable>
                        ) : null}
                    </View>
                    {!primaryLocationSetupIsActive ? (
                        <NativeNavigationAction
                            railOnly
                            kind="close"
                            priority={300}
                        >
                            <Pressable
                                accessibilityLabel="Cancel search"
                                accessibilityRole="button"
                                className="min-h-11 justify-center px-1"
                                onPress={cancelHandler}
                                testID={`map-full-screen-search-cancel-${searchSource}`}
                            >
                                <Text className="text-[15px] font-semibold text-daf-text-brand dark:text-daf-brand">
                                    Cancel
                                </Text>
                            </Pressable>
                        </NativeNavigationAction>
                    ) : null}
                </View>
            </View>

            <ScrollView
                className={`${pane ? 'shrink grow-0' : 'flex-1'} dark:bg-mobile-ink950 bg-daf-surface-page`}
                contentContainerStyle={{
                    paddingBottom: pane ? 24 : Math.max(insets.bottom + 24, 38),
                    paddingLeft: pane ? 0 : insets.left,
                    paddingRight: pane ? 0 : insets.right,
                }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                {voiceSearchIsListening ? (
                    <View className="flex-row items-center gap-3 rounded-dafMd bg-red-50 px-3 py-3 dark:bg-red-950/30">
                        <ActivityIndicator
                            color={mobilePalette.alert500}
                            size="small"
                        />
                        <Text className="text-sm font-semibold text-red-700 dark:text-red-200">
                            Listening for a place
                        </Text>
                    </View>
                ) : null}

                {voiceSearchError ||
                localitySearchError ||
                primaryLocationSaveError ? (
                    <Text
                        accessibilityLiveRegion="polite"
                        className="rounded-dafMd bg-red-50 px-3 py-3 text-sm font-medium leading-5 text-red-700 dark:bg-red-950/30 dark:text-red-200"
                        selectable
                    >
                        {voiceSearchError ||
                            localitySearchError ||
                            primaryLocationSaveError}
                    </Text>
                ) : null}

                {localitySearchIsLoading ? (
                    <View className="dark:bg-daf-surface-dark flex-row items-center gap-3 rounded-dafMd bg-daf-surface-alt px-3 py-3">
                        <ActivityIndicator
                            color={searchPrimaryIconColor}
                            size="small"
                        />
                        <Text className="text-sm font-semibold text-daf-text-secondary dark:text-neutral-300">
                            Looking up ZIP boundary
                        </Text>
                    </View>
                ) : null}

                {primaryLocationCardsAreVisible ? (
                    <PrimaryLocationCards
                        onLocationLongPress={handlePrimaryLocationLongPress}
                        onLocationPress={handlePrimaryLocationPress}
                        primaryLocations={primaryLocations}
                        searchSource={searchSource}
                    />
                ) : null}

                {currentLocationIsVisible ? (
                    <SearchSection title="Top result">
                        <DirectionsCurrentLocationOption
                            onPress={handleDirectionsCurrentLocationPress}
                            searchIconColor={searchIconColor}
                            searchSource={searchSource}
                        />
                    </SearchSection>
                ) : null}

                {submittedResultsAreVisible ? (
                    <SearchSection title="Top result">
                        {submittedSearchQuery ? (
                            <Text
                                className="px-4 pb-1 text-xs font-semibold text-daf-text-tertiary dark:text-neutral-400"
                                numberOfLines={1}
                                testID="submitted-search-result-count"
                            >
                                {submittedResultCountLabel}
                            </Text>
                        ) : null}
                        {submittedSearchError ? (
                            <Text className="rounded-dafMd bg-red-50 px-3 py-3 text-sm font-medium leading-5 text-red-700 dark:bg-red-950/30 dark:text-red-200">
                                {submittedSearchError}
                            </Text>
                        ) : null}
                        {submittedSearchIsLoading ? (
                            <View className="flex-row items-center gap-3 px-4 py-3">
                                <ActivityIndicator
                                    color={searchPrimaryIconColor}
                                    size="small"
                                />
                                <Text className="text-sm font-semibold text-daf-text-secondary dark:text-neutral-300">
                                    Searching places
                                </Text>
                            </View>
                        ) : null}
                        {!submittedSearchIsLoading &&
                        !submittedSearchError &&
                        submittedSearchResults.length === 0 &&
                        submittedSearchQuery ? (
                            <EmptyMessage>No places found nearby</EmptyMessage>
                        ) : null}
                        {submittedSearchResults.map((result, index) => (
                            <SubmittedSearchResultRow
                                key={`${result.id}-${index}`}
                                highlightQuery={submittedSearchQuery}
                                index={index}
                                onPress={handleSubmittedSearchResultPress}
                                result={result}
                                searchIconColor={searchIconColor}
                            />
                        ))}
                    </SearchSection>
                ) : null}

                {autocompleteResultsAreVisible && searchQuery ? (
                    <SearchSection
                        title={
                            submittedResultsAreVisible
                                ? 'Suggestions'
                                : 'Top result'
                        }
                    >
                        {autocompleteError ? (
                            <Text className="rounded-dafMd bg-red-50 px-3 py-3 text-sm font-medium leading-5 text-red-700 dark:bg-red-950/30 dark:text-red-200">
                                {autocompleteError}
                            </Text>
                        ) : null}
                        {autocompleteIsLoading ? (
                            <GoogleResultsFooter
                                isLoading
                                searchIconColor={searchIconColor}
                                visible
                            />
                        ) : null}
                        {autocompleteResults.map((result, index) => (
                            <PlaceSearchResultRow
                                key={`${result.id}-${index}`}
                                highlightQuery={searchQuery}
                                index={index}
                                onPress={
                                    searchModeIsDirections
                                        ? handleDirectionsSearchResultPress
                                        : handleSearchResultPress
                                }
                                result={result}
                                searchIconColor={searchIconColor}
                                searchSource={searchSource}
                                testIDPrefix={
                                    searchModeIsDirections
                                        ? 'map-directions-search-result'
                                        : 'map-search-result'
                                }
                            />
                        ))}
                    </SearchSection>
                ) : null}

                {savedSections.map((section) => (
                    <SavedLocationSection
                        key={section.key}
                        icon={section.icon}
                        items={section.items}
                        label={section.label}
                        onLocationPress={section.onPress}
                        searchIconColor={searchIconColor}
                        searchSource={searchSource}
                        sectionKey={
                            searchModeIsDirections
                                ? `directions-${section.key}`
                                : section.key
                        }
                    />
                ))}

                {savedSections.length === 0 &&
                !searchQuery &&
                !submittedResultsAreVisible ? (
                    <EmptyMessage>
                        No recent or favorite locations yet
                    </EmptyMessage>
                ) : null}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}
