const { AndroidConfig, withStringsXml } = require('expo/config-plugins');

module.exports = function withWatchHandoffScheme(config) {
    return withStringsXml(config, (mod) => {
        mod.modResults = AndroidConfig.Strings.setStringItem(
            [
                {
                    $: {
                        name: 'watch_companion_scheme',
                        translatable: 'false',
                    },
                    _: config.scheme,
                },
            ],
            mod.modResults,
        );
        return mod;
    });
};
