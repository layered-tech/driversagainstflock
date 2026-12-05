import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createHookHarness, loadTourModule } from './tour-test-helpers.mjs';

const placeAutocompleteSource = readFileSync(
    new URL(
        '../../../../../packages/places/use-place-autocomplete.js',
        import.meta.url,
    ),
    'utf8',
);
const voiceSearchSource = readFileSync(
    new URL('../use-voice-search.js', import.meta.url),
    'utf8',
);

test('debounces autocomplete requests while a search value is changing', () => {
    assert.match(
        placeAutocompleteSource,
        /PLACE_AUTOCOMPLETE_DEBOUNCE_MS = 250/,
    );
    assert.match(
        placeAutocompleteSource,
        /const debounceTimeout = setTimeout\([\s\S]*?searchPlaces\([\s\S]*?PLACE_AUTOCOMPLETE_DEBOUNCE_MS/,
    );
    assert.match(placeAutocompleteSource, /clearTimeout\(debounceTimeout\)/);
});

test('waits for final voice transcription before changing autocomplete input', () => {
    assert.match(
        voiceSearchSource,
        /const resultIsFinal =[\s\S]*?event\?\.isFinal \?\? event\?\.results\?\.\[0\]\?\.isFinal;[\s\S]*?if \(!transcript \|\| resultIsFinal === false\) \{\s+return;\s+\}[\s\S]*?handleSearchChange\(transcript\);/,
    );
});

test('a late autocomplete response cannot replace a newer empty result or reopen dismissed search', async (t) => {
    const hooks = createHookHarness();
    const requests = [];
    const services = {
        getPlaceSearchOrigin: () => null,
        getPlaceSearchLocationBias: () => null,
        getPlaceSearchLocationBiasKey: () => '',
        createPlaceSearchSessionToken: () => 'test-session',
        searchPlaces: ({ signal }) =>
            new Promise((resolve) => requests.push({ signal, resolve })),
    };
    const { usePlaceAutocomplete } = loadTourModule(
        new URL(
            '../../../../../packages/places/use-place-autocomplete.js',
            import.meta.url,
        ),
        {
            react: hooks.react,
            './search-formatters.js': { PLACE_SEARCH_MIN_QUERY_LENGTH: 2 },
        },
    );
    const props = {
        isMountedRef: { current: true },
        searchIsFocused: true,
        searchValue: 'Park',
    };
    const render = () =>
        hooks.render(() => usePlaceAutocomplete(props, services));
    t.mock.timers.enable({ apis: ['setTimeout'] });
    render();
    t.mock.timers.tick(250);
    props.searchValue = 'Parkland';
    render();
    t.mock.timers.tick(250);
    assert.equal(requests[0].signal.aborted, true);
    requests[1].resolve([]);
    await new Promise(setImmediate);
    requests[0].resolve([{ id: 'stale' }]);
    await new Promise(setImmediate);
    assert.deepEqual(render().searchResults, []);
    assert.equal(render().searchIsLoading, false);
    props.searchValue = 'Junction';
    render();
    t.mock.timers.tick(250);
    props.searchIsFocused = false;
    render();
    assert.equal(requests[2].signal.aborted, true);
    requests[2].resolve([{ id: 'dismissed' }]);
    await new Promise(setImmediate);
    assert.deepEqual(render().searchResults, []);
    hooks.cleanup();
});
