import assert from 'node:assert/strict';
import { makeAutoPlayRouteChoice } from '@shared/automotive/trip.js';
import { makeAutoPlayTripSelectorTrips } from '@shared/automotive/template-state.js';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import * as coordinates from '@shared/navigation-core/coordinates.js';
import * as formatters from '@shared/navigation-core/formatters.js';
import * as guidance from '@shared/navigation-core/guidance.js';
import * as routeOptions from '@shared/navigation-core/route-options.js';
import * as waypoints from '@shared/navigation-core/waypoints.js';
import * as settings from '../advanced-route-settings.js';
import { loadTourModule } from './tour-test-helpers.mjs';

const app = new URL('../../../../../apps/navigator/mobile/', import.meta.url);
const product = JSON.parse(readFileSync(new URL('product.json', app)));
const navigator = { '@shared/mobile-app/product': product };
const require = createRequire(import.meta.url);
const palette = createRequire(new URL('package.json', app))('./palette.cjs');
const tokens = loadTourModule(
    new URL('../../design-system/tokens.js', import.meta.url),
    {
        '@shared/mobile-ui/palette': palette,
        'react-native': { Platform: { select: (options) => options.default } },
    },
);
function loadDirections(identity) {
    return loadTourModule(new URL('../directions.js', import.meta.url), {
        ...identity,
        '@shared/navigation-core/coordinates.js': coordinates,
        '@shared/navigation-core/formatters.js': formatters,
        '@shared/navigation-core/guidance.js': guidance,
        '@shared/navigation-core/route-options.js': routeOptions,
        '@shared/navigation-core/waypoints.js': waypoints,
        './constants': { EMPTY_FEATURE_COLLECTION: { features: [] } },
        './place-formatters': {},
    });
}
const directions = loadDirections(navigator);
const paths = [0, 1, 2].map((index) => ({
    coordinates: [
        [-90, 41],
        [-90.1, 41 + index * 0.01],
        [-90.2, 41],
    ],
    distance: 1000 + index * 100,
    duration: 100 + index * 20,
    timing_segments: [{ duration: 100 + index * 20, way_points: [0, 2] }],
    maneuvers: [{ instruction: 'Turn ' + index, way_points: [0, 1] }],
}));

async function requestRoutes(identity, result) {
    let body;
    const { getDirections } = loadTourModule(
        new URL('../api.js', import.meta.url),
        {
            ...identity,
            '../../lib/mobile-user': {
                async fetchMobileApi(url, options) {
                    assert.equal(url, 'v1/directions');
                    body = JSON.parse(options.body);
                    return {
                        ok: true,
                        json: async () => ({
                            result,
                        }),
                    };
                },
            },
            '../../lib/crashlytics': { addCrashlyticsLog() {} },
            './advanced-route-settings': settings,
            './api-mocks': { mapApiMocksAreEnabled: () => false },
            './config': { buildApiURL: (path) => path },
            './directions': loadDirections(identity),
            './geo': coordinates,
            './place-details-cache': {},
            './place-formatters': {},
            './shared-map-preferences-sync': {
                getSharedMapPreferencesState: () => ({}),
            },
        },
    );
    const start = { longitude: -90, latitude: 41 };
    const end = { longitude: -90.2, latitude: 41 };
    const { route } = await getDirections({ start, end, showZone: true });
    return { body, route, start, end };
}

test('Drivers Against Flock keeps its camera profile and private route', async () => {
    const { body, route } = await requestRoutes(
        {},
        { routes: { direct: paths[0], ideal: paths[1] } },
    );
    assert.equal(body.routing_mode, undefined);
    assert.equal(body.profile[0].id, 'generic-alpr');
    assert.equal(body.show_zone, true);
    assert.equal(body.avoidance_mode, 'directional');
    assert.equal(route.selectedRouteKey, 'ideal');
    assert.equal(route.routeLabel, 'Private');
});

test('Navigator requests navigation only and preserves all selectable paths', async () => {
    const { body, route, start, end } = await requestRoutes(navigator, {
        navigation_routes: paths,
    });
    assert.deepEqual(body, {
        start,
        end,
        waypoints: [],
        continue_straight: true,
        routing_mode: 'navigation',
    });
    assert.equal(route.selectedRouteKey, 'direct');
    const options = directions.getDirectionsRouteOptions(route);
    assert.deepEqual(
        options.map((item) => item.routeLabel),
        ['Direct', 'Alternate 1', 'Alternate 2'],
    );
    for (const [index, option] of options.entries()) {
        const selected = directions.selectDirectionsRoute(
            route,
            option.routeKey,
        );
        assert.deepEqual(
            selected.coordinates,
            paths[index].coordinates.map(coordinates.normalizeRouteCoordinate),
        );
        assert.equal(selected.maneuvers[0].instruction, 'Turn ' + index);
        assert.equal(
            selected.timingSegments[0].duration,
            paths[index].duration,
        );
        const { features } =
            directions.makeDirectionsRouteFeatureCollection(selected);
        assert.equal(features.length, 3);
        assert.deepEqual(
            features
                .filter((f) => f.properties.selected)
                .map((f) => f.properties.routeKey),
            [option.routeKey],
        );
    }
});

test('Navigator route cards omit cameras and private comparisons even with legacy data', () => {
    const legacy = directions.normalizeDirectionsRouteResponse({
        routes: { direct: paths[0], ideal: paths[1] },
    });
    assert.equal(directions.getDirectionsRouteOptions(legacy).length, 1);
    const { getRoutePreviewOption } = loadTourModule(
        new URL('../route-option-card.js', import.meta.url),
        {
            ...navigator,
            'react-native': {},
            '../design-system/icon': { Icon: 'Icon' },
            '../design-system/tokens': tokens,
            './directions': directions,
        },
    );
    const route = directions.normalizeDirectionsRouteResponse({
        navigation_routes: paths,
    });
    for (const routeOption of directions.getDirectionsRouteOptions(route)) {
        const card = getRoutePreviewOption({
            routeOption,
            directRoute: route.routeOptions[0],
        });
        assert.equal(card.title, routeOption.routeLabel);
        assert.ok(
            card.distanceLabel && card.durationLabel && card.arrivalLabel,
        );
        assert.equal(card.detail, undefined);
        assert.equal(card.routeDeltaLabel, undefined);
    }
});

test('Navigator excludes DAF drawer items', () => {
    const { PRIMARY_DRAWER_ITEMS } = loadTourModule(
        new URL('../../root/app-drawer-items.js', import.meta.url),
        navigator,
    );
    assert.deepEqual(
        PRIMARY_DRAWER_ITEMS.map((item) => item.routeName),
        ['index', 'watch-settings'],
    );
});

test('the Android Auto and CarPlay selector receives every navigation choice', () => {
    const route = directions.normalizeDirectionsRouteResponse({
        navigation_routes: paths,
    });
    const [trip] = makeAutoPlayTripSelectorTrips({
        makeRouteChoice: (option) =>
            makeAutoPlayRouteChoice(option, route, { includeOrigin: true }),
        routeOptions: directions.getDirectionsRouteOptions(route),
        selectedRouteKey: 'alternate-2',
        tripId: 'preview',
    });
    assert.deepEqual(
        trip.routeChoices.map((choice) => choice.id),
        ['alternate-2', 'direct', 'alternate-1'],
    );
    assert.doesNotMatch(
        JSON.stringify(trip),
        /private|camera|monitored|avoid/i,
    );
});

test('Navigator swatches and map paths retain their colors through each selection', () => {
    const { expression } = require('mapbox-gl/dist/style-spec/index.cjs');
    const source = readFileSync(
        new URL('../map-canvas.js', import.meta.url),
        'utf8',
    );
    const palettes = new Function(
        'product',
        'navigatorRouteStyles',
        'mobilePalette',
        source.slice(
            source.indexOf('const navigatorRouteColorExpression'),
            source.indexOf('function makeMarkerConeFilter'),
        ) +
            '\nreturn { selected: navigatorRouteColorExpression, palettes: MAP_ROUTE_PALETTES };',
    )(product, tokens.navigatorRouteStyles, palette);
    const { getRoutePreviewOption } = loadTourModule(
        new URL('../route-option-card.js', import.meta.url),
        {
            ...navigator,
            'react-native': {},
            '../design-system/icon': { Icon: 'Icon' },
            '../design-system/tokens': tokens,
            './directions': directions,
        },
    );
    let guidanceStyle;
    loadTourModule(new URL('../driving-guidance-cards.js', import.meta.url), {
        ...navigator,
        '@shared/map-ui/driving/guidance-cards': {
            createGuidanceCards(config) {
                guidanceStyle = config.getRoutePresentation;
                return {};
            },
        },
        '../design-system/primitives': {},
        '../design-system/icon': {},
        '../design-system/tokens': tokens,
        './directions': directions,
        './maneuver-icon': {},
        './native-components': {},
    });
    const { RoutePreviewCard } = loadTourModule(
        new URL(
            '../../../../../packages/mobile-ui/route-preview-card.js',
            import.meta.url,
        ),
        {
            'react-native': {
                Pressable: 'Pressable',
                View: 'View',
                Text: 'Text',
            },
        },
    );
    const route = directions.normalizeDirectionsRouteResponse({
        navigation_routes: paths,
    });
    const colors = [palette.azure500, palette.green500, palette.amber500];
    assert.equal(new Set(colors).size, 3);
    for (const option of route.routeOptions) {
        const selected = directions.selectDirectionsRoute(
            route,
            option.routeKey,
        );
        const { features } =
            directions.makeDirectionsRouteFeatureCollection(selected);
        for (const [index, feature] of features.entries()) {
            const card = getRoutePreviewOption({
                routeOption: route.routeOptions[index],
            });
            const row = RoutePreviewCard({
                ...card,
                selected: feature.properties.selected,
            });
            const token = JSON.stringify(row).match(
                /h-1\.5 rounded-uiPill bg-mobile-(\w+)/,
            )[1];
            assert.equal(palette[token], colors[index]);
            assert.equal(card.icon.props.color, colors[index]);
            if (feature.properties.selected) {
                assert.equal(guidanceStyle(selected).iconColor, colors[index]);
                assert.ok(
                    row.props.className.includes('border-mobile-' + token),
                );
            }
            for (const theme of Object.values(palettes.palettes)) {
                const color = feature.properties.selected
                    ? palettes.selected
                    : theme.alternateLine;
                const compiled = expression.createExpression(color);
                assert.equal(compiled.result, 'success');
                assert.equal(
                    compiled.value.evaluate({}, feature),
                    colors[index],
                );
            }
        }
    }
});

test('Navigator map taps select the closest route in the list and preserve shared segments', () => {
    const { RouteLayers } = loadTourModule(
        new URL(
            '../../../../../packages/map-ui/route-layers.js',
            import.meta.url,
        ),
        {
            '@rnmapbox/maps': { ShapeSource: 'Source', LineLayer: 'Line' },
            '../navigation-core/route-projection.js': require('@shared/navigation-core/route-projection.js'),
        },
    );
    let route = directions.normalizeDirectionsRouteResponse({
        navigation_routes: paths,
    });
    const selections = [];
    function select(key) {
        selections.push(key);
        route = directions.selectDirectionsRoute(route, key);
    }
    function render(onRouteSelect) {
        return RouteLayers({
            directionsRouteFeatureCollection:
                directions.makeDirectionsRouteFeatureCollection(route),
            mapLayerSlots: {},
            mapRoutePalette: {},
            onRouteSelect,
        }).props;
    }

    assert.equal(render(undefined).onPress, undefined);
    const { features } = render(select).shape;
    render(select).onPress({ features: [features[1], features[1]] });
    assert.equal(
        directions.getSelectedDirectionsRouteKey(route),
        'alternate-1',
    );

    // Multiple rendered layers can hit the same tap in any order.
    render(select).onPress({
        features,
        coordinates: { longitude: -90.1, latitude: 41.02 },
    });
    assert.equal(
        directions.getSelectedDirectionsRouteKey(route),
        'alternate-2',
    );
    assert.deepEqual(
        render(select).shape.features.map(
            (feature) => feature.properties.selected,
        ),
        [false, false, true],
    );

    render(select).onPress({ features, coordinates: [-90, 41] });
    render(select).onPress({ features: [features[2]] });
    render(select).onPress({
        features: [{ properties: { routeKey: 'stale' } }],
    });
    render(select).onPress({ features: [] });
    assert.deepEqual(selections, ['alternate-1', 'alternate-2']);

    render(select).onPress({ features: [features[0]] });
    assert.equal(directions.getSelectedDirectionsRouteKey(route), 'direct');
    assert.deepEqual(selections, ['alternate-1', 'alternate-2', 'direct']);
});

test('only focused Navigator route comparisons pass the list selection handler to the map', () => {
    const screen = readFileSync(
        new URL('../../map-screen.js', import.meta.url),
        'utf8',
    );
    const binding = screen.match(
        /<MapCanvas\b[^]*?onRouteSelect=\{([^}]+)\}/,
    )[1];
    const getHandler = new Function(
        'product',
        'screenIsFocused',
        'routeComparisonIsActive',
        'directionsRoute',
        'searchController',
        'return (' + binding + ')',
    );
    const select = () => {};
    const controller = { handleDirectionsRouteSelect: select };
    const route = { routeOptions: paths };
    assert.equal(getHandler(product, true, true, route, controller), select);
    assert.equal(
        getHandler(
            { slug: 'driversagainstflock' },
            true,
            true,
            route,
            controller,
        ),
        undefined,
    );
    assert.equal(
        getHandler(product, false, true, route, controller),
        undefined,
    );
    assert.equal(
        getHandler(product, true, false, route, controller),
        undefined,
    );
    assert.equal(
        getHandler(
            product,
            true,
            true,
            { routeOptions: [paths[0]] },
            controller,
        ),
        undefined,
    );
    assert.equal(
        getHandler(product, true, true, route, {
            ...controller,
            directionsRouteIsLoading: true,
        }),
        undefined,
    );
});

test('Start Drive shows only the chosen Navigator path and retains its color key', () => {
    const route = directions.normalizeDirectionsRouteResponse({
        navigation_routes: paths,
    });
    for (const option of route.routeOptions) {
        const selected = directions.selectDirectionsRoute(
            route,
            option.routeKey,
        );
        const render = (isNavigating) =>
            directions.makeDirectionsRouteFeatureCollection(selected, {
                isNavigating,
            }).features;

        const preview = render(false);
        assert.equal(preview.length, 3);
        assert.deepEqual(render(true), [
            preview.find(
                (feature) => feature.properties.routeKey === option.routeKey,
            ),
        ]);
        assert.deepEqual(render(false), preview);
    }
});

test('Drivers Against Flock still draws both routes during guidance', () => {
    const daf = loadDirections({});
    const route = daf.normalizeDirectionsRouteResponse({
        routes: { direct: paths[0], ideal: paths[1] },
    });
    const { features } = daf.makeDirectionsRouteFeatureCollection(route, {
        isNavigating: true,
    });
    assert.deepEqual(
        features.map((feature) => feature.properties.routeKey),
        ['ideal', 'direct'],
    );
});

test('Navigator labels each car and phone route by road without changing its key', () => {
    const route = directions.normalizeDirectionsRouteResponse({
        navigation_routes: [
            { ...paths[0], main_roads: ['I 94', 'Main Street'] },
            { ...paths[1], main_roads: ['WI 59', 'I 94'] },
            { ...paths[2], main_roads: ['I 94', 'US 18'] },
        ],
    });
    const labels = ['Via I-94', 'Via WI-59', 'Via I-94 & US-18'];
    for (const [index, option] of route.routeOptions.entries()) {
        const selected = directions.selectDirectionsRoute(
            route,
            option.routeKey,
        );
        assert.equal(selected.routeLabel, labels[index]);
        assert.equal(
            selected.routeKey,
            index ? `alternate-${index}` : 'direct',
        );
        const choice = makeAutoPlayRouteChoice(option, route, {
            includeOrigin: true,
        });
        assert.deepEqual(choice.summaryVariants, [labels[index]]);
    }
});

test('Navigator falls back to cumulative distance on named maneuvers', () => {
    const route = directions.normalizeDirectionsRouteResponse({
        navigation_routes: [
            {
                ...paths[0],
                maneuvers: [
                    { name: 'Main Street', distance: 400 },
                    { name: '', distance: 900 },
                    { name: 'Lake Road', distance: 500 },
                    { name: 'Main Street', distance: 200 },
                ],
            },
        ],
    });
    assert.equal(route.routeLabel, 'Via Main Street');
});

test('only Navigator phone hides the compass regardless of the host preference', () => {
    const source = readFileSync(
        new URL('../map-canvas.js', import.meta.url),
        'utf8',
    );
    const binding = source.match(/hideCompassDuringNavigation=\{([^}]+)\}/)[1];
    const hidden = new Function(
        'product',
        'navigationSurface',
        'hideCompassDuringNavigation',
        'return (' + binding + ')',
    );
    assert.equal(hidden(product, 'phone', false), true);
    assert.equal(
        hidden({ slug: 'driversagainstflock' }, 'phone', false),
        false,
    );
    for (const surface of ['automotive', 'dashboard', 'cluster']) {
        for (const preference of [true, false]) {
            assert.equal(hidden(product, surface, preference), preference);
        }
    }
});
