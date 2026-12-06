import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    realpathSync,
    renameSync,
    writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, URL } from 'node:url';
import { npmArgs } from './catalog.mjs';

const config = fileURLToPath(new URL('./tmux.conf', import.meta.url));
const archiver = fileURLToPath(new URL('./archive.mjs', import.meta.url));
const format =
    '#{session_name}\t#{pane_id}\t#{pane_dead}\t#{pane_dead_status}\t#{pane_dead_signal}\t#{DAF_TUI_META}';

function tmux(args, options = {}) {
    const result = spawnSync('tmux', args, { encoding: 'utf8', ...options });
    if (result.error?.code === 'ENOENT')
        throw new Error('Install tmux and run npm run tui again.');
    if (result.error) throw result.error;
    return result;
}

function output(result) {
    if (result.status !== 0)
        throw new Error(result.stderr?.trim() || 'tmux command failed.');
    return result.stdout.trimEnd();
}

function decodePane(line) {
    const [session, pane, dead, status, signal, encoded] = line.split('\t');
    if (!encoded) return null;
    const meta = JSON.parse(Buffer.from(encoded, 'base64url').toString());
    return {
        ...meta,
        session,
        pane,
        state: dead === '1' ? 'Exited' : meta.port ? 'Starting' : 'Running',
        exitCode: status === '' ? null : Number(status),
        signal: signal || null,
    };
}

function capture(args, pane) {
    return output(
        tmux([...args, 'capture-pane', '-p', '-J', '-S', '-100', '-t', pane]),
    ).trimEnd();
}

// tmux runs this hook even when every TUI has disconnected. Save the final
// screen before releasing the dead pane so quick failures are still readable.
export function archiveSession(socket, session) {
    if (!session.startsWith('run-')) return;
    const args = ['-S', socket];
    const target = ['-t', '=' + session + ':'];
    const result = tmux([...args, 'display-message', '-p', ...target, format]);
    if (result.status !== 0) return;
    const task = decodePane(result.stdout.trimEnd());
    if (!task || task.state !== 'Exited' || session !== 'run-' + task.id)
        return;
    const filename = join(task.history, task.id + '.json');
    const temp = filename + '.' + randomUUID();
    const recentOutput = capture(args, task.pane);
    mkdirSync(task.history, { recursive: true, mode: 0o700 });
    writeFileSync(temp, JSON.stringify({ ...task, recentOutput }), {
        mode: 0o600,
    });
    renameSync(temp, filename);
    tmux([...args, 'kill-pane', '-t', task.pane]);
}

export function portFree(port) {
    // A wildcard bind can succeed beside a specific-address listener on BSD.
    // Inspect listeners on all interfaces without opening connections to them.
    const result = spawnSync(
        'lsof',
        ['-nP', '-a', '-iTCP:' + port, '-sTCP:LISTEN', '-t'],
        { encoding: 'utf8' },
    );
    if (result.error?.code === 'ENOENT')
        throw new Error('Install lsof to check Metro ports.');
    if (result.error) throw result.error;
    if (result.status === 1 && !result.stderr.trim()) return true;
    if (result.stdout.trim()) return false;
    throw new Error(result.stderr.trim() || 'Could not check port ' + port);
}

async function metroReady(task) {
    try {
        const response = await globalThis.fetch(
            `http://127.0.0.1:${task.port}/status`,
            {
                signal: globalThis.AbortSignal.timeout(1500),
                redirect: 'error',
            },
        );
        return (
            response.ok &&
            decodeURI(
                response.headers.get('x-react-native-project-root') || '',
            ) === task.project &&
            (await response.text()).trim() === 'packager-status:running'
        );
    } catch {
        return false;
    }
}

export class TaskRunner {
    constructor(root) {
        this.root = realpathSync(root);
        const hash = createHash('sha256')
            .update(this.root)
            .digest('hex')
            .slice(0, 20);
        this.namespace = 'daf-tui-' + hash;
        this.args = ['-L', this.namespace, '-f', config];
        this.history = join(
            process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'),
            'daf-tui',
            hash,
        );
    }

    panes() {
        const result = tmux([...this.args, 'list-panes', '-a', '-F', format]);
        if (
            result.status !== 0 &&
            /no server running|No such file or directory|no sessions/.test(
                result.stderr,
            )
        )
            return [];
        return output(result).split('\n').map(decodePane).filter(Boolean);
    }

    async list() {
        const tasks = new Map();
        // Read live panes first. The exit hook writes history before removing a pane.
        const panes = this.panes();
        if (existsSync(this.history)) {
            for (const file of readdirSync(this.history).filter((name) =>
                name.endsWith('.json'),
            )) {
                const task = JSON.parse(
                    readFileSync(join(this.history, file), 'utf8'),
                );
                tasks.set(task.id, task);
            }
        }
        for (const task of await Promise.all(
            panes.map(async (task) => {
                if (task.state === 'Starting' && (await metroReady(task)))
                    task.state = 'Ready';
                return task;
            }),
        )) {
            if (!tasks.has(task.id)) tasks.set(task.id, task);
        }
        return [...tasks.values()].sort((a, b) => b.started - a.started);
    }

    async start(action) {
        const product = action.path[0];
        const id = randomUUID();
        const session = action.port
            ? 'metro-' + product.toLowerCase()
            : 'run-' + id;
        if (action.port) {
            const existing = this.panes().find(
                (task) => task.session === session,
            );
            if (existing && existing.state !== 'Exited') return existing;
            if (!portFree(action.port)) {
                // Another TUI may have won the start while this one checked the port.
                const current = this.panes().find(
                    (task) =>
                        task.session === session && task.state !== 'Exited',
                );
                if (current) return current;
                throw new Error(`Port in use · port ${action.port}`);
            }
            if (existing) {
                this.whenCurrent(existing, 'kill-pane -t ' + existing.pane);
            }
        }
        const args = npmArgs(action);
        const task = {
            id,
            session,
            product,
            label: action.port ? product + ' Metro' : action.path.join(' › '),
            started: Date.now(),
            command: ['npm', ...args].join(' '),
            cwd: this.root,
            port: action.port,
            project: action.port ? join(this.root, action.project) : undefined,
            history: this.history,
        };
        const meta = Buffer.from(JSON.stringify(task)).toString('base64url');
        const flags = [
            '-e',
            'DAF_TUI_META=' + meta,
            '-e',
            'DAF_TUI_ID=' + id,
            '-e',
            'DAF_TUI_NODE=' + process.execPath,
            '-e',
            'DAF_TUI_ARCHIVE=' + archiver,
        ];
        if (action.port) flags.push('-e', 'RCT_METRO_PORT=' + action.port);
        const result = tmux([
            ...this.args,
            'new-session',
            '-d',
            '-s',
            session,
            '-n',
            product,
            '-c',
            this.root,
            ...flags,
            '--',
            'npm',
            ...args,
        ]);
        if (
            action.port &&
            result.status !== 0 &&
            result.stderr.includes('duplicate session')
        ) {
            const existing = this.panes().find(
                (task) => task.session === session,
            );
            if (existing) return existing;
        }
        output(result);
        return task;
    }

    whenCurrent(task, command) {
        // A different terminal may have stopped and restarted Metro on this name.
        const result = tmux([
            ...this.args,
            'if-shell',
            '-t',
            '=' + task.session + ':',
            '-F',
            `#{==:#{DAF_TUI_ID},${task.id}}`,
            command,
        ]);
        if (
            result.status !== 0 &&
            !/can't find|no server running|No such file or directory/.test(
                result.stderr,
            )
        )
            output(result);
    }

    async stop(task) {
        const current = this.panes().find((item) => item.id === task.id);
        if (!current) {
            return task.port && !portFree(task.port)
                ? `Task already exited · port ${task.port} is in use`
                : 'Task already exited';
        }
        if (current.state !== 'Exited') {
            this.whenCurrent(current, 'send-keys -t ' + current.pane + ' C-c');
        }
        const deadline = Date.now() + 10000;
        do {
            const pane = this.panes().find((item) => item.id === task.id);
            if (!pane || pane.state === 'Exited') {
                if (!task.port) return 'Stopped';
                if (portFree(task.port))
                    return `Stopped · port ${task.port} is free`;
            }
            await delay(200);
        } while (Date.now() < deadline);
        const running = this.panes().some(
            (item) => item.id === task.id && item.state !== 'Exited',
        );
        throw new Error(
            running
                ? `${task.label} is still running. Open its console to inspect it.`
                : `Task exited. Port in use · port ${task.port}`,
        );
    }

    attachCommand(task) {
        return `tmux -L ${this.namespace} attach-session -t '=${task.session}'`;
    }

    attach(task) {
        const env = { ...process.env };
        delete env.TMUX;
        const result = tmux(
            [...this.args, 'attach-session', '-t', '=' + task.session],
            { stdio: 'inherit', env },
        );
        if (
            result.status !== 0 &&
            this.panes().some(
                (item) => item.id === task.id && item.state !== 'Exited',
            )
        ) {
            throw new Error(
                'Could not open the console. Use the tmux attach command shown in task details.',
            );
        }
    }

    recentOutput(task) {
        if (task.recentOutput !== undefined) return task.recentOutput;
        try {
            return capture(this.args, task.pane);
        } catch (error) {
            const file = join(this.history, task.id + '.json');
            if (existsSync(file))
                return JSON.parse(readFileSync(file, 'utf8')).recentOutput;
            throw error;
        }
    }
}
