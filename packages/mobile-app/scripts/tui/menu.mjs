import { emitKeypressEvents } from 'node:readline';
import { stdin, stdout } from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';
import { stripVTControlCharacters } from 'node:util';

const clean = (text) =>
    stripVTControlCharacters(String(text)).replace(/\p{Cc}/gu, ' ');

export function startTerminal() {
    if (!stdin.isTTY || !stdout.isTTY)
        throw new Error('Run npm run tui in an interactive terminal.');
    emitKeypressEvents(stdin);
    stdout.write('\x1b[?1049h');
}

export function restoreTerminal() {
    if (stdin.isTTY) stdin.setRawMode(false);
    stdin.pause();
    if (stdout.isTTY) stdout.write('\x1b[?25h\x1b[?1049l');
}

// Hold the terminal only while a menu is visible. tmux needs the actual
// controlling terminal (including stdin) while its client is attached.
export function choose(screen, view, reload) {
    return new Promise((resolve) => {
        let closed = false;
        let timer;
        let index = Math.max(
            0,
            view.items.findIndex((item) => item.key === screen.focus),
        );
        const searching = screen.page === 'search';
        const reading = screen.page === 'output';
        let offset = screen.offset ?? Infinity;
        const width = () => Math.max(12, (stdout.columns || 80) - 2);
        const wrap = (line) =>
            clean(line).match(new RegExp('.{1,' + width() + '}', 'gu')) || [''];
        function draw() {
            const heading = view.title.flatMap(wrap);
            const info = (view.lines || []).flatMap(wrap);
            const rows = stdout.rows || 24;
            const height = Math.max(
                1,
                rows - heading.length - 5 - (reading ? 0 : info.length),
            );
            index = Math.min(index, Math.max(0, view.items.length - 1));
            const start = Math.max(
                0,
                Math.min(
                    index - Math.floor(height / 2),
                    view.items.length - height,
                ),
            );
            const visible = view.items.slice(start, start + height);
            offset = Math.max(0, Math.min(offset, info.length - height));
            const body = reading ? info.slice(offset, offset + height) : info;
            const hint = reading
                ? '↑↓ Scroll   PgUp/PgDn   ←/Esc Back'
                : searching
                  ? 'Type to search   ↑↓ Select   Enter Open   ←/Esc Back'
                  : '↑↓ Select   Enter Open   ←/Esc Back   / Search   q Quit';
            const lines = [
                ...heading.map((line) => '\x1b[1m' + line + '\x1b[0m'),
                '',
                ...body,
                ...(body.length && visible.length ? [''] : []),
                ...visible.map(
                    (item, i) =>
                        (start + i === index ? '› \x1b[7m' : '  ') +
                        clean(item.label).slice(0, width() - 1) +
                        '\x1b[0m',
                ),
                '',
                ...wrap(hint),
            ];
            stdout.write('\x1b[?25l\x1b[H\x1b[2J' + lines.join('\r\n'));
        }
        function finish(event) {
            closed = true;
            clearTimeout(timer);
            stdin.off('keypress', onKey);
            stdout.off('resize', draw);
            stdin.setRawMode(false);
            stdin.pause();
            stdout.write('\x1b[?25h');
            screen.focus = view.items[index]?.key;
            screen.offset = offset;
            resolve(event);
        }
        function onKey(text, key = {}) {
            if (key.name === 'left' || key.name === 'escape')
                return finish('back');
            if (key.ctrl && key.name === 'c') return finish('quit');
            if (key.name === 'return') {
                if (reading) return finish('back');
                if (view.items[index]) return finish(view.items[index]);
                return;
            }
            if (['up', 'down', 'pageup', 'pagedown'].includes(key.name)) {
                const step = { up: -1, down: 1, pageup: -10, pagedown: 10 }[
                    key.name
                ];
                if (reading) offset += step;
                else index = Math.max(0, index + step);
                draw();
                return;
            }
            if (searching) {
                if (key.name === 'backspace')
                    screen.query = [...screen.query].slice(0, -1).join('');
                else if (
                    text &&
                    !key.ctrl &&
                    !key.meta &&
                    !/\p{Cc}/u.test(text)
                )
                    screen.query += text;
                else return;
                view = view.filter(screen.query);
                index = 0;
                draw();
                return;
            }
            if (text === 'q') return finish('quit');
            if (text === '/') return finish('search');
        }
        async function refresh() {
            let next;
            try {
                next = await reload();
            } catch (error) {
                next = { ...view, lines: [error.message] };
            }
            if (closed) return;
            const selected = view.items[index]?.key;
            const changed = JSON.stringify(view) !== JSON.stringify(next);
            view = next;
            const position = view.items.findIndex(
                (item) => item.key === selected,
            );
            if (position >= 0) index = position;
            if (changed) draw();
            if (view.refresh) timer = setTimeout(refresh, 1500);
        }
        if (view.refresh) timer = setTimeout(refresh, 1500);
        stdin.setRawMode(true);
        stdin.on('keypress', onKey);
        stdout.on('resize', draw);
        stdin.resume();
        draw();
    });
}
