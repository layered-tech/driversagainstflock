import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { resolveAutoPlayVoiceRequestType } from '../../auto-play-voice-request-type.js';

const packageRoot = process.env.AUTO_PLAY_PACKAGE_ROOT
    ? resolve(process.env.AUTO_PLAY_PACKAGE_ROOT)
    : fileURLToPath(
          new URL(
              './',
              import.meta
                  .resolve('@iternio/react-native-auto-play/package.json'),
          ),
      );
const readPackageSource = (path) =>
    readFileSync(join(packageRoot, path), 'utf8');
const appSource = readFileSync(
    new URL('../../auto-play.js', import.meta.url),
    'utf8',
);
const androidPlatformSource = readFileSync(
    new URL(
        '../../../../../packages/automotive/android-auto-platform.js',
        import.meta.url,
    ),
    'utf8',
);
const androidSessionSource = readPackageSource(
    'android/src/main/java/com/margelo/nitro/swe/iternio/reactnativeautoplay/AndroidAutoSession.kt',
);
const hybridSource = readPackageSource(
    'android/src/main/java/com/margelo/nitro/swe/iternio/reactnativeautoplay/HybridAndroidAutoNavigation.kt',
);
const searchTemplateSource = readPackageSource(
    'android/src/main/java/com/margelo/nitro/swe/iternio/reactnativeautoplay/template/SearchTemplate.kt',
);

test('Android Auto delivers typed host requests including the cold-start intent', () => {
    assert.match(
        androidSessionSource,
        /HybridAndroidAutoNavigation\.emitNavigationIntent\(navigationIntent\)/,
    );
    assert.match(hybridSource, /pending\?\.let \{ callback\(it\) \}/);
    assert.match(androidPlatformSource, /\.addListenerNavigationIntent\(/);
});

test('unclassified native requests use the app safe search or preview path', () => {
    assert.equal(resolveAutoPlayVoiceRequestType(), 'search');
    assert.equal(
        resolveAutoPlayVoiceRequestType({ hasDestinationCoordinates: true }),
        'directions',
    );
    assert.ok(
        /function handleVoiceNavigationWhenReady[\s\S]*?!rootMapTemplateIsReady[\s\S]*?pendingVoiceNavigation/.test(
            appSource,
        ),
    );
    assert.ok(
        /rootMapTemplateIsReady = true;[\s\S]*?replayPendingVoiceNavigation\(\)/.test(
            appSource,
        ),
    );
});

test('Android Auto in-app search still uses the SearchTemplate submission callback', () => {
    assert.match(
        searchTemplateSource,
        /CarSearchTemplate.Builder\(currentCallback\)/,
    );
    assert.match(
        searchTemplateSource,
        /override fun onSearchSubmitted\(searchText: String\)\s*\{\s*activeConfig\(\)\?\.onSearchTextSubmitted\?\.invoke\(searchText\)/,
    );
    assert.ok(
        /onSearchTextSubmitted: \(searchText\) => \{\s*return runSubmittedSearch\(searchText\)/.test(
            appSource,
        ),
    );
});

test('Android Auto keeps the app error and loading flows for voice requests', () => {
    assert.ok(
        /function handleVoiceNavigationWhenReady[\s\S]*?voiceNavigationRequestGeneration \+= 1[\s\S]*?cancelAutoPlaySearchWork\(\)/.test(
            appSource,
        ),
    );
    assert.ok(
        /async function handleVoiceNavigation[\s\S]*?showAutoPlayError\(\s*'Voice search unavailable'/.test(
            appSource,
        ),
    );
    assert.ok(
        /createErrorTemplate\([\s\S]*?new InformationTemplate\(/.test(
            androidPlatformSource,
        ),
    );
});
