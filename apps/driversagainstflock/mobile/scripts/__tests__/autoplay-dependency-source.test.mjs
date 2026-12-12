import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const workspace = new URL('../../../../../', import.meta.url);
const packageName = '@iternio/react-native-auto-play';
const version = '0.14.1';

test('both apps and their shared packages resolve the same locked Auto Play release', () => {
    const lock = JSON.parse(
        readFileSync(new URL('package-lock.json', workspace)),
    );
    const installed = lock.packages['node_modules/' + packageName];
    assert.equal(installed.version, version);
    assert.match(installed.integrity, /^sha512-/);
    for (const path of [
        'apps/driversagainstflock/mobile',
        'apps/navigator/mobile',
        'packages/mobile-app',
        'packages/automotive',
    ]) {
        const manifest = new URL(path + '/package.json', workspace);
        const section = path.startsWith('apps/')
            ? 'dependencies'
            : 'peerDependencies';
        assert.equal(
            JSON.parse(readFileSync(manifest))[section][packageName],
            version,
        );
        assert.equal(lock.packages[path][section][packageName], version);
        assert.equal(
            createRequire(manifest).resolve(packageName + '/package.json'),
            createRequire(import.meta.url).resolve(
                packageName + '/package.json',
            ),
        );
    }
});

test('the generated Auto Play package exposes runtime and native entrypoints', () => {
    const installed = JSON.parse(
        readFileSync(
            new URL(import.meta.resolve(`${packageName}/package.json`)),
            'utf8',
        ),
    );
    assert.equal(installed.name, packageName);
    assert.equal(installed.version, version);
    for (const path of [
        `${installed.main}.js`,
        `${installed['react-native']}.ts`,
        installed.types,
        'ReactNativeAutoPlay.podspec',
        'react-native.config.js',
        'android/build.gradle',
        'nitrogen/generated/android/ReactNativeAutoPlayOnLoad.cpp',
        'nitrogen/generated/ios/ReactNativeAutoPlay+autolinking.rb',
    ]) {
        assert.ok(
            existsSync(
                new URL(
                    `./${path}`,
                    import.meta.resolve(`${packageName}/package.json`),
                ),
            ),
            path,
        );
    }
});

test('the installed Android parser combines per-button and group flags', () => {
    const parser = readFileSync(
        new URL(
            'android/src/main/java/com/margelo/nitro/swe/iternio/reactnativeautoplay/template/Parser.kt',
            import.meta.resolve(packageName + '/package.json'),
        ),
        'utf8',
    );
    assert.match(
        parser,
        /val buttonFlags = \(button.flags\?\.toInt\(\) \?: 0\) or flags/,
    );
    assert.equal(parser.match(/setFlags\(buttonFlags\)/g)?.length, 2);
});
