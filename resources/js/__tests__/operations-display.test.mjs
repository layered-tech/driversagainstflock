import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { URL } from 'node:url';
import {
    displayScale,
    pulseSeconds,
} from '../Components/Operations/display.js';

test('service flow speeds up with demand and stops without activity', () => {
    for (const rate of [null, undefined, 0, -1, NaN]) {
        assert.equal(pulseSeconds(rate), null);
    }
    const periods = [0.1, 1, 10, 100, 1000].map(pulseSeconds);
    assert.ok(periods.every((period, i) => !i || period < periods[i - 1]));
    assert.equal(pulseSeconds(1 / 1440), 24);
    assert.equal(pulseSeconds(1000000), 0.55);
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
