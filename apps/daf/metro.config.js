const { withNativeWind } = require('nativewind/metro');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver = {
    ...(config.resolver ?? {}),
    assetExts: [...new Set([...(config.resolver?.assetExts ?? []), 'glb'])],
};

module.exports = withNativeWind(config, { input: './global.css' });
