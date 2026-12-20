import mobilePalette from '@shared/mobile-ui/palette';
import { createCarPlayPlatform } from '@shared/automotive/carplay-platform.js';
import { createAndroidAutoPlatform } from '@shared/automotive/android-auto-platform.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(
    new URL('../../auto-play.js', import.meta.url),
    'utf8',
);

function sourceBetween(startToken, endToken) {
    const start = source.indexOf(startToken);
    const end = source.indexOf(endToken, start);
    assert.ok(start >= 0 && end > start);
    return source.slice(start, end);
}

function createHarness(platform, isDarkMapLayer) {
    const adapter = readFileSync(
        new URL(`../../auto-play-platform.${platform}.js`, import.meta.url),
        'utf8',
    );
    const context = vm.createContext({
        mobilePalette,
        createAndroidAutoPlatform,
        createCarPlayPlatform,
        CarPlayDashboardSurface() {},
        carPlayInstrumentClusterEnabled: false,
        getCarPlayE2EVoice: (voice) => voice,
        androidInstrumentClusterEnabled: false,
        AndroidAutoMapSurface() {},
        CarPlayMapSurface() {},
        DRIVING_MAP_VIEW_NORTH_UP: 'north-up',
        DRIVING_MAP_VIEW_PERSPECTIVE: 'perspective',
        DRIVING_MAP_VIEW_ROUTE_OVERVIEW: 'overview',
        activeNavigationRoute: null,
        rootMapButtonAppearance: {
            isDarkMapLayer,
            trackingState: 'inactive',
            compassNorthDirection: 0,
            drivingMapViewMode: 'perspective',
        },
        getAutoPlayCompassNeedleCodepoint: (direction) => 0xe900 + direction,
        require: (name) => {
            assert.equal(name, '@iternio/react-native-auto-play');
            return {
                setIconFont(fontName, glyphMap) {
                    context.iconFont = { fontName, glyphMap };
                },
            };
        },
    });
    vm.runInContext(
        adapter
            .slice(adapter.indexOf('export const autoPlayPlatform'))
            .replace('export const', 'const'),
        context,
    );
    vm.runInContext(
        sourceBetween('const AUTO_PLAY_ICON_FONT_NAME', 'let autoPlayModule;') +
            'let autoPlayModule;' +
            sourceBetween(
                'function loadAutoPlayModule()',
                'function applyAutoPlayPrimaryLocations(',
            ) +
            sourceBetween(
                'function getRootMapPanButtonImage()',
                'function setAutoPlayDrivingModeIsActive(',
            ) +
            sourceBetween(
                'const ROOT_HEADER_SEARCH_IMAGE',
                'function makeRootHeaderPrimaryLocationButton(',
            ),
        context,
    );
    return (expression) =>
        JSON.parse(JSON.stringify(vm.runInContext(expression, context)));
}

test('CarPlay and Android Auto register the same Lucide glyphs', () => {
    const evaluateAndroid = createHarness('android', false);
    const evaluateCarPlay = createHarness('ios', false);
    const android = evaluateAndroid('loadAutoPlayModule(); iconFont');
    const carPlay = evaluateCarPlay('loadAutoPlayModule(); iconFont');
    assert.equal(android.fontName, 'lucide');
    assert.equal(android.glyphMap.arrows, 0xe121);
    assert.equal(android.glyphMap.search, 0xe151);
    assert.deepEqual(android, carPlay);
});

for (const isDarkMapLayer of [false, true]) {
    const mode = isDarkMapLayer ? 'dark' : 'light';

    for (const platform of ['android', 'ios']) {
        test(`${platform} compass points straight up in north-up mode on a ${mode} map`, () => {
            const evaluate = createHarness(platform, isDarkMapLayer);
            evaluate("rootMapButtonAppearance.drivingMapViewMode = 'north-up'");
            for (const direction of [3, 12, 25, 0]) {
                evaluate(
                    `rootMapButtonAppearance.compassNorthDirection = ${direction}`,
                );
                const image = evaluate(
                    'getRootHeaderDrivingMapViewButtonImage()',
                );
                assert.equal(image.type, 'glyph');
                assert.equal(image.codepoint, 0xe900);
            }
            evaluate(
                "rootMapButtonAppearance.drivingMapViewMode = 'perspective'",
            );
            evaluate('rootMapButtonAppearance.compassNorthDirection = 12');
            assert.equal(
                evaluate('getRootHeaderDrivingMapViewButtonImage().codepoint'),
                0xe90c,
            );
            if (platform === 'ios') {
                evaluate('activeNavigationRoute = {}');
                assert.equal(
                    evaluate('getRootHeaderDrivingMapViewButtonImage().name'),
                    'location-arrow',
                );
            }
        });
    }

    test(`Android Auto requests host tint for toolbar and map icons on a ${mode} map`, () => {
        const evaluate = createHarness('android', isDarkMapLayer);
        const toolbarIcons = evaluate(`[
            ROOT_HEADER_SEARCH_IMAGE,
            ROOT_HEADER_ROUTE_STEPS_IMAGE,
            ROOT_HEADER_MAP_OPTIONS_IMAGE,
            ...Object.values(ROOT_HEADER_PRIMARY_LOCATION_IMAGES),
        ]`);
        for (const image of toolbarIcons) {
            assert.equal(image.color, 'default', image.name);
            assert.equal(image.backgroundColor, 'transparent', image.name);
        }
        for (const factory of [
            'getRootMapPanButtonImage',
            'getRootMapZoomInButtonImage',
            'getRootMapZoomOutButtonImage',
            'getRootHeaderDrivingMapViewButtonImage',
        ]) {
            const image = evaluate(`${factory}()`);
            assert.equal(image.color, 'default', factory);
            assert.equal(image.backgroundColor, 'transparent', factory);
        }
    });

    test(`Android Auto tints the visible recenter button on a ${mode} map`, () => {
        const evaluate = createHarness('android', isDarkMapLayer);
        for (const trackingState of ['recenter', 'inactive']) {
            evaluate(
                `rootMapButtonAppearance.trackingState = '${trackingState}'`,
            );
            const image = evaluate('getRootMapTrackingButtonImage()');
            assert.equal(image.color, 'default', trackingState);
            assert.equal(image.backgroundColor, 'transparent', trackingState);
        }
    });

    test(`Android Auto uses the standard map control tint to return to perspective on a ${mode} map`, () => {
        const evaluate = createHarness('android', isDarkMapLayer);
        evaluate('activeNavigationRoute = {}');
        evaluate("rootMapButtonAppearance.drivingMapViewMode = 'overview'");

        const image = evaluate('getRootHeaderDrivingMapViewButtonImage()');
        const zoomImage = evaluate('getRootMapZoomInButtonImage()');

        assert.equal(image.name, 'map');
        assert.equal(image.color, zoomImage.color);
        assert.equal(image.backgroundColor, 'transparent');
    });

    test(`CarPlay requests host colors for all button states on a ${mode} map`, () => {
        const evaluate = createHarness('ios', isDarkMapLayer);
        const headerIcons = evaluate(`[
            ROOT_HEADER_SEARCH_IMAGE,
            ROOT_HEADER_ROUTE_STEPS_IMAGE,
            ROOT_HEADER_MAP_OPTIONS_IMAGE,
            ...Object.values(ROOT_HEADER_PRIMARY_LOCATION_IMAGES),
            makeButtonGlyphImage('location'),
        ]`);
        for (const image of headerIcons) {
            assert.equal(image.color, 'default', image.name);
            assert.equal(image.backgroundColor, 'transparent', image.name);
        }
        for (const trackingState of ['inactive', 'active', 'recenter']) {
            evaluate(
                `rootMapButtonAppearance.trackingState = '${trackingState}'`,
            );
            for (const factory of [
                'getRootMapPanButtonImage',
                'getRootMapZoomInButtonImage',
                'getRootMapZoomOutButtonImage',
                'getRootMapTrackingButtonImage',
                'getRootHeaderDrivingMapViewButtonImage',
                'getRootHeaderExitNavigationButtonImage',
            ]) {
                const image = evaluate(`${factory}()`);
                assert.equal(image.color, 'default', factory);
                assert.equal(image.backgroundColor, 'transparent', factory);
            }
        }
        evaluate("rootMapButtonAppearance.drivingMapViewMode = 'north-up'");
        assert.equal(
            evaluate('getRootHeaderDrivingMapViewButtonImage().codepoint'),
            0xe900,
        );
        assert.equal(
            evaluate('getRootHeaderDrivingMapViewButtonImage()').color,
            'default',
        );
        evaluate('activeNavigationRoute = {}');
        evaluate("rootMapButtonAppearance.drivingMapViewMode = 'overview'");
        assert.equal(
            evaluate('getRootHeaderDrivingMapViewButtonImage().color'),
            'default',
        );
        assert.equal(
            evaluate(
                'getRootHeaderDrivingMapViewButtonImage().backgroundColor',
            ),
            'transparent',
        );
    });

    test(`CarPlay applies the same size and host tint to all 32 compass headings on a ${mode} map`, () => {
        const evaluate = createHarness('ios', isDarkMapLayer);
        const pan = evaluate('getRootMapPanButtonImage()');
        for (let direction = 0; direction < 32; direction++) {
            evaluate(
                `rootMapButtonAppearance.compassNorthDirection = ${direction}`,
            );
            const image = evaluate('getRootHeaderDrivingMapViewButtonImage()');
            assert.equal(image.type, 'glyph');
            assert.equal(image.codepoint, 0xe900 + direction);
            assert.equal(image.fontScale, pan.fontScale);
            assert.equal(image.color, 'default');
        }
    });

    test(`Android Auto preserves the compass scale and host tint through all 32 headings on a ${mode} map`, () => {
        const evaluate = createHarness('android', isDarkMapLayer);
        for (let direction = 0; direction < 32; direction++) {
            evaluate(
                `rootMapButtonAppearance.compassNorthDirection = ${direction}`,
            );
            const image = evaluate('getRootHeaderDrivingMapViewButtonImage()');
            assert.equal(image.type, 'glyph');
            assert.equal(image.codepoint, 0xe900 + direction);
            assert.equal(image.fontScale, 0.88);
            assert.equal(image.color, 'default');
        }
    });

    for (const platform of ['android']) {
        test(`${platform} retains blue active tracking and red exit icons on a ${mode} map`, () => {
            const evaluate = createHarness(platform, isDarkMapLayer);
            evaluate("rootMapButtonAppearance.trackingState = 'active'");
            assert.equal(
                evaluate('getRootMapTrackingButtonImage().color'),
                '#2563eb',
            );
            assert.deepEqual(
                evaluate('getRootHeaderExitNavigationButtonImage().color'),
                { darkColor: '#fca5a5', lightColor: '#b91c1c' },
            );
        });
    }
}

test('Auto Play applies glyph-specific scales to the toolbar and map controls', () => {
    for (const platform of ['android', 'ios']) {
        const evaluate = createHarness(platform, false);
        const carPlay = platform === 'ios';
        assert.deepEqual(
            evaluate(`[
                ROOT_HEADER_SEARCH_IMAGE,
                ROOT_HEADER_ROUTE_STEPS_IMAGE,
                ROOT_HEADER_MAP_OPTIONS_IMAGE,
                ...Object.values(ROOT_HEADER_PRIMARY_LOCATION_IMAGES),
            ].map(({ fontScale }) => fontScale)`),
            carPlay
                ? [0.69, 0.7, 0.69, 0.66, 0.64]
                : [0.95, 0.94, 0.94, 0.9, 0.84],
        );
        assert.deepEqual(
            evaluate(`[
                getRootMapPanButtonImage(),
                getRootMapZoomInButtonImage(),
                getRootMapZoomOutButtonImage(),
                getRootMapTrackingButtonImage(),
                getRootHeaderExitNavigationButtonImage(),
            ].map(({ fontScale }) => fontScale)`),
            carPlay
                ? [0.6, 0.83, 0.83, 0.6, 0.98]
                : [0.84, 1.08, 1.08, 0.84, 0.73],
        );
        evaluate('activeNavigationRoute = {}');
        evaluate("rootMapButtonAppearance.drivingMapViewMode = 'overview'");
        assert.equal(
            evaluate('getRootHeaderDrivingMapViewButtonImage().fontScale'),
            carPlay ? 0.66 : 0.82,
        );
        assert.equal(
            evaluate("makeGlyphImage('briefcase').fontScale ?? null"),
            carPlay ? 0.64 : 0.84,
        );
    }
});

test('CarPlay keeps the header and map buttons visible', () => {
    const evaluate = createHarness('ios', false);
    assert.deepEqual(
        evaluate('autoPlayPlatform.getMapTemplatePlatformConfig()'),
        {
            hideControls: 'none',
        },
    );
});

test('Android Auto retains per-button visibility with the default group policy', () => {
    const evaluate = createHarness('android', false);
    assert.equal(
        evaluate(`autoPlayPlatform.getMapTemplatePlatformConfig({
            onAutoDriveEnabled: () => {},
            onDoubleClickZoomIn: () => {},
        }).hideControls ?? 'all'`),
        'all',
    );
});
