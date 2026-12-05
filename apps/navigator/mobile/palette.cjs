const {
    color,
} = require('../../../design/navigator/ds/designsystem_c71fad/tokens.json');

const tokens = Object.fromEntries(
    color.tokens.map(({ name, value }) => [name, value]),
);
function resolve(name, mode = 'light') {
    const value = tokens[name];
    const themed = typeof value === 'object' ? value[mode] : value;
    const alias = /^var\(--([\w-]+)\)$/.exec(themed);
    return alias ? resolve(alias[1], mode) : themed;
}

module.exports = {
    darkGlassStrong: resolve('surface-glass-2', 'dark'),
    darkGlass: resolve('surface-glass', 'dark'),
    lightGlassBorder: resolve('border-glass', 'light'),
    lightTextTertiary: resolve('text-tertiary', 'light'),
    darkInactiveRoute: resolve('route-inactive', 'dark'),
    dayBar: resolve('surface-page'),
    green050: resolve('green-050'),
    green100: resolve('green-100'),
    green200: resolve('green-200'),
    green300: resolve('green-300'),
    green400: resolve('green-400'),
    green500: resolve('green-500'),
    green600: resolve('green-600'),
    green700: resolve('green-700'),
    green800: resolve('green-800'),
    green900: resolve('green-900'),
    ink950: resolve('ink-950'),
    ink900: resolve('ink-900'),
    ink850: resolve('ink-850'),
    ink800: resolve('ink-800'),
    ink700: resolve('ink-700'),
    ink600: resolve('ink-600'),
    ink500: resolve('ink-500'),
    ink400: resolve('ink-400'),
    ink300: resolve('ink-300'),
    ink200: resolve('ink-200'),
    ink100: resolve('ink-100'),
    ink075: resolve('ink-075'),
    ink050: resolve('ink-050'),
    azure500: resolve('azure-500'),
    azure600: resolve('azure-600'),
    azure100: resolve('azure-100'),
    alert500: resolve('alert-500'),
    alert600: resolve('alert-600'),
    alert100: resolve('alert-100'),
    amber500: resolve('amber-500'),
    amber600: resolve('amber-600'),
    amber100: resolve('amber-100'),
    violet500: resolve('violet-500'),
    violet600: resolve('violet-600'),
    lightMapLand: resolve('map-land'),
    lightMapLandAlt: resolve('map-land-alt'),
    lightMapPark: resolve('map-park'),
    lightMapWater: resolve('map-water'),
    lightMapRoadMinor: resolve('map-road-minor'),
    lightTextSecondary: resolve('text-secondary'),
    lightBorderStrong: resolve('border-strong'),
    lightMarkerPlace: resolve('marker-place'),
    darkMapLand: resolve('map-land', 'dark'),
    darkMapLandAlt: resolve('map-land-alt', 'dark'),
    darkMapPark: resolve('map-park', 'dark'),
    darkMapWater: resolve('map-water', 'dark'),
    darkMapRoad: resolve('map-road', 'dark'),
    darkMapRoadMinor: resolve('map-road-minor', 'dark'),
    darkMapInk: resolve('map-ink', 'dark'),
    puckStroke: resolve('green-700'),
    nightBar: resolve('surface-page', 'dark'),
    locationBlue: resolve('azure-500'),
};
