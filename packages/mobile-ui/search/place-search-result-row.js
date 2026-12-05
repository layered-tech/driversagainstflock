import { Pressable, View } from 'react-native';
import { HighlightedSearchText } from './highlighted-search-text';
import { formatSearchResultDistance } from '../../places/search-formatters.js';

export function PlaceSearchResultRow({
    ui,
    highlightQuery,
    index,
    onPress,
    result,
    searchSource,
    testIDPrefix,
}) {
    const { Icon, colors } = ui;
    const distanceLabel = formatSearchResultDistance(result.distanceMeters);
    const subtitle = [distanceLabel, result.secondaryText]
        .filter(Boolean)
        .join(' - ');
    const accessibilityLabel = [
        `Use ${result.label}`,
        distanceLabel ? `${distanceLabel} away` : '',
    ]
        .filter(Boolean)
        .join(', ');

    return (
        <Pressable
            accessibilityLabel={accessibilityLabel}
            accessibilityRole="button"
            className="flex-row items-center gap-[13px] rounded-uiMd px-4 py-2.5 active:bg-ui-surface-alt dark:active:bg-ui-surface-inverse"
            onPress={() => onPress(result)}
            testID={`${testIDPrefix}-${index}-${searchSource}`}
        >
            <View className="h-[38px] w-[38px] items-center justify-center rounded-uiSm bg-ui-highlight">
                <Icon color={colors.onDark} name="map-pin" size={20} />
            </View>

            <View className="min-w-0 flex-1">
                <HighlightedSearchText
                    ui={ui}
                    className="text-[15px] font-semibold text-ui-text-primary dark:text-ui-onDark"
                    highlightQuery={highlightQuery}
                    numberOfLines={1}
                >
                    {result.primaryText}
                </HighlightedSearchText>
                {subtitle ? (
                    <HighlightedSearchText
                        ui={ui}
                        className="mt-0.5 text-[13px] font-normal text-ui-text-tertiary dark:text-ui-subtle"
                        highlightQuery={highlightQuery}
                        numberOfLines={1}
                    >
                        {subtitle}
                    </HighlightedSearchText>
                ) : null}
            </View>
        </Pressable>
    );
}
