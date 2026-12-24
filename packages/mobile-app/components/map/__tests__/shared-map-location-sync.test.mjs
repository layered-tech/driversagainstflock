import { resolveTestModule } from './resolve-test-module.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const transformModulesCommonJs = require('@babel/plugin-transform-modules-commonjs');

function loadStore(product) {
    const modules = new Map();
    function load(url) {
        if (url.pathname.endsWith('.json')) {
            return JSON.parse(readFileSync(url, 'utf8'));
        }
        if (modules.has(url.href)) {
            return modules.get(url.href).exports;
        }
        const module = { exports: {} };
        modules.set(url.href, module);
        const source = transformSync(readFileSync(url, 'utf8'), {
            babelrc: false,
            configFile: false,
            plugins: [transformModulesCommonJs],
        }).code;
        new Function('require', 'module', 'exports', source)(
            (specifier) =>
                product && specifier === '@shared/mobile-app/product'
                    ? product
                    : load(resolveTestModule(specifier, url)),
            module,
            module.exports,
        );
        return module.exports;
    }
    return load(new URL('../shared-map-preferences-sync.js', import.meta.url));
}

const fix = { latitude: 30, longitude: -97, recordedAt: 1000 };
const matchedFix = {
    ...fix,
    roadMatch: {
        isOffRoad: false,
        roadContext: { primaryText: 'Congress Avenue' },
        speedLimit: { speedLimitMph: 35 },
    },
};

test('settings consumers do not reprocess unchanged preferences on GPS or compass updates', () => {
    const store = loadStore();
    const settingsUpdates = [];
    const locationUpdates = [];
    const removeSettingsListener = store.addSharedMapSettingsStateListener(
        (preferences) => settingsUpdates.push(preferences),
    );
    store.addSharedMapPreferencesStateListener(() => {
        locationUpdates.push(store.getSharedMapUserLocation());
    });

    store.setSharedMapPreferencesState({ mapPreferencesAreLoaded: true });

    for (let index = 1; index <= 10; index += 1) {
        store.setSharedMapUserLocation({ ...fix, recordedAt: index * 1000 });
    }

    const latestLocation = store.getSharedMapUserLocation();
    store.setSharedMapUserLocation({
        ...latestLocation,
        compassHeading: 90,
        compassHeadingRecordedAt: 11000,
    });

    assert.equal(settingsUpdates.length, 1);
    assert.equal(locationUpdates.length, 12);
    store.setSharedMapPreferencesState({ mapTrafficEnabled: true });
    assert.equal(settingsUpdates.length, 2);
    assert.equal(settingsUpdates.at(-1).mapTrafficEnabled, true);
    assert.equal(settingsUpdates.at(-1).userLocation.compassHeading, 90);

    store.setSharedMapPreferencesState({
        advancedRouteSettings: {
            ...store.getSharedMapPreferencesState().advancedRouteSettings,
        },
    });
    assert.equal(settingsUpdates.length, 2);
    removeSettingsListener();
    store.setSharedMapPreferencesState({ mapTrafficEnabled: false });
    assert.equal(settingsUpdates.length, 2);
});

test('a delayed surface cannot replace a newer road match with an older GPS fix', () => {
    const store = loadStore();
    store.setSharedMapPreferencesState({ userLocation: matchedFix });
    store.setSharedMapPreferencesState({
        mapTrafficEnabled: true,
        userLocation: { ...fix, recordedAt: 900 },
    });

    assert.deepEqual(
        store.getSharedMapPreferencesState().userLocation,
        matchedFix,
    );
    assert.equal(store.getSharedMapPreferencesState().mapTrafficEnabled, true);
});

test('car-only location and same-fix road enrichment publish without a phone render', () => {
    const store = loadStore();
    const phone = [];
    const car = [];
    const removePhone = store.addSharedMapPreferencesStateListener(() => {
        phone.push(store.getSharedMapUserLocation());
    });
    store.addSharedMapPreferencesStateListener(() => {
        car.push(store.getSharedMapUserLocation());
    });

    store.setSharedMapUserLocation(fix);
    store.setSharedMapUserLocation(matchedFix);
    assert.deepEqual(phone, [fix, matchedFix]);
    assert.deepEqual(car, phone);
    removePhone();

    const nextRoad = {
        ...matchedFix,
        recordedAt: 2000,
        roadMatch: {
            ...matchedFix.roadMatch,
            roadContext: { primaryText: 'First Street' },
            speedLimit: { speedLimitMph: 25 },
        },
    };
    store.setSharedMapUserLocation(nextRoad);
    store.setSharedMapUserLocation((current) => current ?? fix);
    assert.equal(car.at(-1), nextRoad);
    assert.equal(car.length, 3);
    assert.equal(phone.length, 2);
});

test('newer off-road fixes clear road data rather than preserving an obsolete limit', () => {
    const store = loadStore();
    store.setSharedMapUserLocation(matchedFix);
    const offRoad = {
        ...fix,
        recordedAt: 2000,
        roadMatch: { isOffRoad: true, speedLimit: null, roadContext: null },
    };
    store.setSharedMapUserLocation(offRoad);
    assert.equal(store.getSharedMapUserLocation(), offRoad);
});

test('every map surface subscribes directly and never echoes rendered locations', () => {
    const source = readFileSync(
        new URL('../use-map-preferences-state.js', import.meta.url),
        'utf8',
    );
    assert.match(
        source,
        /useSyncExternalStore\(\s*addSharedMapPreferencesStateListener,\s*getSharedMapUserLocation,\s*getSharedMapUserLocation/,
    );
    assert.match(
        source,
        /addSharedMapSettingsStateListener\(applySharedMapPreferences\)/,
    );
    const publication = source.match(
        /setSharedMapPreferencesState\(\{[\s\S]*?\}\);/,
    );
    assert.ok(publication);
    assert.doesNotMatch(publication[0], /userLocation/);
    assert.doesNotMatch(source, /setUserLocation\(preferences\.userLocation/);
    assert.match(
        source,
        /setUserLocation\(\s*\(currentLocation\) =>\s*currentLocation \?\? storedUserLocation/,
    );
});

test('legacy preferences cannot restore Navigator camera layers on shared surfaces', () => {
    const store = loadStore({ slug: 'navigator' });
    const preferences = {
        surveillanceMarkersVisible: true,
        markerClustersEnabled: true,
        cameraConesVisible: true,
        preferPrivateRoutes: true,
    };
    store.setSharedMapPreferencesState({
        ...preferences,
        mapTrafficEnabled: true,
    });
    const state = store.getSharedMapPreferencesState();
    for (const key of Object.keys(preferences)) assert.equal(state[key], false);
    assert.equal(state.mapTrafficEnabled, true);
});
