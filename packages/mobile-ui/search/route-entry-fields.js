import { Pressable, View } from 'react-native';
import { DirectionsField } from './directions-field';

export function RouteEntryFields({ state, ui }) {
    const { Chip, Icon } = ui;
    const {
        directionsActiveField,
        directionsCurrentLocationWaypoint,
        directionsDestinationInputRef,
        directionsDestinationValue,
        directionsDestinationWaypoint,
        directionsStartInputRef,
        directionsStartValue,
        directionsStartWaypoint,
        directionsStopInputRef,
        directionsStopIsVisible,
        directionsStopValue,
        directionsStopWaypoint,
        handleDirectionsAddStopPress,
        handleDirectionsCurrentLocationPress,
        handleDirectionsDestinationClear,
        handleDirectionsDestinationChange,
        handleDirectionsFieldFocus,
        handleDirectionsStartClear,
        handleDirectionsStartChange,
        handleDirectionsStopClear,
        handleDirectionsStopChange,
        handleDirectionsStopRemove,
        handleDirectionsSwapPress,
        searchPlaceholderColor,
        searchPrimaryIconColor,
        searchSource,
    } = state;
    return (
        <>
            <View className="flex-row items-start gap-2.5">
                <View className="relative w-3 self-stretch">
                    <View className="absolute bottom-[22px] left-[5px] top-[22px] w-0.5 rounded-uiPill bg-ui-border-strong dark:bg-ui-border-dark" />
                    <View className="flex-1 items-center justify-center">
                        <View className="h-[11px] w-[11px] rounded-uiPill border-2 border-ui-card bg-ui-accent dark:border-ui-surface-dark" />
                    </View>
                    {directionsStopIsVisible ? (
                        <View className="flex-1 items-center justify-center">
                            <View className="h-[11px] w-[11px] rounded-uiPill bg-ui-warning" />
                        </View>
                    ) : null}
                    <View className="flex-1 items-center justify-center">
                        <View className="h-[11px] w-[11px] rounded-[2px] bg-ui-highlight" />
                    </View>
                </View>

                <View
                    className={`min-w-0 flex-1 gap-2 ${
                        directionsStopIsVisible ? 'min-h-[148px]' : 'min-h-24'
                    }`}
                >
                    <DirectionsField
                        ui={ui}
                        active={directionsActiveField === 'start'}
                        accessibilityValueLabel={
                            directionsStartWaypoint?.label ||
                            directionsStartValue
                        }
                        clearAccessibilityLabel="Clear start location"
                        clearTestID={`map-directions-start-clear-button-${searchSource}`}
                        inputRef={directionsStartInputRef}
                        label="Start"
                        onChangeText={handleDirectionsStartChange}
                        onClear={handleDirectionsStartClear}
                        onFocus={() => handleDirectionsFieldFocus('start')}
                        placeholder="Choose start"
                        searchPlaceholderColor={searchPlaceholderColor}
                        testID={`map-directions-start-input-${searchSource}`}
                        value={directionsStartValue}
                    />
                    {directionsStopIsVisible ? (
                        <DirectionsField
                            ui={ui}
                            active={directionsActiveField === 'stop'}
                            accessibilityValueLabel={
                                directionsStopWaypoint?.label ||
                                directionsStopValue
                            }
                            clearAccessibilityLabel="Clear stop"
                            clearTestID={`map-directions-stop-clear-button-${searchSource}`}
                            inputRef={directionsStopInputRef}
                            label="Stop"
                            onChangeText={handleDirectionsStopChange}
                            onClear={handleDirectionsStopClear}
                            onRemove={handleDirectionsStopRemove}
                            onFocus={() => handleDirectionsFieldFocus('stop')}
                            placeholder="Add stop"
                            removeAccessibilityLabel="Remove stop"
                            removeTestID={`map-directions-stop-remove-button-${searchSource}`}
                            searchPlaceholderColor={searchPlaceholderColor}
                            testID={`map-directions-stop-input-${searchSource}`}
                            value={directionsStopValue}
                        />
                    ) : null}
                    <DirectionsField
                        ui={ui}
                        active={directionsActiveField === 'destination'}
                        accessibilityValueLabel={
                            directionsDestinationWaypoint?.label ||
                            directionsDestinationValue
                        }
                        clearAccessibilityLabel="Clear destination location"
                        clearTestID={`map-directions-destination-clear-button-${searchSource}`}
                        inputRef={directionsDestinationInputRef}
                        label="Destination"
                        onChangeText={handleDirectionsDestinationChange}
                        onClear={handleDirectionsDestinationClear}
                        onFocus={() =>
                            handleDirectionsFieldFocus('destination')
                        }
                        placeholder="Choose destination"
                        searchPlaceholderColor={searchPlaceholderColor}
                        testID={`map-directions-destination-input-${searchSource}`}
                        value={directionsDestinationValue}
                    />
                </View>

                <View className="justify-center">
                    <Pressable
                        accessibilityLabel="Reverse start and destination"
                        accessibilityRole="button"
                        className="h-10 w-10 items-center justify-center rounded-uiPill active:bg-ui-surface-alt dark:active:bg-ui-surface-inverse"
                        onPress={handleDirectionsSwapPress}
                        testID={`map-directions-swap-button-${searchSource}`}
                    >
                        <Icon
                            color={searchPrimaryIconColor}
                            name="arrow-left-right"
                            size={20}
                        />
                    </Pressable>
                </View>
            </View>

            <View className="mt-3 flex-row gap-2">
                <Chip
                    onPress={handleDirectionsCurrentLocationPress}
                    selected={Boolean(directionsCurrentLocationWaypoint)}
                    tone="light"
                >
                    Current location
                </Chip>
                <Chip
                    onPress={handleDirectionsAddStopPress}
                    selected={directionsStopIsVisible}
                    tone="light"
                >
                    Add stop
                </Chip>
            </View>
        </>
    );
}
