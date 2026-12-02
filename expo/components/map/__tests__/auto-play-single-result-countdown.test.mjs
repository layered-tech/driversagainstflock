import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadTourModule } from './tour-test-helpers.mjs';

const { AutoPlayTopRightStatusOverlay } = loadTourModule(
    new URL('../../auto-play-map-status-overlay.js', import.meta.url),
    {
        'react-native': {
            useColorScheme: () => 'light',
            View: 'View',
            Text: 'Text',
            ActivityIndicator: 'ActivityIndicator',
        },
        './auto-play-map-status-layout': {
            getAutoPlayTopRightStatusOverlayLayout: () => ({
                positionStyle: {},
            }),
        },
        './design-system/tokens': { dafSemanticColors: { brand: '#7A5CFF' } },
        './map/current-road-pill-layout': {},
        './map/driving-location-road-stack': {},
        './map/marker-loading-indicator': {},
        './map/navigation-puck-layout': {},
        './map/speed-limit': {},
        './map/speed-limit-layout': {},
    },
);

test('the automotive search flow has no automatic advancement hooks', () => {
    const source = readFileSync(
        new URL('../../auto-play.js', import.meta.url),
        'utf8',
    );
    assert.doesNotMatch(
        source,
        /autoAdvanceSingleResult|singleResultCountdown|scheduleAutoPlaySingleResultAutoAdvance/,
    );
});

test('route loading and retired countdown data cannot display a floating card', () => {
    assert.equal(
        AutoPlayTopRightStatusOverlay({
            routeLoading: { destinationLabel: 'Coffee' },
            singleResultCountdown: {
                destinationLabel: 'Coffee',
                remainingSeconds: 1,
            },
        }),
        null,
    );
});

test('search progress still renders its query and only its search card', () => {
    const overlay = AutoPlayTopRightStatusOverlay({
        searchLoading: { query: 'Coffee' },
    });
    const card = overlay.props.children.type(overlay.props.children.props);
    assert.equal(card.props.testID, 'auto-play-search-loading-card');
    assert.equal(card.props.accessibilityLabel, 'Searching for Coffee');
});

test('the map shows a distinct accessible icon for each network issue', () => {
    for (const [automotiveNetworkIssue, label, glyph] of [
        ['connection', 'Check car internet', '\uE1AF'],
        ['service', 'App service unavailable', '\uE633'],
    ]) {
        const overlay = AutoPlayTopRightStatusOverlay({
            automotiveNetworkIssue,
            searchLoading: { query: 'Coffee' },
        });
        const card = overlay.props.children.type(overlay.props.children.props);
        assert.equal(overlay.props.pointerEvents, 'none');
        assert.equal(card.props.testID, 'auto-play-network-status-card');
        assert.equal(card.props.accessibilityLabel, label);
        assert.equal(card.props.accessibilityLiveRegion, 'polite');
        assert.equal(card.props.accessible, true);
        const icon = card.props.children;
        assert.equal(icon.type, 'Text');
        assert.equal(icon.props.style.fontFamily, 'lucide');
        assert.equal(icon.props.children, glyph);
    }
});
