import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const androidAutoPlugin = require('../../../plugins/withAndroidAuto.js');
const {
    addAutomotiveClusterLog,
    addLucideCompassRotation,
    applyAndroidAutoManifest,
} = androidAutoPlugin.__testables;

const ANDROID_NAME = 'android:name';
const NAVIGATE_ACTION = 'androidx.car.app.action.NAVIGATE';
const VIEW_ACTION = 'android.intent.action.VIEW';

test('Automotive cluster logs identify host session and surface handoffs', async () => {
    const sourceRoot = new URL(
        '../../../node_modules/@iternio/react-native-auto-play/android/src/main/java/com/margelo/nitro/swe/iternio/reactnativeautoplay/',
        import.meta.url,
    );
    for (const [file, expected] of [
        [
            'AndroidAutoSession.kt',
            /if \(clusterId != null\) \{\s*Log\.i\(TAG, "\$moduleName: Automotive cluster session opened"\)\s*HybridCluster\.emit/,
        ],
        [
            'VirtualRenderer.kt',
            /if \(isCluster\) \{\s*Log\.i\(TAG, "\$moduleName: Automotive cluster surface received"\)\s*\}\s*applySurface\(surfaceContainer\)/,
        ],
    ]) {
        const original = await readFile(new URL(file, sourceRoot), 'utf8');
        const patched = addAutomotiveClusterLog(original, file);
        assert.match(patched, expected);
        assert.equal(addAutomotiveClusterLog(patched, file), patched);
    }
});

test('the installed Expo task loader releases its record while a bound car keeps its React runtime', async (t) => {
    const temporary = await mkdtemp(
        path.join(tmpdir(), 'android-auto-loader-'),
    );
    t.after(() => rm(temporary, { recursive: true, force: true }));
    const project = fileURLToPath(new URL('../../../', import.meta.url));
    const manifest = makeManifest();
    const normalMetadata = {
        $: { 'android:name': 'other', 'android:value': 'untouched' },
    };
    manifest.manifest.application[0]['meta-data'] = [normalMetadata];
    applyAndroidAutoManifest(applyAndroidAutoManifest(manifest));
    const [other, loader] = manifest.manifest.application[0]['meta-data'];
    assert.equal(other, normalMetadata);
    assert.equal(
        loader.$['android:name'],
        'org.unimodules.core.AppLoader#react-native-headless',
    );
    assert.equal(loader.$['tools:replace'], 'android:value');
    assert.equal(manifest.manifest.application[0]['meta-data'].length, 2);
    await androidAutoPlugin.__testables.writeCarHeadlessAppLoader(
        project,
        temporary,
    );
    const className = loader.$['android:value'];
    const source = await readFile(
        path.join(
            temporary,
            'app/src/main/java',
            className.replaceAll('.', '/') + '.kt',
        ),
        'utf8',
    );
    assert.match(source, /class CarHeadlessAppLoader/);
    assert.match(
        source,
        /if \(reactHost.lifecycleState == LifecycleState.BEFORE_CREATE && AndroidAutoService.instance == null\) \{\s*reactHost.destroy\([^\n]+\)\s*\}\s*appRecords.remove\(appScopeKey\)/,
    );
});

function makeIntentFilter(actionName, scheme) {
    return {
        action: [{ $: { [ANDROID_NAME]: actionName } }],
        category: [
            { $: { [ANDROID_NAME]: 'android.intent.category.DEFAULT' } },
        ],
        ...(scheme ? { data: [{ $: { 'android:scheme': scheme } }] } : {}),
    };
}

function makeManifest() {
    return {
        manifest: {
            application: [
                {
                    activity: [
                        {
                            $: { [ANDROID_NAME]: '.MainActivity' },
                            'intent-filter': [
                                makeIntentFilter('android.intent.action.MAIN'),
                            ],
                        },
                    ],
                    service: [
                        {
                            $: { [ANDROID_NAME]: '.UnrelatedService' },
                            'intent-filter': [
                                makeIntentFilter('com.example.UNRELATED'),
                            ],
                        },
                    ],
                },
            ],
        },
    };
}

function getActions(component) {
    return (component['intent-filter'] ?? []).map(
        (intentFilter) => intentFilter.action[0].$[ANDROID_NAME],
    );
}

describe('Android Auto config plugin', () => {
    test('registers Lucide as an Android font resource for Auto Play', () => {
        const config = require('../../../app.config.js');
        const [, fonts] = config.plugins.find(
            (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-font',
        );
        assert.deepEqual(fonts.android.fonts, [
            {
                fontDefinitions: [
                    { path: './assets/auto-play/lucide.ttf', weight: 400 },
                ],
                fontFamily: 'lucide',
            },
        ]);
        assert.deepEqual(fonts.ios.fonts, ['./assets/auto-play/lucide.ttf']);
    });

    test('rotates the Lucide navigation glyph only for the compass codepoints', async () => {
        const packageRoot = path.dirname(
            require.resolve('@iternio/react-native-auto-play/package.json'),
        );
        const renderer = await readFile(
            path.join(
                packageRoot,
                'android/src/main/java/com/margelo/nitro/swe/iternio/reactnativeautoplay/utils/SymbolFont.kt',
            ),
            'utf8',
        );
        const patched = addLucideCompassRotation(renderer);
        assert.equal(addLucideCompassRotation(patched), patched);
        assert.match(
            patched,
            /glyphImage\.fontName == "lucide" && compassHeading in 0 until 32/,
        );
        assert.match(
            patched,
            /val codepoint = if \(isLucideCompass\) 0xE124 else glyphImage\.glyph\.toInt\(\)/,
        );
        assert.match(
            patched,
            /canvas\.rotate\(compassHeading \* 11\.25f, center, center\)[\s\S]*canvas\.drawText\(text, x, y, paint\)/,
        );
        assert.throws(
            () => addLucideCompassRotation('unexpected renderer'),
            /unable to locate/,
        );
    });

    test('replaces inherited car filters with navigation and instrument cluster support', () => {
        const manifest = applyAndroidAutoManifest(makeManifest());
        const service = manifest.manifest.application[0].service.find((entry) =>
            entry.$[ANDROID_NAME].endsWith('.AndroidAutoService'),
        );
        assert.ok(service);
        assert.equal(
            manifest.manifest.$['xmlns:tools'],
            'http://schemas.android.com/tools',
        );
        assert.ok(
            service['intent-filter'].some(
                (filter) => filter.$?.['tools:node'] === 'removeAll',
            ),
        );
        const carFilter = service['intent-filter'].find((filter) =>
            filter.action?.some(
                (action) =>
                    action.$[ANDROID_NAME] === 'androidx.car.app.CarAppService',
            ),
        );
        assert.deepEqual(
            carFilter.category.map((category) => category.$[ANDROID_NAME]),
            [
                'androidx.car.app.category.NAVIGATION',
                'androidx.car.app.category.FEATURE_CLUSTER',
            ],
        );
    });

    test('restores cluster support after an earlier prebuild removed it', () => {
        const disabled = applyAndroidAutoManifest(makeManifest(), {
            instrumentClusterEnabled: false,
        });
        assert.doesNotMatch(JSON.stringify(disabled), /FEATURE_CLUSTER/);

        const enabled = applyAndroidAutoManifest(disabled);
        const service = enabled.manifest.application[0].service.find((entry) =>
            entry.$[ANDROID_NAME].endsWith('.AndroidAutoService'),
        );
        const categoryNames = service['intent-filter'].flatMap((filter) =>
            (filter.category ?? []).map((category) => category.$[ANDROID_NAME]),
        );

        assert.equal(
            categoryNames.filter((name) => name.endsWith('.FEATURE_CLUSTER'))
                .length,
            1,
        );

        const disabledAgain = applyAndroidAutoManifest(enabled, {
            instrumentClusterEnabled: false,
        });
        assert.doesNotMatch(JSON.stringify(disabledAgain), /FEATURE_CLUSTER/);
    });
    test('keeps phone geo ownership on ACTION_VIEW only', () => {
        const inputManifest = makeManifest();
        inputManifest.manifest.application[0].activity[0]['intent-filter'].push(
            makeIntentFilter(NAVIGATE_ACTION, 'geo'),
        );

        const manifest = applyAndroidAutoManifest(inputManifest);
        const application = manifest.manifest.application[0];
        const mainActivity = application.activity[0];

        assert.deepEqual(getActions(mainActivity), [
            'android.intent.action.MAIN',
            VIEW_ACTION,
        ]);
        assert.deepEqual(
            mainActivity['intent-filter'].slice(1).map((intentFilter) => ({
                category: intentFilter.category[0].$[ANDROID_NAME],
                scheme: intentFilter.data[0].$['android:scheme'],
            })),
            [
                {
                    category: 'android.intent.category.DEFAULT',
                    scheme: 'geo',
                },
            ],
        );
    });

    test('is idempotent and preserves unrelated service filters', () => {
        const firstResult = applyAndroidAutoManifest(makeManifest());
        const secondResult = applyAndroidAutoManifest(
            structuredClone(firstResult),
        );
        const application = secondResult.manifest.application[0];

        assert.deepEqual(secondResult, firstResult);
        assert.deepEqual(getActions(application.service[0]), [
            'com.example.UNRELATED',
        ]);
    });

    test('fails clearly when Expo has no MainActivity to own the intents', () => {
        const manifest = makeManifest();
        manifest.manifest.application[0].activity = [];

        assert.throws(
            () => applyAndroidAutoManifest(manifest),
            /could not find MainActivity/,
        );
    });
});
