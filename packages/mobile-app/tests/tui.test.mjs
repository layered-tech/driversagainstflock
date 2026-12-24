import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, URL } from 'node:url';
import {
    catalog,
    npmArgs,
    resolveAction,
    searchCatalog,
} from '../scripts/tui/catalog.mjs';
import { portFree, TaskRunner } from '../scripts/tui/sessions.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const scripts = (workspace = '') =>
    JSON.parse(readFileSync(join(repo, workspace, 'package.json'))).scripts;

test('every catalog path and Metro-aware variant resolves to an existing npm script', () => {
    const paths = catalog.map((action) => action.path.join(' › '));
    assert.equal(new Set(paths).size, paths.length);
    for (const action of catalog) {
        assert.ok(
            !paths.some((path) =>
                path.startsWith(action.path.join(' › ') + ' › '),
            ),
        );
        for (const state of ['Starting', 'Ready']) {
            const resolved = resolveAction(action, [
                { product: action.path[0], port: 8082, state },
            ]);
            const script = scripts(resolved.workspace || '')[resolved.script];
            assert.ok(script, npmArgs(resolved).join(' '));
            const redirect = script.match(/npm run -w (\S+) (\S+)/);
            if (redirect) assert.ok(scripts(redirect[1])[redirect[2]], script);
        }
    }
    assert.deepEqual(
        catalog.filter((action) => action.port).map((action) => action.port),
        [8081, 8082],
    );
    assert.equal(
        searchCatalog('apk staging daf')[0].script,
        'daf:build:android:staging-apk',
    );
    assert.equal(
        searchCatalog('staging app bundle')[0].script,
        'daf:build:android:staging',
    );
    assert.equal(searchCatalog('Wear OS navigator').length, 1);
    assert.ok(
        searchCatalog('regenerate native projects').every((action) =>
            action.note.includes('--clean'),
        ),
    );
});

test('submission shortcuts target the correct workspace and store profile', (t) => {
    const bin = mkdtempSync(join(tmpdir(), 'daf-submit-'));
    t.after(() => rmSync(bin, { recursive: true, force: true }));
    writeFileSync(join(bin, 'eas'), '#!/bin/sh\necho "$@"\n', { mode: 0o755 });
    const submissions = catalog.filter((action) =>
        action.path.includes('Submit'),
    );
    assert.equal(submissions.length, 6);
    for (const action of submissions) {
        const [product, , , platform, environment] = action.path;
        const navigator = product === 'Navigator';
        const workspace = navigator
            ? 'apps/navigator/mobile'
            : 'apps/driversagainstflock/mobile';
        const appEnv = environment.toLowerCase();
        const profile = appEnv === 'staging' ? 'testing' : 'production';
        const target = platform.toLowerCase();
        const script = `submit:${target}:${appEnv}`;
        assert.deepEqual(npmArgs(action), [
            'run',
            `${navigator ? 'navigator' : 'daf'}:${script}`,
        ]);
        assert.equal(
            scripts()[action.script],
            `npm run -w ${workspace} ${script} --`,
        );
        const command = scripts(workspace)[script];
        assert.ok(command.includes(`APP_ENV=${appEnv}`));
        const args = `submit -p ${target} --profile ${profile}`;
        if (navigator) {
            const output = execFileSync('/bin/bash', ['scripts/submit.sh'], {
                cwd: join(repo, workspace),
                env: {
                    PATH: bin,
                    APP_ENV: appEnv,
                    NAVIGATOR_EAS_PROJECT_ID: 'test',
                },
                encoding: 'utf8',
            });
            assert.equal(output.trim(), args);
        } else {
            assert.ok(command.endsWith(`eas ${args}`), command);
        }
        const config = JSON.parse(
            readFileSync(join(repo, workspace, 'eas.json')),
        );
        const store = config.submit[profile][target];
        if (target === 'android') {
            assert.equal(store.releaseStatus, 'draft');
            assert.equal(
                store.track,
                appEnv === 'staging' ? 'internal' : 'production',
            );
            assert.ok(action.note.includes(store.track));
        } else {
            assert.equal(product, 'DAF');
            assert.ok(store.ascAppId);
        }
    }
});

test('only the ready managed Metro for that product changes the previewed launch', () => {
    const nav = catalog.find((action) => action.script === 'navigator:android');
    const daf = catalog.find((action) => action.script === 'android');
    for (const state of ['Starting', 'Running', 'Exited']) {
        assert.deepEqual(
            npmArgs(
                resolveAction(nav, [
                    { product: 'Navigator', state, port: 8082 },
                ]),
            ),
            ['run', 'navigator:android'],
        );
    }
    const ready = [{ product: 'Navigator', state: 'Ready', port: 8082 }];
    assert.deepEqual(npmArgs(resolveAction(nav, ready)), [
        'run',
        'navigator:android:no-bundler',
    ]);
    assert.deepEqual(npmArgs(resolveAction(daf, ready)), [
        'run',
        '-w',
        'apps/driversagainstflock/mobile',
        'android',
    ]);
    assert.deepEqual(
        npmArgs(
            resolveAction(daf, [{ ...ready[0], product: 'DAF', port: 8081 }]),
        ),
        ['run', 'daf:android:no-bundler'],
    );
});

function reservePort() {
    const server = createServer();
    return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => resolve(server));
    });
}

async function eventually(read, description) {
    const deadline = Date.now() + 8000;
    do {
        const value = await read();
        if (value) return value;
        await delay(80);
    } while (Date.now() < deadline);
    assert.fail(description);
}

test('tmux isolates checkouts, reuses both interactive services and saves command history', async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'daf tui-'));
    const second = mkdtempSync(join(tmpdir(), 'daf tui-'));
    const originalState = process.env.XDG_STATE_HOME;
    process.env.XDG_STATE_HOME = join(root, 'state');
    const runner = new TaskRunner(root);
    const other = new TaskRunner(second);
    t.after(async () => {
        await Promise.allSettled(
            runner
                .panes()
                .filter((task) => task.state !== 'Exited')
                .map((task) => runner.stop(task)),
        );
        spawnSync('tmux', [...runner.args, 'kill-server']);
        if (originalState === undefined) delete process.env.XDG_STATE_HOME;
        else process.env.XDG_STATE_HOME = originalState;
        for (const dir of [root, second])
            rmSync(dir, { recursive: true, force: true });
    });
    writeFileSync(
        join(root, 'package.json'),
        JSON.stringify({
            scripts: {
                metro: 'node fixture.cjs',
                fail: 'node -e "console.error(\'fixture error output\'); process.exit(7)"',
            },
        }),
    );
    writeFileSync(
        join(root, 'fixture.cjs'),
        `
        const http = require('node:http');
        const server = http.createServer((req, res) => {
            res.setHeader('X-React-Native-Project-Root', encodeURI(process.cwd()));
            res.end('packager-status:running');
        });
        process.stdin.setRawMode(true);
        process.stdin.on('data', key => {
            if (key.toString() === 'r') console.log('fixture received reload');
            if (key[0] === 3) process.exit(0);
        });
        server.listen(Number(process.env.RCT_METRO_PORT), '127.0.0.1');
    `,
    );
    const ports = await Promise.all([reservePort(), reservePort()]);
    t.after(() => ports.forEach((server) => server.close()));
    const [daf, nav] = ports.map((server, i) => ({
        path: [i ? 'Navigator' : 'DAF', 'Mobile', 'Start Metro'],
        script: 'metro',
        port: server.address().port,
        project: '.',
    }));
    await assert.rejects(runner.start(nav), /Port in use/);
    assert.equal(ports[1].listening, true);
    assert.equal(runner.panes().length, 0);
    await Promise.all(
        ports.map((server) => new Promise((resolve) => server.close(resolve))),
    );
    const [first, secondStart] = await Promise.all([
        runner.start(nav),
        runner.start(nav),
    ]);
    assert.equal(first.id, secondStart.id);
    await runner.start(daf);
    const reopened = new TaskRunner(root);
    await eventually(
        async () =>
            (await reopened.list()).filter((task) => task.state === 'Ready')
                .length === 2,
        'Both Metro fixtures should be ready',
    );
    assert.deepEqual(await other.list(), []);
    await assert.rejects(other.start(nav), /Port in use/);
    const task = (await reopened.list()).find(
        (task) => task.product === 'Navigator',
    );
    assert.equal((await reopened.start(nav)).id, task.id);
    assert.match(reopened.attachCommand(task), /attach-session/);
    await t.test(
        'terminal search, reattachment and closing the terminal window',
        async () => {
            cpSync(
                join(repo, 'packages/mobile-app/scripts/tui'),
                join(root, 'packages/mobile-app/scripts/tui'),
                { recursive: true },
            );
            const manifest = JSON.parse(
                readFileSync(join(root, 'package.json')),
            );
            manifest.scripts.tui = scripts().tui;
            writeFileSync(join(root, 'package.json'), JSON.stringify(manifest));
            const outer = [
                '-L',
                runner.namespace + '-terminal',
                '-f',
                '/dev/null',
            ];
            const terminal = (...args) =>
                execFileSync('tmux', [...outer, ...args], { encoding: 'utf8' });
            const send = (...keys) =>
                terminal('send-keys', '-t', 'menu', ...keys);
            const waitFor = (text) =>
                eventually(
                    () =>
                        terminal('capture-pane', '-p', '-t', 'menu').includes(
                            text,
                        ),
                    text,
                );
            const artifacts = join(root, 'eas-artifacts');
            mkdirSync(artifacts);
            mkdirSync(join(artifacts, 'folder.apk'));
            for (const [index, name] of [
                'older.apk',
                'new build.aab',
                'apple.IPA',
                'ignore.txt',
            ].entries()) {
                const path = join(artifacts, name);
                writeFileSync(path, '');
                utimesSync(path, index + 1, index + 1);
            }
            try {
                terminal(
                    'new-session',
                    '-d',
                    '-s',
                    'menu',
                    '-x',
                    '64',
                    '-y',
                    '22',
                    '-c',
                    root,
                    '-e',
                    `DAF_EAS_LOCAL_BUILD_ROOT=${root}`,
                    '--',
                    'npm',
                    'run',
                    'tui',
                );
                await waitFor('› Commands');
                for (const [query, selected, excluded] of [
                    ['navigator submit staging', 'new build.aab', 'apple.IPA'],
                    ['daf submit ios staging', 'apple.IPA', 'new build.aab'],
                ]) {
                    send('/');
                    await waitFor('Search commands');
                    terminal('send-keys', '-t', 'menu', '-l', query);
                    await waitFor('/ ' + query);
                    send('Enter');
                    await waitFor(selected);
                    const list = terminal('capture-pane', '-p', '-t', 'menu');
                    assert.ok(!list.includes(excluded));
                    assert.doesNotMatch(list, /folder\.apk|ignore\.txt/);
                    if (selected.endsWith('.aab')) {
                        assert.ok(
                            list.indexOf(selected) < list.indexOf('older.apk'),
                        );
                    } else {
                        assert.ok(!list.includes('older.apk'));
                    }
                    send('Enter');
                    await waitFor('› Run command');
                    const preview = terminal(
                        'capture-pane',
                        '-p',
                        '-t',
                        'menu',
                    ).replaceAll('\n', '');
                    assert.ok(
                        preview.includes('--path ' + join(artifacts, selected)),
                        preview,
                    );
                    send('Escape');
                    await waitFor('Newest first');
                    send('Escape');
                    await waitFor('/ ' + query);
                    send('Escape');
                    await waitFor('› Commands');
                }
                send('/');
                await waitFor('Search commands');
                terminal(
                    'send-keys',
                    '-t',
                    'menu',
                    '-l',
                    'workspace navigator',
                );
                await waitFor('/ workspace navigator');
                send('Enter');
                await waitFor('$ npm run -w apps/navigator/mobile test');
                send('Left');
                await waitFor('/ workspace navigator');
                send('Left');
                await waitFor('› Commands');
                send('Down', 'Enter');
                await waitFor('Navigator Metro · Ready');
                send('Down', 'Enter');
                await waitFor('› Open console');
                send('Enter');
                await eventually(
                    () =>
                        execFileSync(
                            'tmux',
                            [
                                ...runner.args,
                                'list-clients',
                                '-F',
                                '#{session_name}',
                            ],
                            { encoding: 'utf8' },
                        ).includes(task.session),
                    'Attach the actual terminal to Navigator',
                );
                send('r');
                await eventually(
                    () =>
                        reopened
                            .recentOutput(task)
                            .includes('fixture received reload'),
                    'Interactive input reaches the task',
                );
            } finally {
                spawnSync('tmux', [...outer, 'kill-server']);
            }
            assert.equal(
                (await reopened.list()).filter((item) => item.state === 'Ready')
                    .length,
                2,
            );
        },
    );
    await reopened.stop(task);
    assert.equal(portFree(nav.port), true);
    assert.equal(
        (await reopened.list()).find((task) => task.product === 'DAF').state,
        'Ready',
    );
    const restarted = await reopened.start(nav);
    assert.notEqual(restarted.id, task.id);
    await reopened.stop(task);
    await eventually(
        async () =>
            (await reopened.list()).some(
                (item) => item.id === restarted.id && item.state === 'Ready',
            ),
        'A stale task handle leaves the restarted service running',
    );
    const failed = await reopened.start({
        path: ['Navigator', 'Mobile', 'Fail'],
        script: 'fail',
    });
    const history = await eventually(
        async () =>
            (await reopened.list()).find(
                (item) => item.id === failed.id && item.recentOutput,
            ),
        'Archive a completed task without an attached client',
    );
    assert.equal(history.exitCode, 7);
    assert.match(history.recentOutput, /fixture error output/);
    for (const active of reopened
        .panes()
        .filter((item) => item.state !== 'Exited')) {
        await reopened.stop(active);
    }
    execFileSync('tmux', [...runner.args, 'kill-server']);
    assert.equal(
        (await new TaskRunner(root).list()).find(
            (item) => item.id === failed.id,
        ).exitCode,
        7,
    );
    await t.test('restart Navigator when it is the only session', async () => {
        const single = await reopened.start(nav);
        await eventually(
            async () =>
                (await reopened.list()).some(
                    (item) => item.id === single.id && item.state === 'Ready',
                ),
            'Navigator starts alone',
        );
        await reopened.stop(single);
        const next = await reopened.start(nav);
        assert.notEqual(next.id, single.id);
        await eventually(
            async () =>
                (await reopened.list()).some(
                    (item) => item.id === next.id && item.state === 'Ready',
                ),
            'Navigator restarts after its last pane exits',
        );
        await reopened.stop(next);
    });
});

test('Navigator shortcuts stay in their workspace and target Android profiles', () => {
    const workspace = 'apps/navigator/mobile';
    const app = scripts(workspace);
    const root = scripts();
    for (const [name, command] of Object.entries(root)) {
        if (!name.startsWith('navigator:')) continue;
        const match = command.match(
            /^npm run -w apps\/navigator\/mobile (\S+) --$/,
        );
        assert.ok(match && app[match[1]], name);
    }
    const { build } = JSON.parse(
        readFileSync(join(repo, workspace, 'eas.json')),
    );
    for (const environment of ['local', 'staging', 'production']) {
        const key = 'prebuild:' + environment;
        assert.ok(
            catalog.some((action) => action.script === 'navigator:' + key),
        );
        assert.match(app[key], /prebuild --clean --platform android$/);
        if (environment === 'local') continue;
        for (const suffix of ['', '-apk']) {
            const profile = environment + suffix;
            const script = 'build:android:' + profile;
            assert.ok(
                catalog.some(
                    (action) => action.script === 'navigator:' + script,
                ),
            );
            assert.ok(app[script].includes('APP_ENV=' + environment));
            assert.ok(app[script].includes('--profile ' + profile + ' '));
            assert.equal(
                build[profile].android.buildType,
                suffix ? 'apk' : 'app-bundle',
            );
        }
    }
    assert.match(app['android:no-bundler'], /8082\/status/);
    assert.match(app['android:no-bundler'], /packager-status:running/);
    assert.match(
        app['android:no-bundler'],
        /expo run:android --port 8082 --device/,
    );
    assert.doesNotMatch(app['android:no-bundler'], /--no-bundler/);
});
