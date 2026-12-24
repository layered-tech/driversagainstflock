import { Pressable, Text, View } from 'react-native';

export function RoutePreviewCard({
    id,
    title,
    icon,
    tone = 'accent',
    routeStyle,
    distanceLabel,
    durationLabel,
    arrivalLabel,
    routeDeltaLabel,
    detail,
    selected,
    onPress,
}) {
    const border =
        routeStyle?.borderClassName ??
        (tone === 'info' ? 'border-ui-info' : 'border-ui-accent');
    const line =
        routeStyle?.lineClassName ??
        (tone === 'info' ? 'bg-ui-info' : 'bg-ui-accent');
    const iconBackground =
        routeStyle?.badgeClassName ??
        (tone === 'info'
            ? 'bg-ui-info/15 dark:bg-ui-info/20'
            : 'bg-ui-accent/15 dark:bg-ui-accent/20');

    return (
        <Pressable
            accessibilityLabel={`${title}, ${durationLabel}, ${distanceLabel}`}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            className={`rounded-uiMd min-h-[76px] w-full flex-row items-center gap-3 border px-3 py-3 ${
                selected
                    ? `${border} bg-ui-card/90 dark:bg-ui-surface-dark/95`
                    : 'border-ui-border-glass bg-ui-card/80 active:bg-ui-surface-alt dark:border-ui-border-glass-dark dark:bg-ui-surface-dark/90 dark:active:bg-ui-surface-inverse'
            }`}
            onPress={onPress}
            testID={`directions-route-option-${id}`}
        >
            <View
                className={`rounded-uiSm h-[42px] w-[42px] items-center justify-center ${iconBackground}`}
            >
                {icon}
            </View>

            <View className="min-w-0 flex-1">
                <View className="mb-0.5 flex-row items-center gap-2">
                    <Text
                        className={`text-ui-text-primary dark:text-ui-onDark text-[15px] font-bold ${routeStyle ? 'min-w-0 shrink' : ''}`}
                        numberOfLines={routeStyle ? 2 : undefined}
                    >
                        {title}
                    </Text>
                    {selected ? (
                        <View
                            className={`rounded-uiPill h-5 justify-center px-2 ${routeStyle?.lineClassName ?? 'bg-ui-accent'}`}
                            testID={`directions-route-option-${id}-selected-badge`}
                        >
                            <Text className="text-ui-accent-contrast text-[11px] font-bold uppercase tracking-[0.06em]">
                                Pick
                            </Text>
                        </View>
                    ) : null}
                </View>
                <View className="flex-row items-center gap-2">
                    <View className="relative h-3 w-10 justify-center">
                        <View className="rounded-uiPill bg-ui-card h-[9px] w-full" />
                        <View
                            className={`rounded-uiPill absolute left-0 right-0 h-1.5 ${line}`}
                        />
                    </View>
                    <Text className="text-ui-text-secondary dark:text-ui-muted text-[13px] font-medium">
                        {distanceLabel || '-'}
                    </Text>
                    {detail}
                </View>
                {routeDeltaLabel ? (
                    <Text
                        className="text-ui-text-tertiary dark:text-ui-subtle mt-0.5 text-xs font-medium"
                        numberOfLines={1}
                    >
                        {routeDeltaLabel}
                    </Text>
                ) : null}
            </View>

            <View className="items-end">
                <Text
                    className="font-uiMono text-ui-text-primary dark:text-ui-onDark text-[21px] font-bold leading-6"
                    numberOfLines={1}
                >
                    {durationLabel || '-'}
                </Text>
                <Text
                    className="text-ui-text-tertiary dark:text-ui-subtle mt-0.5 text-xs font-medium"
                    numberOfLines={1}
                >
                    {arrivalLabel ? `ETA ${arrivalLabel}` : 'ETA'}
                </Text>
            </View>
        </Pressable>
    );
}
