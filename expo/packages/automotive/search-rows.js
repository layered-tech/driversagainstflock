import { formatSearchResultDistance } from '../places/search-formatters.js';

export function makeAutoText(value) {
    return { text: String(value ?? '') };
}

export function getSearchResultSubtitle(result) {
    const distanceLabel = formatSearchResultDistance(result?.distanceMeters);

    return [result?.secondaryText, distanceLabel].filter(Boolean).join(' - ');
}

export function makeDisabledSearchRow(title, detailedText) {
    return {
        detailedText:
            detailedText === undefined ? undefined : makeAutoText(detailedText),
        enabled: false,
        onPress: () => {},
        title: makeAutoText(title),
        type: 'default',
    };
}

export function makeSearchRows(
    results,
    query,
    onPress,
    { numbered = false } = {},
) {
    if (!results.length) {
        return [
            makeDisabledSearchRow(
                'No results',
                query
                    ? `No places found for "${query}".`
                    : 'Enter a destination.',
            ),
        ];
    }

    return results.map((result, index) => ({
        detailedText: makeAutoText(getSearchResultSubtitle(result)),
        onPress: () => {
            onPress(result);
        },
        title: makeAutoText(
            `${numbered ? `${index + 1}. ` : ''}${result.primaryText || result.label || 'Place'}`,
        ),
        type: 'default',
    }));
}
