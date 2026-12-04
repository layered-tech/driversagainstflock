import { Pressable, Text, View } from 'react-native';

export function RoutePreviewCard({
    id,
    title,
    icon,
    tone = 'accent',
    distanceLabel,
    durationLabel,
    arrivalLabel,
    routeDeltaLabel,
    detail,
    selected,
    onPress,
}) {
    return (
        <Pressable
            accessibilityLabel={`${title}, ${durationLabel}, ${distanceLabel}`}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            className={`min-h-[76px] w-full flex-row items-center gap-3 rounded-uiMd border px-3 py-3 ${
                selected
                    ? tone === 'info'
                        ? 'border-ui-info bg-ui-card/90 dark:bg-ui-surface-dark/95'
                        : 'border-ui-accent bg-ui-card/90 dark:bg-ui-surface-dark/95'
                    : 'border-ui-border-glass bg-ui-card/80 active:bg-ui-surface-alt dark:border-ui-border-glass-dark dark:bg-ui-surface-dark/90 dark:active:bg-ui-surface-inverse'
            }`}
            onPress={onPress}
            testID={`directions-route-option-${id}`}
        >
            <View
                className={`h-[42px] w-[42px] items-center justify-center rounded-uiSm ${
                    tone === 'info'
                        ? 'bg-ui-info/15 dark:bg-ui-info/20'
                        : 'bg-ui-accent/15 dark:bg-ui-accent/20'
                }`}
            >
                {icon}
            </View>

            <View className="min-w-0 flex-1">
                <View className="mb-0.5 flex-row items-center gap-2">
                    <Text className="text-[15px] font-bold text-ui-text-primary dark:text-ui-onDark">
                        {title}
                    </Text>
                    {selected ? (
                        <View
                            className="h-5 justify-center rounded-uiPill bg-ui-accent px-2"
                            testID={`directions-route-option-${id}-selected-badge`}
                        >
                            <Text className="text-[11px] font-bold uppercase tracking-[0.06em] text-ui-accent-contrast">
                                Pick
                            </Text>
                        </View>
                    ) : null}
                </View>
                <View className="flex-row items-center gap-2">
                    <View className="relative h-3 w-10 justify-center">
                        <View className="h-[9px] w-full rounded-uiPill bg-ui-card" />
                        <View
                            className={`absolute left-0 right-0 h-1.5 rounded-uiPill ${tone === 'info' ? 'bg-ui-info' : 'bg-ui-accent'}`}
                        />
                    </View>
                    <Text className="text-[13px] font-medium text-ui-text-secondary dark:text-ui-muted">
                        {distanceLabel || '-'}
                    </Text>
                    {detail}
                </View>
                {routeDeltaLabel ? (
                    <Text
                        className="mt-0.5 text-xs font-medium text-ui-text-tertiary dark:text-ui-subtle"
                        numberOfLines={1}
                    >
                        {routeDeltaLabel}
                    </Text>
                ) : null}
            </View>

            <View className="items-end">
                <Text
                    className="font-uiMono text-[21px] font-bold leading-6 text-ui-text-primary dark:text-ui-onDark"
                    numberOfLines={1}
                >
                    {durationLabel || '-'}
                </Text>
                <Text
                    className="mt-0.5 text-xs font-medium text-ui-text-tertiary dark:text-ui-subtle"
                    numberOfLines={1}
                >
                    {arrivalLabel ? `ETA ${arrivalLabel}` : 'ETA'}
                </Text>
            </View>
        </Pressable>
    );
}
