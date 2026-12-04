import { Pressable, Text, View } from 'react-native';

export function DirectionsCurrentLocationOption({ ui, onPress, searchSource }) {
    const { Icon, colors } = ui;
    return (
        <Pressable
            accessibilityLabel="Use Current Location"
            accessibilityRole="button"
            className="flex-row items-center gap-[13px] rounded-uiMd px-4 py-2.5 active:bg-ui-surface-alt dark:active:bg-ui-surface-inverse"
            onPress={onPress}
            testID={`map-directions-current-location-${searchSource}`}
        >
            <View className="bg-ui-accent/12 h-[38px] w-[38px] items-center justify-center rounded-uiSm dark:bg-ui-accent/20">
                <Icon color={colors.accentIcon} name="locate-fixed" size={19} />
            </View>

            <View className="min-w-0 flex-1">
                <Text
                    className="text-sm font-semibold text-ui-text-primary dark:text-ui-onDark"
                    numberOfLines={1}
                >
                    Current Location
                </Text>
                <Text
                    className="mt-0.5 text-xs font-medium text-ui-text-tertiary dark:text-ui-subtle"
                    numberOfLines={1}
                >
                    Use your device location
                </Text>
            </View>
        </Pressable>
    );
}
