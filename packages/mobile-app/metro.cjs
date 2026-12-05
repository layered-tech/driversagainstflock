const path = require('node:path');
const { withNativeWind } = require('nativewind/metro');
const { getDefaultConfig } = require('expo/metro-config');

module.exports = function mobileMetro(projectRoot, overrides = {}) {
    const config = getDefaultConfig(projectRoot);
    config.cacheVersion += path.basename(path.dirname(projectRoot));
    config.resolver = {
        ...(config.resolver ?? {}),
        resolveRequest(context, name, platform) {
            const target = overrides[name];
            if (target)
                return {
                    type: 'sourceFile',
                    filePath: path.resolve(projectRoot, target),
                };
            return context.resolveRequest(context, name, platform);
        },
        assetExts: [...new Set([...(config.resolver?.assetExts ?? []), 'glb'])],
    };

    return withNativeWind(config, { input: './global.css' });
};
