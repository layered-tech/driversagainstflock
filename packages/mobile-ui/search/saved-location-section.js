import { Pressable, View } from 'react-native';
import { formatSavedLocationDescription } from '../../places/saved-location.js';

export function SavedLocationSection({
    ui,
    icon,
    items,
    label,
    onLocationPress,
    searchIconColor,
    searchSource,
    sectionKey,
}) {
    const { Icon, colors, Text } = ui;
    if (!items.length) {
        return null;
    }

    return (
        <View>
            <Text className="px-4 pb-1.5 pt-3.5 text-[11px] font-normal uppercase tracking-[0.06em] text-ui-text-tertiary dark:text-ui-subtle">
                {label}
            </Text>

            <View>
                {items.map((location, index) => {
                    const description =
                        formatSavedLocationDescription(location);
                    const iconIsNeutral = sectionKey.includes('recent');

                    return (
                        <Pressable
                            key={`${sectionKey}-${location.placeId || location.id}-${index}`}
                            accessibilityLabel={[
                                `Use ${location.name}`,
                                description,
                            ]
                                .filter(Boolean)
                                .join(', ')}
                            accessibilityRole="button"
                            className="flex-row items-center gap-[13px] rounded-uiMd px-4 py-2.5 active:bg-ui-surface-alt dark:active:bg-ui-surface-inverse"
                            onPress={() => onLocationPress(location)}
                            testID={`map-search-${sectionKey}-location-${index}-${searchSource}`}
                        >
                            <View
                                className={`h-[38px] w-[38px] items-center justify-center rounded-uiSm ${
                                    iconIsNeutral
                                        ? 'bg-ui-surface-alt dark:bg-ui-surface-inverse'
                                        : 'bg-ui-accent/12 dark:bg-ui-accent/20'
                                }`}
                            >
                                <Icon
                                    color={
                                        iconIsNeutral
                                            ? searchIconColor
                                            : colors.accentIcon
                                    }
                                    name={icon}
                                    size={19}
                                />
                            </View>

                            <View className="min-w-0 flex-1">
                                <Text
                                    className="text-[15px] font-semibold text-ui-text-primary dark:text-ui-onDark"
                                    numberOfLines={1}
                                >
                                    {location.name}
                                </Text>
                                {description ? (
                                    <Text
                                        className="mt-0.5 text-[13px] font-normal text-ui-text-tertiary dark:text-ui-subtle"
                                        numberOfLines={1}
                                    >
                                        {description}
                                    </Text>
                                ) : null}
                            </View>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}
