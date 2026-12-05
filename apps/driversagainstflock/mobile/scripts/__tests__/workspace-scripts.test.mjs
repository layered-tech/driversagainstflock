import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const readManifest = (path) =>
    JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const root = readManifest('../../../../../package.json');
const app = readManifest('../../package.json');

test('root DAF shortcuts forward arguments to their app workspace scripts', () => {
    const mobile =
        /^(start|prebuild|android|ios|build:|carplay:|node:test|test:wear|e2e)/;
    for (const [name, command] of Object.entries(root.scripts)) {
        if (!mobile.test(name)) continue;
        assert.ok(app.scripts[name], name);
        assert.ok(
            command.includes(
                `npm run -w apps/driversagainstflock/mobile ${name} --`,
            ),
            name,
        );
    }
    assert.match(root.scripts.start, /EXPO_OFFLINE=\$\{EXPO_OFFLINE:-1\}/);
    assert.match(root.scripts['android:no-bundler'], / -- --device$/);
    assert.match(
        root.scripts['build:ios:production'],
        / -- --non-interactive$/,
    );
});
