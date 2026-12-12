import process from 'node:process';
import { readdir, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { catalog, npmArgs, resolveAction, searchCatalog } from './catalog.mjs';
import { choose, restoreTerminal, startTerminal } from './menu.mjs';
import { TaskRunner } from './sessions.mjs';

const runner = new TaskRunner(
    fileURLToPath(new URL('../../../../', import.meta.url)),
);
const stack = [{ page: 'home' }];
const push = (page, props = {}) => stack.push({ page, ...props });
const item = (label, select, key = label) => ({ label, select, key });
const back = () => {
    if (stack.length > 1) stack.pop();
};
const preview = (action) =>
    push(action.extensions ? 'builds' : 'preview', { action });
const artifacts = join(
    process.env.DAF_EAS_LOCAL_BUILD_ROOT ||
        '/Volumes/PfeiferDev/DevCaches/chris/expo-builds',
    'eas-artifacts',
);

async function buildMenu(action) {
    const lines = [
        artifacts,
        'Newest first · Check the app and environment before submitting.',
    ];
    const builds = [];
    try {
        for (const entry of await readdir(artifacts, { withFileTypes: true })) {
            if (
                !entry.isFile() ||
                !action.extensions.includes(extname(entry.name).toLowerCase())
            )
                continue;
            const path = join(artifacts, entry.name);
            try {
                const { mtime } = await stat(path);
                builds.push({ path, name: entry.name, mtime });
            } catch (error) {
                if (error.code !== 'ENOENT') throw error;
            }
        }
        if (!builds.length)
            lines.push(`No ${action.extensions.join(' or ')} builds found.`);
    } catch (error) {
        lines.push(`Cannot read builds (${error.code}).`);
    }
    builds.sort((a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name));
    return {
        title: [action.path.join(' › ')],
        lines,
        items: [
            ...builds.map(({ path, name, mtime }) =>
                item(
                    `${mtime.toLocaleString()} · ${name}`,
                    () =>
                        push('preview', {
                            action: { ...action, args: ['--path', path] },
                        }),
                    path,
                ),
            ),
            item('Choose another source in EAS', () =>
                push('preview', { action }),
            ),
            item('Back', back),
        ],
    };
}

function stateText(task) {
    if (task.state === 'Exited') {
        if (task.signal) return `Exited · signal ${task.signal}`;
        return task.exitCode === null
            ? 'Exited'
            : `Exited · code ${task.exitCode}`;
    }
    return task.port ? `${task.state} · port ${task.port}` : task.state;
}

async function quit() {
    const tasks = (await runner.list()).filter(
        (task) => task.state !== 'Exited',
    );
    if (!tasks.length) stack.length = 0;
    else if (stack.at(-1).page !== 'quit') push('quit');
}

async function view(screen) {
    switch (screen.page) {
        case 'home':
            return {
                title: ['DAF / Navigator'],
                items: [
                    item('Commands', () => push('commands', { path: [] })),
                    item('Running tasks', () => push('tasks')),
                ],
            };
        case 'commands': {
            const matching = catalog.filter((action) =>
                screen.path.every((part, i) => action.path[i] === part),
            );
            const labels = [
                ...new Set(
                    matching.map((action) => action.path[screen.path.length]),
                ),
            ];
            return {
                title: [['Commands', ...screen.path].join(' › ')],
                items: labels.map((label) =>
                    item(label, () => {
                        const path = [...screen.path, label];
                        const leaf = matching.find(
                            (action) =>
                                action.path.length === path.length &&
                                action.path.at(-1) === label,
                        );
                        if (leaf) preview(leaf);
                        else push('commands', { path });
                    }),
                ),
            };
        }
        case 'search':
            return searchMenu(screen.query);
        case 'builds':
            return buildMenu(screen.action);
        case 'preview': {
            const tasks = await runner.list();
            const action = resolveAction(screen.action, tasks);
            const existing =
                action.port &&
                tasks.find(
                    (task) =>
                        task.product === action.path[0] &&
                        task.port === action.port &&
                        task.state !== 'Exited',
                );
            return {
                title: [action.path.join(' › ')],
                lines: [
                    `$ npm ${npmArgs(action).join(' ')}`,
                    `Directory  ${runner.root}`,
                    ...(action.note ? [action.note] : []),
                    ...(existing ? [stateText(existing)] : []),
                ],
                items: [
                    item(
                        existing ? 'Open existing console' : 'Run command',
                        async () => {
                            const task = await runner.start(action);
                            stack.pop();
                            push('task', { id: task.id });
                            runner.attach(task);
                        },
                    ),
                    item('Back', back),
                ],
            };
        }
        case 'tasks': {
            const tasks = await runner.list();
            const active = tasks.filter((task) => task.state !== 'Exited');
            const finished = tasks.filter((task) => task.state === 'Exited');
            return {
                title: ['Running tasks'],
                refresh: true,
                lines: active.length ? [] : ['No active tasks'],
                items: [
                    ...active.map(taskItem),
                    ...(finished.length
                        ? [
                              item(`Task history (${finished.length})`, () =>
                                  push('history'),
                              ),
                          ]
                        : []),
                ],
            };
        }
        case 'history': {
            const tasks = (await runner.list()).filter(
                (task) => task.state === 'Exited',
            );
            return {
                title: ['Task history'],
                items: tasks.map(taskItem),
                refresh: true,
            };
        }
        case 'task': {
            const task = (await runner.list()).find(
                (task) => task.id === screen.id,
            );
            if (!task)
                return { title: ['Task ended'], items: [item('Back', back)] };
            const active = task.state !== 'Exited';
            const output = runner.recentOutput(task);
            const lines = [
                stateText(task),
                '$ ' + task.command,
                'Directory  ' + task.cwd,
                'Started  ' + new Date(task.started).toLocaleString(),
            ];
            if (active)
                lines.push(
                    runner.attachCommand(task),
                    process.env.TMUX
                        ? 'Forward Ctrl-b through the outer tmux, then press d to detach.'
                        : 'In the console, press Ctrl-b then d to detach.',
                );
            if (!active && output)
                lines.push('', ...output.split('\n').slice(-3));
            return {
                title: [task.label],
                lines,
                refresh: active,
                items: [
                    ...(active
                        ? [item('Open console', () => runner.attach(task))]
                        : []),
                    item('Recent output', () =>
                        push('output', { label: task.label, output }),
                    ),
                    ...(active
                        ? [
                              item('Stop', async () => {
                                  screen.notice = await runner.stop(task);
                              }),
                          ]
                        : []),
                    item('Back', back),
                ],
            };
        }
        case 'output':
            return {
                title: [screen.label, 'Recent output'],
                lines: (screen.output || 'No output yet').split('\n'),
                items: [],
            };
        case 'quit':
            return {
                title: ['Quit with active tasks?'],
                items: [
                    item('Leave running and quit', () => {
                        stack.length = 0;
                    }),
                    item('Stop tasks and quit', async () => {
                        const active = (await runner.list()).filter(
                            (task) => task.state !== 'Exited',
                        );
                        const results = await Promise.allSettled(
                            active.map((task) => runner.stop(task)),
                        );
                        const errors = results.filter(
                            (result) => result.status === 'rejected',
                        );
                        if (errors.length)
                            throw new Error(
                                errors
                                    .map((error) => error.reason.message)
                                    .join('\n'),
                            );
                        stack.length = 0;
                    }),
                    item('Cancel', back),
                ],
            };
    }
}

function taskItem(task) {
    return item(
        `${task.label} · ${stateText(task)}`,
        () => push('task', { id: task.id }),
        task.id,
    );
}

function searchMenu(query) {
    const actions = searchCatalog(query);
    return {
        title: ['Search commands', '/ ' + query],
        lines: actions.length ? [] : ['No matching commands'],
        items: actions.map((action) =>
            item(action.path.join(' › '), () => preview(action)),
        ),
        filter: searchMenu,
    };
}

async function main() {
    startTerminal();
    try {
        // Discover the checkout's sessions before offering commands.
        runner.panes();
        while (stack.length) {
            const screen = stack.at(-1);
            const load = async () => {
                const menu = await view(screen);
                if (screen.notice)
                    menu.lines = [...(menu.lines || []), screen.notice];
                return menu;
            };
            const event = await choose(screen, await load(), load);
            try {
                if (event === 'back') back();
                else if (event === 'quit') await quit();
                else if (event === 'search') push('search', { query: '' });
                else {
                    screen.notice = '';
                    await event.select();
                }
            } catch (error) {
                stack.at(-1).notice = error.message;
            }
        }
    } finally {
        restoreTerminal();
    }
}

main().catch((error) => {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
});
