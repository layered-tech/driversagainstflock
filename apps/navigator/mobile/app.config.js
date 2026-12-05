const { createAppConfig } = require('@shared/mobile-app/expo-config.cjs');
const product = require('./product.json');

module.exports = createAppConfig({
    product,
    name: product.name,
    applicationId: product.androidPackage,
    version: require('./package.json').version,
    environment: process.env.APP_ENV || 'development',
    icon: './assets/icon.png',
    androidAdaptiveIcon: {
        backgroundColor: '#eef4f0',
        foregroundImage: './assets/navigation-mark.png',
        monochromeImage: './assets/navigation-mark.png',
    },
    splashImage: './assets/navigation-mark.png',
    splashBackground: '#eef4f0',
    androidGoogleServicesFile: './google-services.json',
    projectId: process.env.NAVIGATOR_EAS_PROJECT_ID,
    androidOnly: true,
    appPlugins: [require.resolve('./withNavigatorPuck.cjs')],
});
