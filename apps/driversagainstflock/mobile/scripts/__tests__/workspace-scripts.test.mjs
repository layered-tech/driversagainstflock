import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const readManifest = (path) =>
    JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const root = readManifest('../../../../../package.json');
const app = readManifest('../../package.json');

test('root DAF shortcuts forward arguments to their app workspace scripts', () => {
    for (const [name, command] of Object.entries(root.scripts)) {
        if (!command.includes('npm run -w apps/driversagainstflock/mobile '))
            continue;
        assert.ok(name.startsWith('daf:'), name);
        const script = name.slice('daf:'.length);
        assert.ok(app.scripts[script], name);
        assert.ok(
            command.includes(
                `npm run -w apps/driversagainstflock/mobile ${script} --`,
            ),
            name,
        );
    }
    assert.match(
        root.scripts['daf:start'],
        /EXPO_OFFLINE=\$\{EXPO_OFFLINE:-1\}/,
    );
    assert.match(root.scripts['daf:android:no-bundler'], / -- --device$/);
    assert.match(
        root.scripts['daf:build:ios:production'],
        / -- --non-interactive$/,
    );
});
