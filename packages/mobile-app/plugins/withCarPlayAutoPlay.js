const { createRequire } = require('module');
const { readFile, writeFile } = require('node:fs/promises');
const { dirname, join } = require('node:path');
const {
    carPlayInstrumentClusterEnabled: instrumentClusterEnabled,
} = require('../car-display-config');

function requireConfigPlugins() {
    try {
        return require('expo/config-plugins');
    } catch {
        return createRequire(`${process.cwd()}/package.json`)(
            'expo/config-plugins',
        );
    }
}

const {
    createRunOncePlugin,
    withAppDelegate,
    withDangerousMod,
    withEntitlementsPlist,
    withInfoPlist,
} = requireConfigPlugins();

const PLUGIN_NAME = 'with-carplay-auto-play';
const PLUGIN_VERSION = '1.0.0';

const SCENE_MANIFEST = {
    CPSupportsDashboardNavigationScene: true,
    CPSupportsInstrumentClusterNavigationScene: instrumentClusterEnabled,
    UIApplicationSupportsMultipleScenes: true,
    UISceneConfigurations: {
        CPTemplateApplicationDashboardSceneSessionRoleApplication: [
            {
                UISceneClassName: 'CPTemplateApplicationDashboardScene',
                UISceneConfigurationName: 'CarPlayDashboard',
                UISceneDelegateClassName: 'DashboardSceneDelegate',
            },
        ],
        CPTemplateApplicationInstrumentClusterSceneSessionRoleApplication: [
            {
                UISceneClassName: 'CPTemplateApplicationInstrumentClusterScene',
                UISceneConfigurationName: 'CarPlayCluster',
                UISceneDelegateClassName: 'ClusterSceneDelegate',
            },
        ],
        CPTemplateApplicationSceneSessionRoleApplication: [
            {
                UISceneClassName: 'CPTemplateApplicationScene',
                UISceneConfigurationName: 'CarPlayHeadUnit',
                UISceneDelegateClassName: 'HeadUnitSceneDelegate',
            },
        ],
        UIWindowSceneSessionRoleApplication: [
            {
                UISceneClassName: 'UIWindowScene',
                UISceneConfigurationName: 'WindowApplication',
                UISceneDelegateClassName: 'WindowApplicationSceneDelegate',
            },
        ],
    },
};

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeSceneConfigurationEntries(existingEntries, requiredEntries) {
    const mergedEntries = Array.isArray(existingEntries)
        ? existingEntries.map((entry) =>
              isPlainObject(entry) ? { ...entry } : entry,
          )
        : [];

    requiredEntries.forEach((requiredEntry) => {
        const configurationName = requiredEntry.UISceneConfigurationName;
        const existingIndex = mergedEntries.findIndex(
            (entry) =>
                isPlainObject(entry) &&
                entry.UISceneConfigurationName === configurationName,
        );

        if (existingIndex === -1) {
            mergedEntries.push({ ...requiredEntry });
            return;
        }

        mergedEntries[existingIndex] = {
            ...mergedEntries[existingIndex],
            ...requiredEntry,
        };
    });

    return mergedEntries;
}

function mergePhoneSceneConfiguration(existingEntries, phone) {
    const entries = Array.isArray(existingEntries) ? existingEntries : [];
    const expoDelegateNames = [
        '$(PRODUCT_MODULE_NAME).SceneDelegate',
        'SceneDelegate',
        'DAFWindowApplicationSceneDelegate',
        phone.UISceneDelegateClassName,
    ];
    const expoDefault = entries.find(
        (entry) =>
            entry?.UISceneConfigurationName === 'Default Configuration' &&
            expoDelegateNames.includes(entry.UISceneDelegateClassName),
    );
    if (!expoDefault) {
        return mergeSceneConfigurationEntries(entries, [phone]);
    }

    // Earlier prebuilds appended WindowApplication beside Expo's phone scene.
    const withoutLegacyPhone = entries.filter(
        (entry) =>
            entry?.UISceneConfigurationName !==
                phone.UISceneConfigurationName ||
            !expoDelegateNames.includes(entry.UISceneDelegateClassName),
    );
    return mergeSceneConfigurationEntries(withoutLegacyPhone, [
        {
            ...phone,
            UISceneConfigurationName: expoDefault.UISceneConfigurationName,
        },
    ]);
}

function mergeCarPlaySceneManifest(existingManifest) {
    const manifest = isPlainObject(existingManifest) ? existingManifest : {};
    const existingConfigurations = isPlainObject(manifest.UISceneConfigurations)
        ? manifest.UISceneConfigurations
        : {};
    const requiredConfigurations = SCENE_MANIFEST.UISceneConfigurations;
    const mergedConfigurations = { ...existingConfigurations };

    Object.entries(requiredConfigurations).forEach(([role, entries]) => {
        mergedConfigurations[role] =
            role === 'UIWindowSceneSessionRoleApplication'
                ? mergePhoneSceneConfiguration(
                      existingConfigurations[role],
                      entries[0],
                  )
                : mergeSceneConfigurationEntries(
                      existingConfigurations[role],
                      entries,
                  );
    });

    if (!instrumentClusterEnabled) {
        delete mergedConfigurations.CPTemplateApplicationInstrumentClusterSceneSessionRoleApplication;
    }

    return {
        ...manifest,
        CPSupportsDashboardNavigationScene: true,
        CPSupportsInstrumentClusterNavigationScene: instrumentClusterEnabled,
        UIApplicationSupportsMultipleScenes: true,
        UISceneConfigurations: mergedConfigurations,
    };
}

function ensureBundleIdentifierUrlScheme(infoPlist, bundleIdentifier) {
    if (!bundleIdentifier) {
        return infoPlist;
    }

    const urlTypes = Array.isArray(infoPlist.CFBundleURLTypes)
        ? infoPlist.CFBundleURLTypes
        : [];
    const schemeAlreadyRegistered = urlTypes.some((urlType) =>
        (urlType?.CFBundleURLSchemes ?? []).includes(bundleIdentifier),
    );

    if (schemeAlreadyRegistered) {
        return infoPlist;
    }

    // CarPlay dashboard buttons with launchHeadUnitScene open the head unit
    // app through a URL built from the bundle identifier.
    return {
        ...infoPlist,
        CFBundleURLTypes: [
            ...urlTypes,
            {
                CFBundleURLSchemes: [bundleIdentifier],
            },
        ],
    };
}

function applyCarPlayInfoPlist(infoPlist, bundleIdentifier) {
    return ensureBundleIdentifierUrlScheme(
        {
            ...infoPlist,
            AutoPlayReactNativeDelegateClass:
                '$(PRODUCT_MODULE_NAME).ReactNativeDelegate',
            UIApplicationSceneManifest: mergeCarPlaySceneManifest(
                infoPlist.UIApplicationSceneManifest,
            ),
        },
        bundleIdentifier,
    );
}

function configureAutoPlayAppDelegate(source) {
    if (
        !/class AppDelegate:\s*ExpoAppDelegate\b/.test(source) ||
        !/class ReactNativeDelegate:\s*ExpoReactNativeFactoryDelegate\b/.test(
            source,
        )
    ) {
        throw new Error(
            PLUGIN_NAME + ': expected Expo AppDelegate and ReactNativeDelegate',
        );
    }

    // Auto Play creates the shared factory using Expo's delegate from Info.plist.
    const configured = source
        .replace(
            /^[ \t]*\/\/ @generated begin (react-native-auto-play-root-view|daf-expo-window-scene)\r?\n[\s\S]*?^[ \t]*\/\/ @generated end \1\r?\n?/gm,
            '',
        )
        .replace(
            /(class AppDelegate:\s*ExpoAppDelegate),\s*ExpoReactNativeFactoryProvider\b/,
            '$1',
        )
        .replace(/^[ \t]*var reactNative(?:Delegate|Factory):[^\n]+\n/gm, '')
        .replace(/^[ \t]*let delegate = ReactNativeDelegate\(\)\r?\n/gm, '')
        .replace(
            /^[ \t]*let factory = ExpoReactNativeFactory\(delegate: delegate\)\r?\n/gm,
            '',
        )
        .replace(
            /^[ \t]*delegate\.dependencyProvider = RCTAppDependencyProvider\(\)\r?\n/gm,
            '',
        )
        .replace(/^[ \t]*reactNativeDelegate = delegate\r?\n/gm, '')
        .replace(/^[ \t]*reactNativeFactory = factory\r?\n/gm, '')
        .replace(
            /^[ \t]*\/\/ The window is created and React Native is started by .* under the\r?\n[ \t]*\/\/ scene-based life cycle[^\n]*\n/gm,
            '',
        );
    if (
        /\b(?:ExpoReactNativeFactoryProvider|reactNativeFactory|ExpoReactNativeFactory|startReactNative|getRootViewForAutoplay)\b/.test(
            configured,
        )
    ) {
        throw new Error(
            PLUGIN_NAME +
                ': unable to remove the legacy Expo React Native factory',
        );
    }
    return configured;
}

function addLucideCompassRotation(source) {
    const marker =
        '// DAF CarPlay: decode compass headings as rotations of Lucide navigation-2.';
    if (source.includes(marker)) {
        return source;
    }

    const scalar =
        'guard let scalar = UnicodeScalar(UInt32(glyphImage.glyph)) else {';
    const draw = 'attrString.draw(at: CGPoint(x: x, y: y))';
    if (!source.includes(scalar) || !source.includes(draw)) {
        throw new Error(
            `${PLUGIN_NAME}: unable to locate the AutoPlay glyph renderer`,
        );
    }

    return source
        .replace(
            scalar,
            `${marker}
        let compassHeading = Int(glyphImage.glyph) - 0xE900
        let isLucideCompass = glyphImage.fontName == "lucide" && (0..<32).contains(compassHeading)
        let glyphCodepoint = isLucideCompass ? UInt32(0xE124) : UInt32(glyphImage.glyph)
        guard let scalar = UnicodeScalar(glyphCodepoint) else {`,
        )
        .replace(
            draw,
            `if isLucideCompass {
            context.translateBy(x: canvasSize.width / 2, y: canvasSize.height / 2)
            context.rotate(by: CGFloat(compassHeading) * .pi / 16)
            context.translateBy(x: -canvasSize.width / 2, y: -canvasSize.height / 2)
        }
        ${draw}`,
        );
}

async function patchAutoPlayLucideCompass(projectRoot) {
    const projectRequire = createRequire(join(projectRoot, 'package.json'));
    const packageRoot = dirname(
        projectRequire.resolve('@iternio/react-native-auto-play/package.json'),
    );
    const target = join(packageRoot, 'ios/utils/SymbolFont.swift');
    const source = await readFile(target, 'utf8');
    const patched = addLucideCompassRotation(source);
    if (source !== patched) {
        await writeFile(target, patched);
    }
}

function withCarPlayAutoPlay(config) {
    let nextConfig = withEntitlementsPlist(config, (entitlementsConfig) => {
        entitlementsConfig.modResults['com.apple.developer.carplay-maps'] =
            true;

        return entitlementsConfig;
    });

    nextConfig = withInfoPlist(nextConfig, (infoPlistConfig) => {
        infoPlistConfig.modResults = applyCarPlayInfoPlist(
            infoPlistConfig.modResults,
            infoPlistConfig.ios?.bundleIdentifier,
        );

        return infoPlistConfig;
    });

    nextConfig = withAppDelegate(nextConfig, (appDelegateConfig) => {
        if (appDelegateConfig.modResults.language !== 'swift') {
            throw new Error(
                `${PLUGIN_NAME}: only Swift AppDelegate templates are supported`,
            );
        }

        appDelegateConfig.modResults.contents = configureAutoPlayAppDelegate(
            appDelegateConfig.modResults.contents,
        );

        return appDelegateConfig;
    });

    return withDangerousMod(nextConfig, [
        'ios',
        async (mod) => {
            await patchAutoPlayLucideCompass(mod.modRequest.projectRoot);
            return mod;
        },
    ]);
}

const plugin = createRunOncePlugin(
    withCarPlayAutoPlay,
    PLUGIN_NAME,
    PLUGIN_VERSION,
);

plugin.__testables = {
    configureAutoPlayAppDelegate,
    applyCarPlayInfoPlist,
    mergeCarPlaySceneManifest,
    addLucideCompassRotation,
    patchAutoPlayLucideCompass,
};

module.exports = plugin;
