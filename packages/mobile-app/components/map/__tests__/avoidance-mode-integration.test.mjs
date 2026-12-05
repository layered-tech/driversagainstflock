import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import * as advancedSettings from '../advanced-route-settings.js';
import * as responsiveMapLayout from '../responsive-map-layout.js';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const commonjs = require('@babel/plugin-transform-modules-commonjs');
const jsx = require('@babel/plugin-transform-react-jsx');

function loadModule(filename, mocks, globals = {}) {
    const source = readFileSync(new URL(filename, import.meta.url), 'utf8');
    const { code } = transformSync(source, {
        babelrc: false,
        configFile: false,
        plugins: [[jsx, { runtime: 'automatic' }], commonjs],
    });
    mocks = {
        '../design-system/duo-typography': {
            DuoText: 'Text',
            DuoTextInput: 'TextInput',
        },
        '../root/native-navigation': {
            NativeNavigationAction: ({ children }) => children,
        },
        './responsive-map-layout': responsiveMapLayout,
        ...mocks,
    };
    const module = { exports: {} };
    new Function('require', 'module', 'exports', ...Object.keys(globals), code)(
        (name) => {
            if (
                name === '@shared/mobile-ui/palette' ||
                name === '@shared/mobile-app/product'
            )
                return require(name);
            assert.ok(name in mocks, `Missing mock for ${name}`);
            return mocks[name];
        },
        module,
        module.exports,
        ...Object.values(globals),
    );
    return module.exports;
}

function flatten(node) {
    if (!node || typeof node !== 'object') return [];
    const children = [node.props?.children].flat(Infinity);
    return [node, ...children.flatMap(flatten)];
}

function createSheetHarness(
    avoidanceMode = 'directional',
    form = false,
    duo = false,
    width = 982,
    platform = { OS: 'ios', isPad: false },
) {
    const state = [];
    let cursor = 0;
    const applied = [];
    const context = {
        directionsRoute: { advancedRouteSettings: { avoidanceMode } },
        directionsRouteSheetTrackingHandlers: {},
        insets: { bottom: 0 },
        mapPreferencesAreLoaded: true,
        directionsRouteIsLoading: false,
        handleDirectionsAdvancedSettingsApply: (settings) =>
            applied.push(settings),
        advancedRouteSettings: advancedSettings.normalizeAdvancedRouteSettings({
            avoidanceMode,
        }),
        searchMode: 'directions',
        searchSource: 'map',
        submittedSearchResults: [],
        setAdvancedRouteSettings: (settings) => {
            context.advancedRouteSettings = settings;
        },
    };
    const element = (type, props) =>
        typeof type === 'function' ? type(props) : { type, props };
    const mocks = {
        '../root/duo-device-context': { useDuoDevice: () => duo },
        './duo-bottom-sheet-layout': {
            getDuoPaneLayout: () =>
                width >= 620 ? { width: 400, left: 36, right: 546 } : null,
        },
        'react/jsx-runtime': { jsx: element, jsxs: element },
        react: {
            useEffect: () => {},
            useState: (initial) => {
                const index = cursor++;
                if (!(index in state)) state[index] = initial;
                return [
                    state[index],
                    (next) => {
                        state[index] =
                            typeof next === 'function'
                                ? next(state[index])
                                : next;
                    },
                ];
            },
        },
        'react-native': {
            Platform: platform,
            Pressable: 'Pressable',
            Switch: 'Switch',
            Text: 'Text',
            View: 'View',
            ScrollView: 'ScrollView',
            useWindowDimensions: () => ({ height: 844, width }),
        },
        '@gorhom/bottom-sheet': { BottomSheetScrollView: 'ScrollView' },
        '../design-system/icon': { Icon: 'Icon' },
        '../design-system/tokens': { dafSemanticColors: {} },
        '../design-system/primitives': {
            DafButton: 'Button',
            DafChip: 'Chip',
            DafIconButton: 'IconButton',
            DafTextInput: 'Input',
        },
        '../scorecard/scorecard-engine': {
            getAvoidableRouteCameraCount: () => 0,
        },
        './advanced-route-settings': advancedSettings,
        './directions': {
            DIRECTIONS_MODE_DIRECTIONS: 'directions',
            DIRECTIONS_ROUTE_FASTEST: 'direct',
            DIRECTIONS_ROUTE_PRIVATE: 'ideal',
            formatDirectionsDuration: (seconds) => `${seconds / 60} min`,
            formatDirectionsDistance: (meters) => `${meters} m`,
            formatDirectionsArrivalTime: () => '9:15 AM',
            formatDirectionsDurationDelta: () => '+1 min',
            formatDirectionsDistanceDelta: () => '+50 m',
            getDirectionsRouteOptions: (route) => route?.options ?? [],
            getSelectedDirectionsRouteKey: (route) =>
                route?.selectedRouteKey ?? 'ideal',
        },
        './map-screen-context': {
            useDirectionsRouteContext: () => context,
            useMapSearchContext: () => context,
        },
        './native-components': {
            NativeWindBottomSheetModal: 'Modal',
            NativeWindBottomSheetView: 'View',
            NativeWindBottomSheetScrollView: 'BottomSheetScrollView',
        },
        './use-bottom-sheet-presented-state': {
            useBottomSheetPresentedState: () => ({
                bottomSheetIsPresented: true,
            }),
        },
        'react-native-reanimated': {
            __esModule: true,
            default: { View: 'AnimatedView' },
        },
        './destination-category-pills': {},
        '@shared/mobile-ui/search/route-entry-fields': {
            RouteEntryFields: 'Fields',
        },
        './search-ui': { searchUi: {} },
        './layout-animations': {},
        './search-glass-shell': { SearchGlassShell: 'GlassShell' },
        './duo-rail-icons': { getDuoRailIcon: () => undefined },
    };
    mocks['./advanced-route-settings-controls'] = loadModule(
        '../advanced-route-settings-controls.js',
        mocks,
    );
    mocks['./route-option-card'] = loadModule('../route-option-card.js', mocks);
    mocks['./route-preview-card'] = loadModule(
        '../../../../../packages/mobile-ui/route-preview-card.js',
        mocks,
    );
    mocks['@shared/mobile-ui/route-preview'] = loadModule(
        '../../../../../packages/mobile-ui/route-preview.js',
        mocks,
    );
    const { DirectionsRouteSheet } = loadModule(
        '../directions-route-sheet.js',
        mocks,
    );
    const { MapSearchOverlay } = loadModule('../map-search-overlay.js', mocks);
    const render = () => {
        cursor = 0;
        return flatten(form ? MapSearchOverlay({}) : DirectionsRouteSheet());
    };
    const control = (id) =>
        render().find((node) => node.props.testID === id)?.props;
    control(
        form
            ? 'map-directions-map-advanced-settings-toggle'
            : 'directions-route-advanced-settings-toggle',
    ).onPress();
    return { control, context, applied, render };
}

test('Duo directions keep one working submit button inside the scrollable form', () => {
    for (const [duo, width] of [
        [false, 466],
        [true, 466],
        [true, 982],
    ]) {
        const { render, context } = createSheetHarness(
            'directional',
            true,
            duo,
            width,
        );
        let submitted = 0;
        context.directionsRouteCanSubmit = true;
        context.handleDirectionsSubmit = () => submitted++;
        const nodes = render();
        const submitButtons = nodes.filter(
            (node) => node.props.testID === 'map-directions-submit-button-map',
        );
        assert.equal(submitButtons.length, 1);
        const form = nodes.find((node) => node.type === 'ScrollView');
        assert.equal(
            flatten(form).includes(submitButtons[0]),
            duo && width >= 620,
        );
        submitButtons[0].props.onPress();
        assert.equal(submitted, 1);
        context.directionsRouteCanSubmit = false;
        assert.equal(
            render().find(
                (node) =>
                    node.props.testID === 'map-directions-submit-button-map',
            ).props.disabled,
            true,
        );
    }
});

test('route preview keeps its close action in the wide iPad or Duo pane', () => {
    for (const [os, isPad, duo, width, closeId] of [
        ['ios', false, false, 402, null],
        ['ios', true, false, 1024, 'tablet-route-choices-close-button'],
        ['android', false, true, 982, 'directions-route-back-button'],
        ['android', false, true, 466, null],
    ]) {
        const { control, context, render } = createSheetHarness(
            'directional',
            false,
            duo,
            width,
            { OS: os, isPad },
        );
        let closed = false;
        context.handleDirectionsModeDismiss = () => {
            closed = true;
        };
        const close = render().filter(
            (node) =>
                node.props.accessibilityLabel === 'Back from route choices',
        );
        assert.equal(close.length, closeId ? 1 : 0);
        if (closeId) {
            control(closeId).onPress();
            assert.equal(closed, true);
        }
    }
});

test('DAF route preview keeps camera details and acts on the selected route', () => {
    const { control, context } = createSheetHarness();
    const route = context.directionsRoute;
    route.options = [
        { routeKey: 'ideal', duration: 360, distance: 650, nodeCount: 0 },
        { routeKey: 'direct', duration: 300, distance: 600, nodeCount: 2 },
    ];
    const actions = [];
    context.handleDirectionsRouteSelect = (id) => {
        route.selectedRouteKey = id;
    };
    context.handleStartDriving = () =>
        actions.push(['start', route.selectedRouteKey]);
    context.handleRouteExportPress = () =>
        actions.push(['export', route.selectedRouteKey]);

    assert.equal(
        control('directions-route-option-ideal').accessibilityState.selected,
        true,
    );
    assert.equal(
        control('directions-route-option-ideal-camera-count').children,
        'No cameras',
    );
    assert.equal(
        control('directions-route-option-direct-camera-count').children,
        '2 cameras',
    );
    assert.equal(control('directions-route-export-button'), undefined);
    control('directions-route-option-direct').onPress();
    assert.equal(
        control('directions-route-option-direct').accessibilityLabel,
        'Fastest Route, 5 min, 600 m',
    );
    assert.equal(
        control('directions-route-option-direct').accessibilityState.selected,
        true,
    );
    assert.equal(
        control('directions-route-option-ideal-selected-badge'),
        undefined,
    );
    context.routeExportIsAvailable = true;
    control('directions-route-export-button').onPress();
    control('directions-route-start-driving-button').onPress();
    assert.deepEqual(actions, [
        ['export', 'direct'],
        ['start', 'direct'],
    ]);
    context.directionsRouteIsLoading = true;
    assert.equal(
        control('directions-route-start-driving-button').disabled,
        true,
    );
});

test('renders accessible shape choices and applies circular mode with the other settings', () => {
    const { control, context, applied } = createSheetHarness();
    const circular = control('directions-route-avoidance-circular');
    assert.equal(circular.accessibilityLabel, 'Circular radius');
    assert.equal(circular.accessibilityRole, 'radio');
    assert.equal(circular.accessibilityState.checked, false);
    assert.equal(
        control('directions-route-avoidance-directional').accessibilityState
            .checked,
        true,
    );
    circular.onPress();
    assert.equal(
        control('directions-route-avoidance-circular').accessibilityState
            .checked,
        true,
    );
    control('directions-route-advanced-settings-apply').onPress();
    assert.deepEqual(applied, [
        {
            allowAlprNearStartDestination: true,
            avoidBufferMeters: 50,
            avoidanceMode: 'circular',
        },
    ]);
    context.directionsRouteIsLoading = true;
    assert.equal(control('directions-route-avoidance-circular').disabled, true);
    assert.equal(
        control('directions-route-avoidance-circular').accessibilityState
            .disabled,
        true,
    );
});

test('restores circular selection when reopening a saved route', () => {
    const { control } = createSheetHarness('circular');
    assert.equal(
        control('directions-route-avoidance-circular').accessibilityState
            .checked,
        true,
    );
});

test('sends stored or explicit shape preferences through the actual directions API', async () => {
    const requests = [];
    const { getDirections } = loadModule(
        '../api.js',
        {
            '../../lib/crashlytics': { addCrashlyticsLog: () => {} },
            './advanced-route-settings': advancedSettings,
            './api-mocks': { mapApiMocksAreEnabled: () => false },
            './config': { buildApiURL: (path) => path },
            './directions': {
                normalizeDirectionsRouteResponse: (route) => route,
                normalizeDirectionsDebugFeatureCollection: (value) => value,
            },
            './geo': {},
            './place-details-cache': {},
            './place-formatters': {},
            './shared-map-preferences-sync': {
                getSharedMapPreferencesState: () => ({
                    advancedRouteSettings: { avoidanceMode: 'circular' },
                }),
            },
        },
        {
            fetch: async (_url, options) => {
                requests.push(JSON.parse(options.body));
                return {
                    ok: true,
                    json: async () => ({
                        ok: true,
                        result: {
                            route: {
                                coordinates: [
                                    [0, 0],
                                    [1, 1],
                                ],
                            },
                        },
                    }),
                };
            },
        },
    );
    const args = {
        start: { longitude: 0, latitude: 0 },
        end: { longitude: 1, latitude: 1 },
    };
    const stored = await getDirections(args);
    await getDirections({
        ...args,
        advancedRouteSettings: { avoidanceMode: 'directional' },
    });
    assert.deepEqual(
        requests.map((request) => request.avoidance_mode),
        ['circular', 'directional'],
    );
    assert.equal(stored.route.advancedRouteSettings.avoidanceMode, 'circular');
});

test('round trips circular mode through the map preference serializer', () => {
    const { getPersistableMapPreferences, parseStoredMapPreferences } =
        loadModule('../map-preferences.js', {
            '../map-location-mode-shared': {},
            './advanced-route-settings': advancedSettings,
            './config': {
                MAPBOX_STANDARD_STYLE_URL: 'standard',
                MAPBOX_STANDARD_LIGHT_PRESET_AUTO: 'auto',
            },
            './constants': { MAP_LAYER_STYLES: [] },
            './debug-overlays': {
                getDebugOverlayVisibilityWithDefaults: () => ({}),
                getDebugOverlayIsVisible: () => false,
            },
            './geo': { getStoredNumber: () => null },
        });
    const settings = {
        avoidanceMode: 'circular',
        avoidBufferMeters: 175,
        allowAlprNearStartDestination: false,
    };
    const serialized = JSON.stringify(
        getPersistableMapPreferences(...Array(12).fill(undefined), settings),
    );
    assert.deepEqual(
        advancedSettings.getStoredAdvancedRouteSettings(
            parseStoredMapPreferences(serialized),
        ),
        settings,
    );
});

test('changing only the mode starts a fresh request and discards the previous result', async () => {
    const requests = [];
    const published = [];
    const { useDirectionsRouteRequest } = loadModule(
        '../use-directions-route-request.js',
        {
            react: {
                useCallback: (callback) => callback,
                useRef: (current) => ({ current }),
            },
            'react-native': { Keyboard: { dismiss: () => {} } },
            './advanced-route-settings': advancedSettings,
            './analytics': {
                logMapDirectionsRequested: () => {},
                logMapDirectionsRouteLoaded: () => {},
            },
            './api': {
                getDirections: (args) =>
                    new Promise((resolve) => requests.push({ args, resolve })),
            },
            './directions': {
                getDirectionsRouteBounds: () => null,
                getDirectionsWaypointApiCoord: (waypoint) => waypoint,
                selectDirectionsRoute: (route) => route,
            },
        },
    );
    const { requestDirectionsRoute } = useDirectionsRouteRequest({
        isMountedRef: { current: true },
        setDirectionsRoute: (route) => published.push(route),
        setDirectionsRouteError: () => {},
        setDirectionsRouteIsLoading: () => {},
        setDirectionsSearchIsFocused: () => {},
    });
    const args = {
        startWaypoint: { longitude: 0, latitude: 0 },
        destinationWaypoint: { longitude: 1, latitude: 1 },
    };
    requestDirectionsRoute(args);
    requestDirectionsRoute({
        ...args,
        advancedRouteSettings: { avoidanceMode: 'circular' },
    });
    assert.deepEqual(
        requests.map(({ args }) => args.advancedRouteSettings.avoidanceMode),
        ['directional', 'circular'],
    );
    assert.equal(requests[0].args.signal.aborted, true);
    requests[1].resolve({ route: { mode: 'circular' } });
    await new Promise(setImmediate);
    requests[0].resolve({ route: { mode: 'directional' } });
    await new Promise(setImmediate);
    assert.equal(published.length, 1);
    assert.equal(published[0].mode, 'circular');
    assert.equal(published[0].advancedRouteSettings.avoidanceMode, 'circular');
});

test('form settings update before lookup and the first request uses all three options', () => {
    const { control, context, applied } = createSheetHarness(
        'directional',
        true,
    );
    const prefix = 'map-directions-map';
    assert.equal(control(`${prefix}-advanced-settings-apply`), undefined);
    control(`${prefix}-avoidance-circular`).onPress();
    control(`${prefix}-allow-alpr-switch`).onValueChange(false);
    control(`${prefix}-avoid-distance-input`).onChangeText('275m');
    assert.equal(control(`${prefix}-avoid-distance-input`).value, '275');
    const expected = {
        allowAlprNearStartDestination: false,
        avoidanceMode: 'circular',
        avoidBufferMeters: 275,
    };
    assert.deepEqual(context.advancedRouteSettings, expected);
    assert.deepEqual(applied, []);
    const requests = [];
    const { useDirectionsRouteRequest } = loadModule(
        '../use-directions-route-request.js',
        {
            react: {
                useCallback: (fn) => fn,
                useRef: (current) => ({ current }),
            },
            'react-native': { Keyboard: { dismiss() {} } },
            './advanced-route-settings': advancedSettings,
            './analytics': { logMapDirectionsRequested() {} },
            './api': {
                getDirections: (args) => {
                    requests.push(args);
                    return new Promise(() => {});
                },
            },
            './directions': { getDirectionsWaypointApiCoord: (value) => value },
        },
    );
    const { requestDirectionsRoute } = useDirectionsRouteRequest({
        advancedRouteSettings: context.advancedRouteSettings,
        setDirectionsRouteError() {},
        setDirectionsRouteIsLoading() {},
        setDirectionsSearchIsFocused() {},
    });
    requestDirectionsRoute({
        startWaypoint: { latitude: 41, longitude: -87 },
        destinationWaypoint: { latitude: 42, longitude: -87 },
    });
    assert.deepEqual(requests[0].advancedRouteSettings, expected);
    control(`${prefix}-avoid-distance-increase`).onPress();
    assert.equal(context.advancedRouteSettings.avoidBufferMeters, 300);
    control(`${prefix}-avoid-distance-input`).onChangeText('9999');
    assert.equal(context.advancedRouteSettings.avoidBufferMeters, 1000);
    control(`${prefix}-avoid-distance-input`).onChangeText('');
    assert.equal(context.advancedRouteSettings.avoidBufferMeters, 25);
});
