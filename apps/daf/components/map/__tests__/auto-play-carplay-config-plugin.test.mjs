import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';

const require = createRequire(import.meta.url);
const carPlayAutoPlayPlugin = require('../../../plugins/withCarPlayAutoPlay.js');
const {
    addAutoPlayRootViewToAppDelegate,
    addExpoWindowSceneDelegateToAppDelegate,
    addLucideCompassRotation,
    applyCarPlayInfoPlist,
    mergeCarPlaySceneManifest,
} = carPlayAutoPlayPlugin.__testables;

const currentExpoAppDelegateFixture = `import Expo
import React

@UIApplicationMain
public class AppDelegate: ExpoAppDelegate {
  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
`;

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

    test('injects the Expo factory-provider AppDelegate idempotently', () => {
        const declaration =
            'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {';
        const fixture = currentExpoAppDelegateFixture.replace(
            'public class AppDelegate: ExpoAppDelegate {',
            declaration,
        );
        const firstResult = addAutoPlayRootViewToAppDelegate(fixture);

        assert.equal(
            addAutoPlayRootViewToAppDelegate(firstResult),
            firstResult,
        );
        assert.ok(firstResult.includes(declaration));
        assert.ok(
            firstResult.indexOf('getRootViewForAutoplay') >
                firstResult.indexOf(declaration),
        );
        assert.ok(
            firstResult.indexOf('getRootViewForAutoplay') <
                firstResult.indexOf('public override func application'),
        );
        assert.equal(
            firstResult.match(
                /@generated begin react-native-auto-play-root-view/g,
            ).length,
            1,
        );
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
                UISceneDelegateClassName: 'DAFWindowApplicationSceneDelegate',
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
            'DAFWindowApplicationSceneDelegate',
        );
        assert.deepEqual(others, [secondary]);
        assert.deepEqual(mergeCarPlaySceneManifest(manifest), manifest);
    });

    test('starts the shared host when CarPlay connects before a phone window exists', () => {
        const delegate = addAutoPlayRootViewToAppDelegate(
            currentExpoAppDelegateFixture,
        );
        assert.match(delegate, /UIScene\.willConnectNotification/);
        for (const scene of [
            'CPTemplateApplicationScene',
            'CPTemplateApplicationDashboardScene',
            'CPTemplateApplicationInstrumentClusterScene',
        ]) {
            assert.ok(delegate.includes('is ' + scene));
        }
        assert.match(delegate, /rootViewFactory\.initializeReactHost\(/);
        assert.doesNotMatch(delegate, /startReactNative\(/);
    });

    test(
        'CarPlay starts with a configured, default, or absent developer menu',
        {
            skip: process.platform !== 'darwin',
        },
        (t) => {
            const delegate = addAutoPlayRootViewToAppDelegate(
                currentExpoAppDelegateFixture,
            );
            const [, callback] = delegate.match(
                /@objc private func (carSceneWillConnect\([\s\S]*?\n  \})/,
            );
            const cache = mkdtempSync(join(tmpdir(), 'carplay-swift-'));
            t.after(() => rmSync(cache, { recursive: true, force: true }));

            const result = spawnSync(
                'xcrun',
                ['swift', '-module-cache-path', cache, '-'],
                {
                    encoding: 'utf8',
                    timeout: 60_000,
                    input: `
import Foundation
class UIScene {}
class CPTemplateApplicationScene: UIScene {}
class CPTemplateApplicationDashboardScene: UIScene {}
class CPTemplateApplicationInstrumentClusterScene: UIScene {}
class RCTDevMenuConfiguration {
  static var frameworkDefault: RCTDevMenuConfiguration?
  static func \`default\`() -> RCTDevMenuConfiguration! { frameworkDefault }
}
class RootViewFactory {
  var configurations = [RCTDevMenuConfiguration]()
  func initializeReactHost(launchOptions: NSDictionary?, bundleConfiguration: Int,
                           devMenuConfiguration: RCTDevMenuConfiguration) {
    configurations.append(devMenuConfiguration)
  }
}
class Factory {
  let rootViewFactory = RootViewFactory()
  let bundleConfiguration = 1
  var devMenuConfiguration: RCTDevMenuConfiguration?
}
class Delegate {
  var reactNativeFactory: Factory?
  func ${callback}
}
let delegate = Delegate()
let factory = Factory()
delegate.reactNativeFactory = factory
let scene = Notification(name: Notification.Name("connect"), object: CPTemplateApplicationScene())
delegate.carSceneWillConnect(scene)
precondition(factory.rootViewFactory.configurations.count == 1)
RCTDevMenuConfiguration.frameworkDefault = RCTDevMenuConfiguration()
delegate.carSceneWillConnect(scene)
precondition(factory.rootViewFactory.configurations.last === RCTDevMenuConfiguration.frameworkDefault)
factory.devMenuConfiguration = RCTDevMenuConfiguration()
delegate.carSceneWillConnect(scene)
precondition(factory.rootViewFactory.configurations.last === factory.devMenuConfiguration)
`,
                },
            );
            assert.equal(
                result.status,
                0,
                result.error?.message ?? result.stderr,
            );
        },
    );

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
        assert.deepEqual(
            secondResult.CFBundleURLTypes.flatMap(
                (urlType) => urlType.CFBundleURLSchemes,
            ),
            ['existing-scheme', 'org.example.autoplay'],
        );
    });

    test('injects the current Expo AppDelegate fixture idempotently', () => {
        const firstResult = addAutoPlayRootViewToAppDelegate(
            currentExpoAppDelegateFixture,
        );
        const secondResult = addAutoPlayRootViewToAppDelegate(firstResult);

        assert.equal(secondResult, firstResult);
        assert.match(
            firstResult,
            /@generated begin react-native-auto-play-root-view/,
        );
        assert.match(firstResult, /getRootViewForAutoplay/);
        assert.match(
            firstResult,
            /bundleConfiguration: RCTBundleConfiguration\.default\(\)/,
        );
        assert.match(firstResult, /didFinishLaunchingWithOptions/);
        assert.equal(
            firstResult.match(
                /@generated begin react-native-auto-play-root-view/g,
            ).length,
            1,
        );
    });

    test('inherits Expo phone startup and deep links while forwarding visibility to Auto Play', () => {
        const delegate = addExpoWindowSceneDelegateToAppDelegate(
            currentExpoAppDelegateFixture,
        );
        assert.equal(
            addExpoWindowSceneDelegateToAppDelegate(delegate),
            delegate,
        );
        assert.match(delegate, /@objc\(DAFWindowApplicationSceneDelegate\)/);
        assert.match(
            delegate,
            /class DAFWindowApplicationSceneDelegate: SceneDelegate/,
        );
        assert.doesNotMatch(delegate, /autoPlayDelegate\.scene\?\(/);
        assert.match(delegate, /super\.sceneDidEnterBackground\(scene\)/);
        assert.match(
            delegate,
            /autoPlayDelegate\.sceneDidEnterBackground\?\(scene\)/,
        );
        assert.equal(
            delegate.match(/@generated begin daf-expo-window-scene/g)?.length,
            1,
        );
    });
    test('fails clearly for an unsupported AppDelegate template', () => {
        assert.throws(
            () =>
                addAutoPlayRootViewToAppDelegate(
                    'final class AppDelegate: ExpoAppDelegate {}',
                ),
            /could not find "class AppDelegate: ExpoAppDelegate \{"/,
        );
    });
});
