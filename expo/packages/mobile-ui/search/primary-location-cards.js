import { Pressable, View } from 'react-native';
import {
    getPrimaryLocationLabel,
    PRIMARY_LOCATION_HOME,
    PRIMARY_LOCATION_WORK,
} from '../../places/primary-locations.js';

const PRIMARY_LOCATION_CARDS = [
    {
        icon: 'home',
        type: PRIMARY_LOCATION_HOME,
    },
    {
        icon: 'briefcase',
        type: PRIMARY_LOCATION_WORK,
    },
];

export function PrimaryLocationCards({
    ui,
    onLocationLongPress,
    onLocationPress,
    primaryLocations,
    searchSource,
}) {
    const { Icon, colors, Text } = ui;
    return (
        <View className="flex-row gap-2.5 px-4 pb-2 pt-3.5">
            {PRIMARY_LOCATION_CARDS.map(({ icon, type }) => {
                const label = getPrimaryLocationLabel(type);
                const location = primaryLocations[type];
                const subtitle = location
                    ? location.name || location.address || 'Saved destination'
                    : 'One tap from anywhere';

                return (
                    <Pressable
                        key={type}
                        accessibilityHint={
                            location
                                ? `Loads directions to this saved destination. Long press to unset ${label}.`
                                : `Search for a place to save as ${label}.`
                        }
                        accessibilityLabel={
                            location ? `${label}, ${subtitle}` : `Set ${label}`
                        }
                        accessibilityRole="button"
                        className={`min-w-0 flex-1 gap-2.5 rounded-uiMd border p-3 active:bg-ui-surface-alt dark:active:bg-ui-surface-inverse ${
                            location
                                ? 'border-ui-border bg-ui-card dark:border-ui-border-dark dark:bg-ui-surface-dark'
                                : 'border-dashed border-ui-border-strong bg-transparent dark:border-ui-border-dark'
                        }`}
                        onLongPress={
                            location
                                ? () => onLocationLongPress(type)
                                : undefined
                        }
                        onPress={() => onLocationPress(type)}
                        testID={`map-search-primary-location-${type}-${searchSource}`}
                    >
                        <View
                            className={`h-[34px] w-[34px] items-center justify-center rounded-uiSm ${
                                location
                                    ? 'bg-ui-accent/12 dark:bg-ui-accent/20'
                                    : 'bg-ui-surface-alt dark:bg-ui-surface-inverse'
                            }`}
                        >
                            <Icon
                                color={
                                    location
                                        ? colors.accentIcon
                                        : colors.secondaryIcon
                                }
                                name={icon}
                                size={18}
                            />
                        </View>

                        <View className="min-w-0">
                            <Text
                                className={`text-[15px] font-semibold ${
                                    location
                                        ? 'text-ui-text-primary dark:text-ui-onDark'
                                        : 'text-ui-text-accent dark:text-ui-accent'
                                }`}
                                numberOfLines={1}
                            >
                                {location ? label : `Set ${label}`}
                            </Text>
                            <Text
                                className="mt-0.5 text-[12.5px] font-normal text-ui-text-tertiary dark:text-ui-subtle"
                                numberOfLines={1}
                            >
                                {subtitle}
                            </Text>
                        </View>
                    </Pressable>
                );
            })}
        </View>
    );
}
