import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';

const require = createRequire(import.meta.url);
const carPlayAutoPlayPlugin = require('../../../plugins/withCarPlayAutoPlay.js');
const {
    configureAutoPlayAppDelegate,
    addLucideCompassRotation,
    applyCarPlayInfoPlist,
    mergeCarPlaySceneManifest,
} = carPlayAutoPlayPlugin.__testables;

const {
    configureFirebaseBeforeSceneStartup,
} = require('../../../plugins/withFirebaseSceneBootstrap.js');
const template = join(
    dirname(require.resolve('expo/package.json')),
    'template.tgz',
);
const fixture = execFileSync(
    'tar',
    ['-xOzf', template, 'package/ios/HelloWorld/AppDelegate.swift'],
    { encoding: 'utf8' },
);

describe('CarPlay Auto Play config plugin', () => {
    test('rotates the published Lucide navigation glyph only for encoded compass headings', () => {
        const swiftRenderer = `
        guard let scalar = UnicodeScalar(UInt32(glyphImage.glyph)) else {
            return nil
        }
        attrString.draw(at: CGPoint(x: x, y: y))`;
        const patched = addLucideCompassRotation(swiftRenderer);

        assert.equal(addLucideCompassRotation(patched), patched);
        assert.match(
            patched,
            /glyphImage\.fontName == "lucide" && \(0\.\.<32\)\.contains\(compassHeading\)/,
        );
        assert.match(
            patched,
            /isLucideCompass \? UInt32\(0xE124\) : UInt32\(glyphImage\.glyph\)/,
        );
        assert.match(
            patched,
            /context\.rotate\(by: CGFloat\(compassHeading\) \* \.pi \/ 16\)/,
        );
        assert.throws(
            () => addLucideCompassRotation('unexpected renderer'),
            /unable to locate/,
        );
    });

    test('the SDK 58 template delegates startup to Auto Play in either Firebase plugin order', () => {
        const configured = configureAutoPlayAppDelegate(fixture);
        assert.equal(configureAutoPlayAppDelegate(configured), configured);
        for (const result of [
            configureFirebaseBeforeSceneStartup(configured),
            configureAutoPlayAppDelegate(
                configureFirebaseBeforeSceneStartup(fixture),
            ),
        ]) {
            assert.match(result, /class AppDelegate: ExpoAppDelegate \{/);
            assert.match(result, /var window: UIWindow\?/);
            assert.match(
                result,
                /FirebaseApp\.configure\(\)\s+return super\.application/,
            );
            assert.match(
                result,
                /class ReactNativeDelegate: ExpoReactNativeFactoryDelegate/,
            );
            assert.match(result, /\.expo\/\.virtual-metro-entry/);
            assert.doesNotMatch(
                result,
                /ExpoReactNativeFactoryProvider|reactNativeFactory|let delegate = ReactNativeDelegate/,
            );
        }
    });

    test('merges CarPlay scenes without replacing unrelated manifest entries', () => {
        const existingManifest = {
            CustomManifestValue: 'preserved',
            UIApplicationSupportsMultipleScenes: false,
            UISceneConfigurations: {
                CustomSceneSessionRole: [
                    {
                        UISceneConfigurationName: 'CustomScene',
                        UISceneDelegateClassName: 'CustomSceneDelegate',
                    },
                ],
                UIWindowSceneSessionRoleApplication: [
                    {
                        CustomWindowValue: 'preserved',
                        UISceneConfigurationName: 'WindowApplication',
                        UISceneDelegateClassName: 'PreviousWindowDelegate',
                    },
                    {
                        UISceneConfigurationName: 'SecondaryWindow',
                        UISceneDelegateClassName: 'SecondaryWindowDelegate',
                    },
                ],
            },
        };

        const mergedManifest = mergeCarPlaySceneManifest(existingManifest);
        const windowScenes =
            mergedManifest.UISceneConfigurations
                .UIWindowSceneSessionRoleApplication;

        assert.equal(mergedManifest.CustomManifestValue, 'preserved');
        assert.equal(mergedManifest.UIApplicationSupportsMultipleScenes, true);
        assert.equal(mergedManifest.CPSupportsDashboardNavigationScene, true);
        assert.equal(
            mergedManifest.CPSupportsInstrumentClusterNavigationScene,
            true,
        );
        assert.deepEqual(
            mergedManifest.UISceneConfigurations.CustomSceneSessionRole,
            existingManifest.UISceneConfigurations.CustomSceneSessionRole,
        );
        assert.deepEqual(windowScenes, [
            {
                CustomWindowValue: 'preserved',
                UISceneClassName: 'UIWindowScene',
                UISceneConfigurationName: 'WindowApplication',
                UISceneDelegateClassName: 'WindowApplicationSceneDelegate',
            },
            {
                UISceneConfigurationName: 'SecondaryWindow',
                UISceneDelegateClassName: 'SecondaryWindowDelegate',
            },
        ]);
        assert.equal(
            mergedManifest.UISceneConfigurations
                .CPTemplateApplicationSceneSessionRoleApplication[0]
                .UISceneDelegateClassName,
            'HeadUnitSceneDelegate',
        );
    });

    test('registers the cluster scene alongside Dashboard and head-unit scenes', () => {
        const manifest = mergeCarPlaySceneManifest({
            CPSupportsInstrumentClusterNavigationScene: true,
            UISceneConfigurations: {
                CPTemplateApplicationInstrumentClusterSceneSessionRoleApplication:
                    [{ UISceneDelegateClassName: 'ClusterSceneDelegate' }],
            },
        });
        assert.equal(manifest.CPSupportsInstrumentClusterNavigationScene, true);
        assert.equal(
            manifest.UISceneConfigurations
                .CPTemplateApplicationInstrumentClusterSceneSessionRoleApplication[0]
                .UISceneDelegateClassName,
            'ClusterSceneDelegate',
        );
        assert.equal(manifest.CPSupportsDashboardNavigationScene, true);
        assert.ok(
            manifest.UISceneConfigurations
                .CPTemplateApplicationDashboardSceneSessionRoleApplication,
        );
        assert.ok(
            manifest.UISceneConfigurations
                .CPTemplateApplicationSceneSessionRoleApplication,
        );
    });

    test('keeps one Expo phone configuration when upgrading an existing CarPlay manifest', () => {
        const phoneRole = 'UIWindowSceneSessionRoleApplication';
        const secondary = {
            UISceneConfigurationName: 'SecondaryWindow',
            UISceneDelegateClassName: 'SecondaryWindowDelegate',
        };
        const manifest = mergeCarPlaySceneManifest({
            UISceneConfigurations: {
                [phoneRole]: [
                    {
                        UISceneConfigurationName: 'Default Configuration',
                        UISceneDelegateClassName:
                            '$(PRODUCT_MODULE_NAME).SceneDelegate',
                    },
                    {
                        UISceneConfigurationName: 'WindowApplication',
                        UISceneDelegateClassName:
                            'DAFWindowApplicationSceneDelegate',
                    },
                    secondary,
                ],
            },
        });
        const [phone, ...others] = manifest.UISceneConfigurations[phoneRole];
        assert.equal(phone.UISceneConfigurationName, 'Default Configuration');
        assert.equal(
            phone.UISceneDelegateClassName,
            'WindowApplicationSceneDelegate',
        );
        assert.deepEqual(others, [secondary]);
        assert.deepEqual(mergeCarPlaySceneManifest(manifest), manifest);
    });

    test('applies Info.plist changes idempotently', () => {
        const initialInfoPlist = {
            CFBundleURLTypes: [
                {
                    CFBundleURLName: 'existing',
                    CFBundleURLSchemes: ['existing-scheme'],
                },
            ],
            UIApplicationSceneManifest: {
                UISceneConfigurations: {},
            },
        };

        const firstResult = applyCarPlayInfoPlist(
            initialInfoPlist,
            'org.example.autoplay',
        );
        const secondResult = applyCarPlayInfoPlist(
            firstResult,
            'org.example.autoplay',
        );

        assert.deepEqual(secondResult, firstResult);
        assert.equal(
            firstResult.AutoPlayReactNativeDelegateClass,
            '$(PRODUCT_MODULE_NAME).ReactNativeDelegate',
        );
        assert.deepEqual(
            secondResult.CFBundleURLTypes.flatMap(
                (urlType) => urlType.CFBundleURLSchemes,
            ),
            ['existing-scheme', 'org.example.autoplay'],
        );
    });

    test('rejects an unsupported AppDelegate template', () => {
        assert.throws(
            () => configureAutoPlayAppDelegate('import Expo'),
            /expected Expo AppDelegate/,
        );
    });
});
