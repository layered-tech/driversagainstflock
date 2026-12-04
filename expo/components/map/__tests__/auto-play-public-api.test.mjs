import { createCarPlayPlatform } from '../../../packages/automotive/carplay-platform.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { createAutoPlaySearchCallbackState } from '../../auto-play-template-state.js';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const commonJs = require.resolve('@babel/plugin-transform-modules-commonjs');
const packageRoot = process.env.AUTO_PLAY_PACKAGE_ROOT
    ? resolve(process.env.AUTO_PLAY_PACKAGE_ROOT)
    : new URL(
          '../../../node_modules/@iternio/react-native-auto-play/',
          import.meta.url,
      ).pathname;

test('the public map API uses the upstream stop method without a reason', () => {
    const calls = [];
    const source = readFileSync(
        resolve(packageRoot, 'lib/templates/MapTemplate.js'),
        'utf8',
    );
    const { code } = transformSync(source, {
        babelrc: false,
        configFile: false,
        plugins: [commonJs],
    });
    const context = vm.createContext({
        exports: {},
        require(name) {
            if (name === 'react-native-nitro-modules') {
                return {
                    NitroModules: {
                        createHybridObject: () => ({
                            stopNavigation: (...args) => calls.push(args),
                        }),
                    },
                };
            }
            return { Template: class {} };
        },
    });
    vm.runInContext(code, context);
    const { MapTemplate, NavigationStopReason } = context.exports;
    const template = Object.create(MapTemplate.prototype);
    template.id = 'test-map';
    assert.equal(NavigationStopReason, undefined);
    template.stopNavigation();
    assert.deepEqual(calls, [['test-map']]);
});

test('Dashboard setup works with the upstream void-returning setButtons method', () => {
    let buttons;
    const actions = [];
    const adapter = createCarPlayPlatform({ MapSurface() {}, DashboardSurface() {} });
    adapter.registerPlatformListeners({
        autoPlayModule: {
            CarPlayDashboard: {
                setComponent() {}, addListener() {},
                setButtons(value) { buttons = value; },
            },
            ErrorUtil: {},
            HybridAutoPlay: { addListenerRenderState() {} },
        },
        getPrimaryLocations: () => ({}),
        makeGlyphImage: (name) => name,
        onDashboardAction: (action) => actions.push(action),
        onSessionRenderState() {}, onVoiceNavigation() {},
    });
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].launchHeadUnitScene, true);
    assert.equal(buttons[0].titleVariants[0], 'Search');
    buttons[0].onPress();
    assert.deepEqual(actions, ['search']);
});

test('typing requests autocomplete and clearing text restores saved places', () => {
    const source = readFileSync(
        new URL('../../auto-play.js', import.meta.url),
        'utf8',
    );
    const callback = source.match(
        /onSearchTextChanged: (\(searchText\) => \{[\s\S]*?\n\s*\}),/,
    )[1];
    const template = {};
    const initialResults = { type: 'default', items: [] };
    const calls = [];
    const queries = [];
    let initialResultsRefreshed = 0;
    const handler = vm.runInNewContext(`(${callback})`, {
        autoPlayPlatform: {},
        cancelAutoPlaySearchWork() {},
        emptyResults: initialResults,
        initialVoiceSearchIsPending: false,
        refreshInitialResults() {
            initialResultsRefreshed += 1;
        },
        ownsSearchField: () => true,
        preservesResults: false,
        displayedSavedLocations: undefined,
        savedLocationWasSelected: false,
        searchWasSubmitted: false,
        searchCallbackState: createAutoPlaySearchCallbackState(),
        searchTextValue: '',
        PLACE_SEARCH_MIN_QUERY_LENGTH: 2,
        placeSearch: { change: (query) => queries.push(query), cancel() {} },
        template,
        updateSearchTemplateSection: (...args) => calls.push(args),
    });
    handler('Austin');
    assert.deepEqual(queries, ['Austin']);
    assert.deepEqual(calls, []);
    handler('');
    assert.equal(initialResultsRefreshed, 1);
});
