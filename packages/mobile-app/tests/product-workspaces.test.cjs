const assert = require('node:assert/strict');
const { readdirSync, readFileSync, existsSync, realpathSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const navigator = path.dirname(require.resolve('navigator/package.json'));
const daf = path.dirname(require.resolve('driversagainstflock/package.json'));
const shared = path.dirname(require.resolve('@shared/mobile-app/startup'));

function routes(root) {
    return readdirSync(path.join(root, 'app'), { recursive: true })
        .filter((file) => file.endsWith('.js'))
        .sort();
}

test('DAF exposes every shared screen and Navigator only exposes navigation and support', () => {
    const allRoutes = routes(shared);
    assert.ok(allRoutes.includes('+native-intent.js'));
    const navigatorRoutes = [
        '+native-intent.js',
        '_layout.js',
        'about-and-legal.js',
        'contribute-to-daf.js',
        'faqs.js',
        'index.js',
        'privacy-policy.js',
        'terms-of-use.js',
        'watch-settings.js',
    ];
    for (const app of [daf, navigator]) {
        const expected = app === navigator ? navigatorRoutes : allRoutes;
        assert.deepEqual(routes(app), expected);
        for (const route of expected) {
            const source = readFileSync(path.join(app, 'app', route), 'utf8');
            assert.ok(
                source.includes(`from '@shared/mobile-app/app/${route}'`),
            );
            assert.ok(
                source.includes(
                    route === '+native-intent.js'
                        ? 'redirectSystemPath'
                        : 'default',
                ),
            );
            if (route === '_layout.js')
                assert.ok(source.includes('ErrorBoundary'));
        }
    }
});

test('both Expo apps install the native versions used by the shared app', () => {
    const { peerDependencies } = require('@shared/mobile-app/package.json');
    for (const app of [daf, navigator]) {
        const { dependencies } = require(path.join(app, 'package.json'));
        for (const [name, version] of Object.entries(peerDependencies)) {
            assert.equal(dependencies[name], version, `${app}: ${name}`);
        }
    }
});

test('each product owns its watch branding and uses the common Wear project', () => {
    const wear = path.resolve(shared, '../wear-os');
    for (const mobile of [daf, navigator]) {
        const project = path.resolve(mobile, '../wear-os');
        for (const file of ['gradlew', 'settings.gradle.kts', 'build.gradle.kts']) {
            assert.equal(realpathSync(path.join(project, file)), path.join(wear, file));
        }
        const drawables = readdirSync(path.join(project, 'res/drawable'));
        assert.ok(drawables.some((name) => name.startsWith('app_logo.')));
    }
});

test('Navigator builds with its own native identity, assets and Firebase client', () => {
    const config = require(path.join(navigator, 'app.config'));
    assert.equal(config.name, 'Navigator');
    assert.equal(config.scheme, 'navigator');
    assert.equal(config.android.package, 'org.layeredtech.navigator');
    assert.equal(config.android.googleServicesFile, './google-services.json');
    assert.equal(
        config.extra.eas.projectId,
        process.env.NAVIGATOR_EAS_PROJECT_ID,
    );
    for (const asset of [
        config.icon,
        config.splash.image,
        config.android.adaptiveIcon.foregroundImage,
    ]) {
        assert.ok(existsSync(path.resolve(navigator, asset)), asset);
    }
    const plugins = config.plugins.map((plugin) =>
        Array.isArray(plugin) ? plugin[0] : plugin,
    );
    for (const service of ['app', 'analytics', 'crashlytics']) {
        assert.ok(plugins.includes(`@react-native-firebase/${service}`));
    }
});

test('runtime map colors and NativeWind use Navigator’s Neutral design', () => {
    const neutral = require(path.join(navigator, 'palette.cjs'));
    const ui = require(path.join(navigator, 'tailwind.config')).theme.extend.colors;
    assert.equal(neutral.dayBar, '#f6f6f4');
    assert.equal(neutral.nightBar, '#0e0e0d');
    assert.equal(neutral.darkInactiveRoute, '#646460');
    assert.equal(ui.daf.route.private, '#6f9c83');
    assert.equal(ui.daf.route.fast, '#5c84ae');
    assert.equal(ui.mobile.darkMapWater, '#1b2a31');
    assert.equal(
        require(path.join(daf, 'tailwind.config')).theme.extend.colors.daf.brand,
        '#1FBF6B',
    );
});

test('Navigator retains the native puck geometry with its own material', () => {
    const { navigatorPuck } = require(path.join(navigator, 'withNavigatorPuck.cjs'));
    const model = readFileSync(require.resolve('@shared/mobile-app/modules/map-location-puck/android/src/main/assets/navigation_puck.glb'));
    const themed = navigatorPuck(model);
    const jsonEnd = buffer => 20 + buffer.readUInt32LE(12);
    assert.equal(themed.readUInt32LE(8), themed.length);
    assert.deepEqual(themed.subarray(jsonEnd(themed)), model.subarray(jsonEnd(model)));
    const json = JSON.parse(themed.toString('utf8', 20, jsonEnd(themed)));
    const face = json.materials.find(material => material.name === 'Blue gradient face');
    assert.equal(face.emissiveTexture, undefined);
    assert.ok(face.emissiveFactor[1] > face.emissiveFactor[2]);
    assert.ok(face.emissiveFactor[2] > face.emissiveFactor[0]);
});

test('Navigator Wear OS skips the Scorecard page, area tile and camera complications', () => {
    const wear = path.resolve(shared, '../wear-os/app');
    const source = name => readFileSync(path.join(wear, name), 'utf8');
    const app = source('src/main/java/org/driversagainstflock/watch/WatchApp.kt');
    assert.match(app, /if \(BuildConfig.NAVIGATOR\) listOf\(0, 2, 3\) else listOf\(0, 1, 2, 3\)/);
    assert.match(source('build.gradle.kts'), /manifestPlaceholders\["cameraFeaturesEnabled"\] = !navigator/);
    const manifest = source('src/main/AndroidManifest.xml');
    for (const service of ['WatchAreasTileService', 'WatchComplicationService', 'WatchPrivacyScoreComplicationService']) {
        assert.ok(manifest.includes(`android:name=".${service}" android:enabled="\${cameraFeaturesEnabled}"`));
    }
});
