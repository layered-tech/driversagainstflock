import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { URL } from 'node:url';
import {
    displayScale,
    pulseFrames,
    pulseSeconds,
    trafficSummary,
} from '../Components/Operations/display.js';
import {
    time,
    usageInterval,
    usageTicks,
} from '../Components/Operations/format.js';

test('service flow speeds up with demand and stops without activity', () => {
    for (const rate of [null, undefined, 0, -1, NaN]) {
        assert.equal(pulseSeconds(rate), null);
    }
    const periods = [0.1, 1, 10, 100, 1000].map(pulseSeconds);
    assert.ok(periods.every((period, i) => !i || period < periods[i - 1]));
    assert.equal(pulseSeconds(1 / 1440), 24);
    assert.equal(pulseSeconds(1000000), 0.55);
});

test('pulse markers follow stretched wires from both sides and rest between trips', () => {
    const path = {
        getTotalLength: () => 150,
        getPointAtLength: (x) => ({ x, y: 150 }),
    };
    for (const mirrored of [false, true]) {
        const frames = pulseFrames(path, 240, 360, mirrored);
        assert.equal(
            frames[0].transform,
            `translate(${mirrored ? 240 : 0}px, 180px) rotate(0rad)`,
        );
        assert.equal(frames[0].opacity, 0);
        assert.equal(frames[1].opacity, 1);
        const arrival = frames.at(-2);
        assert.equal(arrival.transform, 'translate(120px, 180px) rotate(0rad)');
        assert.equal(arrival.offset, 120 / 400);
        assert.equal(arrival.opacity, 0);
        assert.deepEqual(frames.at(-1), { ...arrival, offset: 1 });
    }
});

test('pulse timing accounts for the rendered length of each leg of a bend', () => {
    const path = {
        getTotalLength: () => 120,
        getPointAtLength: (distance) => ({
            x: Math.min(distance, 60),
            y: Math.max(0, distance - 60),
        }),
    };
    const frames = pulseFrames(path, 900, 1800, false);
    assert.equal(frames[10].offset, 1 / 3);
    assert.equal(frames.at(-1).offset, 1);
    assert.ok(
        frames.every((frame, i) => !i || frame.offset > frames[i - 1].offset),
    );
    assert.ok(frames.every((frame) => !/NaN|Infinity/.test(frame.transform)));
});

test('traffic summaries preserve the four chart divisions and error marker positions', () => {
    assert.deepEqual(trafficSummary([]), {
        requests: 0,
        duration: 0,
        clientErrors: 0,
        serverErrors: 0,
        markers: [],
        scale: 4,
    });
    assert.deepEqual(
        trafficSummary([
            { requests: 5, duration: 30, clientErrors: 1, serverErrors: 2 },
            { requests: 123, duration: 456, clientErrors: 4, serverErrors: 0 },
            { requests: 20, duration: 150, clientErrors: 0, serverErrors: 1 },
        ]),
        {
            requests: 148,
            duration: 636,
            clientErrors: 5,
            serverErrors: 3,
            markers: [0, 2],
            scale: 160,
        },
    );
});

test('dashboard timestamps use the local 24-hour clock and tolerate missing readings', () => {
    const localTime = new Date(2026, 5, 1, 6, 7, 8);
    assert.equal(time(localTime.getTime() / 1000), '06:07:08');
    assert.equal(time(undefined), '—');
    assert.equal(time(null), '—');
});

function viewport(innerWidth, innerHeight) {
    return { innerWidth, innerHeight, screen: { width: 1920, height: 1080 } };
}

test('an operations kiosk fits the TV without entering DOM fullscreen', () => {
    assert.equal(displayScale(viewport(1920, 1080), false), 1);
    assert.equal(displayScale(viewport(1920, 960), false), null);
    assert.equal(displayScale(viewport(1800, 1080), false), null);
});

test('kiosk detection survives zoom without treating a maximized tab as fullscreen', () => {
    const windowSize = { outerWidth: 1920, outerHeight: 1080 };
    const zoomed = { ...viewport(1536, 864), ...windowSize };
    assert.equal(displayScale(zoomed, false), 1);
    assert.equal(displayScale({ ...zoomed, innerHeight: 784 }, false), null);
});

test('fullscreen preserves browser zoom until the grid needs to reflow', () => {
    for (const zoom of [0.9, 1, 1.1, 1.25, 1.5]) {
        const screen = viewport(
            Math.round(1920 / zoom),
            Math.round(1080 / zoom),
        );
        assert.equal(displayScale(screen, true), 1);
    }
    assert.equal(displayScale(viewport(1097, 617), true), null);
});

test('fullscreen keeps the same grid at TV resolutions and scaled Pi sizes', () => {
    for (const [width, height] of [
        [1280, 720],
        [1920, 1080],
        [2182, 1227],
        [3840, 2160],
        [3440, 1440],
    ]) {
        const scale = displayScale(
            {
                innerWidth: width,
                innerHeight: height,
                screen: { width, height },
            },
            true,
        );
        assert.ok(scale > 0);
        assert.ok(width / scale >= 1920);
        assert.ok(height / scale >= 960);
        assert.ok(width / scale === 1920 || height / scale === 960);
    }
});

test('small and portrait screens retain the scrolling layout', () => {
    assert.equal(displayScale(viewport(844, 390), true), null);
    assert.equal(displayScale(viewport(1080, 1920), true), null);
});

test('dashboard requests support cancellation without a timer', async () => {
    for (const path of [
        '../Pages/Operations.vue',
        '../Components/Operations/MobileUsage.vue',
    ]) {
        const source = await readFile(new URL(path, import.meta.url), 'utf8');
        assert.doesNotMatch(source, /AbortSignal\.timeout/);
        assert.match(source, /\.abort\(\)/);
    }
});

test('fullscreen inherits the dashboard palette', async () => {
    const source = await readFile(
        new URL('../Pages/Operations.vue', import.meta.url),
        'utf8',
    );
    const wall = source.match(/\.operations\.wall\s*\{([^}]+)\}/)[1];
    assert.doesNotMatch(
        wall,
        /--(?:surface-page|panel|border|text-secondary):/,
    );
});

test('usage bars follow aligned intervals and mark the unfinished bucket', () => {
    const at = Date.UTC(2026, 11, 25, 21, 31, 44) / 1000;
    const stamp = (hour, minute) =>
        time(Date.UTC(2026, 11, 25, hour, minute) / 1000).slice(0, 5);
    assert.equal(usageInterval(at, 24, 29), stamp(9, 36) + '–' + stamp(10, 0));
    assert.equal(usageInterval(at, 24, 0), stamp(21, 12) + '–now');
    assert.equal(usageInterval(at, 1, 1), stamp(21, 30) + '–' + stamp(21, 31));
});

test('usage time labels mark the first, middle thirds and latest bar starts', () => {
    const at = Date.UTC(2026, 11, 25, 21, 31, 44) / 1000;
    assert.deepEqual(
        usageTicks(at, 24, 30),
        [
            [9, 36],
            [13, 36],
            [17, 12],
            [21, 12],
        ].map(([h, m]) =>
            time(Date.UTC(2026, 11, 25, h, m) / 1000).slice(0, 5),
        ),
    );
});
