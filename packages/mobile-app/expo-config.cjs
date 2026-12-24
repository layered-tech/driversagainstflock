const nativeFirebasePlugins = [
    '@react-native-firebase/app',
    './plugins/withFirebaseSceneBootstrap',
    '@react-native-firebase/crashlytics',
    './plugins/withCrashlyticsNativeSymbols',
    [
        '@react-native-firebase/analytics',
        {
            ios: {
                withoutAdIdSupport: true,
            },
        },
    ],
];

function createAppConfig({
    product,
    name,
    applicationId,
    environment,
    version,
    icon,
    iosIcon,
    androidAdaptiveIcon,
    splashImage,
    splashBackground,
    androidGoogleServicesFile,
    iosGoogleServicesFile,
    projectId,
    enableCarPlay = false,
    androidOnly = false,
    appPlugins = [],
}) {
    const autoPlayIconFont = androidOnly
        ? '../../../packages/mobile-app/assets/auto-play/lucide.ttf'
        : './assets/auto-play/lucide.ttf';

    return {
        name,
        slug: product.slug,
        scheme: product.scheme,
        version,
        orientation: 'default',
        icon,
        userInterfaceStyle: 'automatic',
        splash: {
            image: splashImage,
            resizeMode: 'contain',
            backgroundColor: splashBackground,
        },
        ...(androidOnly
            ? { platforms: ['android'] }
            : {
                  ios: {
                      supportsTablet: true,
                      infoPlist: {
                          ITSAppUsesNonExemptEncryption: false,
                          NSPhotoLibraryUsageDescription:
                              'Drivers Against Flock uses file storage to download and cache road-corridor data for navigation. The file-storage library includes photo library support, but the app does not access or upload your photos.',
                          MGLMapboxMetricsEnabledSettingShownInApp: true,
                          // CarPlay voice capture and navigation voice prompts must keep
                          // running while the phone is locked. 'fetch' and 'location' are
                          // appended by the expo-task-manager and expo-location plugins.
                          UIBackgroundModes: ['audio'],
                      },
                      bundleIdentifier: applicationId,
                      googleServicesFile: iosGoogleServicesFile,
                      icon: iosIcon,
                  },
              }),
        android: {
            adaptiveIcon: androidAdaptiveIcon,
            icon,
            permissions: [
                'android.permission.ACCESS_COARSE_LOCATION',
                'android.permission.ACCESS_FINE_LOCATION',
                'android.permission.RECEIVE_BOOT_COMPLETED',
            ],
            package: applicationId,
            googleServicesFile: androidGoogleServicesFile,
        },
        web: {
            favicon: icon,
        },
        plugins: [
            ['expo-notifications', { defaultChannel: 'area-changes' }],
            './plugins/withCocoaPodsHttp1',
            './plugins/withUniqueCocoaPodsUuids',
            './plugins/withExpoSdk58Compat',
            './plugins/withDuoMapToolbar',
            './plugins/withGradleJvmMemory',
            './plugins/withCanonicalReactNativeWorkletsPath',
            './plugins/withAndroidAuto',
            './plugins/withWatchHandoffScheme',
            ...(!androidOnly ? ['./plugins/withAppleWatch'] : []),
            // Injects the React Native Firebase compatibility shims required by `useFrameworks: "dynamic"`
            // (below). No-op under static linking. See the plugin for details.
            './plugins/withDynamicFrameworksCompat',
            ...(enableCarPlay ? ['./plugins/withCarPlayAutoPlay'] : []),
            [
                'expo-build-properties',
                {
                    android: {
                        // Match the Kotlin plugin selected by AGP 9.2.1.
                        kotlinVersion: '2.2.10',
                        // Auto Play instantiates its Nitro implementations through JNI class names.
                        extraProguardRules:
                            '-keep class com.margelo.nitro.swe.iternio.reactnativeautoplay.Hybrid* { *; }',
                    },
                    ios: {
                        // ExpoUI uses Fabric headers absent from the prebuilt React framework.
                        buildReactNativeFromSource: true,
                        // Keep React Native Firebase compatible with dynamic frameworks. Its static xcframeworks
                        // remain static within this setup through the Podfile compatibility shims below.
                        useFrameworks: 'dynamic',
                        extraPods: [
                            {
                                name: 'GoogleUtilities',
                                modular_headers: true,
                            },
                        ],
                    },
                },
            ],
            'expo-router',
            'expo-system-ui',
            'expo-status-bar',
            [
                'expo-font',
                {
                    android: {
                        fonts: [
                            {
                                fontDefinitions: [
                                    {
                                        path: autoPlayIconFont,
                                        weight: 400,
                                    },
                                ],
                                fontFamily: 'lucide',
                            },
                        ],
                    },
                    ios: {
                        fonts: [autoPlayIconFont],
                    },
                },
            ],
            [
                'expo-navigation-bar',
                {
                    style: 'auto',
                    enforceContrast: false,
                },
            ],
            'expo-web-browser',
            './plugins/withCameraViewConeAsset',
            [
                'expo-secure-store',
                {
                    configureAndroidBackup: true,
                },
            ],
            [
                'expo-speech-recognition',
                {
                    microphonePermission:
                        'Allow $(PRODUCT_NAME) to use your microphone for voice search.',
                    speechRecognitionPermission:
                        'Allow $(PRODUCT_NAME) to turn speech into location search text.',
                },
            ],
            [
                '@rnmapbox/maps',
                {
                    RNMapboxMapsVersion: '11.24.1',
                },
            ],
            './plugins/withMapboxImageScale',
            './plugins/withLocationChannelName',
            './plugins/withAndroidLocationSpeed',
            [
                'expo-location',
                {
                    isAndroidBackgroundLocationEnabled: false,
                    isAndroidForegroundServiceEnabled: true,
                    isIosBackgroundLocationEnabled: true,
                    locationAlwaysAndWhenInUsePermission:
                        'Allow $(PRODUCT_NAME) to keep matching your location while navigation is in the background.',
                    locationAlwaysPermission:
                        'Allow $(PRODUCT_NAME) to keep matching your location while navigation is in the background.',
                    locationWhenInUsePermission:
                        'Allow $(PRODUCT_NAME) to use your precise location so the map can show where you are.',
                },
            ],
            ...nativeFirebasePlugins,
            ...appPlugins,
            [
                'expo-dev-client',
                {
                    showMenuAtLaunch: false,
                    skipOnboarding: true,
                    toolsButton: false,
                },
            ],
        ].map((plugin) =>
            androidOnly &&
            typeof plugin === 'string' &&
            plugin.startsWith('./plugins/')
                ? require.resolve(plugin)
                : plugin,
        ),
        extra: {
            router: {
                origin: false,
            },
            eas: {
                projectId,
            },
            environment,
        },
        owner: 'jikon',
    };
}

module.exports = { createAppConfig };
