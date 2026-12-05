const { createAppConfig } = require('@shared/mobile-app/expo-config.cjs');
const product = require('./product.json');

const IS_PRODUCTION = process.env.APP_ENV === 'production';
const IS_STAGING = process.env.APP_ENV === 'staging';
const IS_E2E = process.env.APP_ENV === 'e2e';
const IS_DEV = !IS_PRODUCTION && !IS_STAGING && !IS_E2E;
const ENABLE_CARPLAY = ['1', 'true', 'yes'].includes(
    String(process.env.ENABLE_CARPLAY || '').toLowerCase(),
);

const environment = IS_E2E
    ? 'e2e'
    : IS_DEV
      ? 'development'
      : IS_STAGING
        ? 'staging'
        : 'production';
const name = IS_E2E
    ? `E2E | ${product.name}`
    : IS_DEV
      ? `Dev | ${product.name}`
      : IS_STAGING
        ? `Staging | ${product.name}`
        : product.name;

const applicationId =
    IS_DEV || IS_E2E ? product.developmentPackage : product.androidPackage;
const productionIcon = './assets/images/app-logo.png';
const stagingIcon = './assets/images/logos/staging-ios-icon-default.png';
const icon = IS_STAGING ? stagingIcon : productionIcon;
const iosIcon = IS_STAGING
    ? {
          dark: './assets/images/logos/staging-ios-icon-dark.png',
          light: stagingIcon,
          tinted: './assets/images/logos/staging-ios-icon-monochrome.png',
      }
    : {
          dark: './assets/images/logos/ios-icon-dark.png',
          light: './assets/images/logos/ios-icon-default.png',
          tinted: './assets/images/logos/ios-icon-monochrome.png',
      };
const androidAdaptiveIcon = IS_STAGING
    ? {
          backgroundColor: '#FF6200',
          foregroundImage: stagingIcon,
      }
    : {
          backgroundColor: '#E6F4FE',
          foregroundImage: './assets/images/logos/android-icon-foreground.png',
          backgroundImage: './assets/images/logos/android-icon-background.png',
          monochromeImage: './assets/images/logos/android-icon-monochrome.png',
      };

module.exports = createAppConfig({
    product,
    name,
    applicationId,
    environment,
    icon,
    iosIcon,
    androidAdaptiveIcon,
    version: require('./package.json').version,
    splashImage: './assets/images/splash-icon.png',
    splashBackground: '#ffffff',
    androidGoogleServicesFile:
        process.env.FIREBASE_ANDROID_GOOGLE_SERVICES_FILE ||
        './firebase-android-config.json',
    iosGoogleServicesFile:
        process.env.FIREBASE_IOS_GOOGLE_SERVICES_FILE ||
        (IS_DEV || IS_E2E
            ? './firebase-ios-development-config.plist'
            : './firebase-ios-production-config.plist'),
    projectId: '213a980a-473d-4493-9d6f-5a9bd3abae14',
    enableCarPlay: ENABLE_CARPLAY,
});
