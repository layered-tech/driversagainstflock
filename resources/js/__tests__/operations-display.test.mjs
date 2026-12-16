import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { URL } from 'node:url';
import { displayScale } from '../Components/Operations/display.js';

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

test('TV panels stay distinct from the background and secondary text stays readable', async () => {
    const source = await readFile(
        new URL('../Pages/Operations.vue', import.meta.url),
        'utf8',
    );
    const palette = source.match(/\.operations\.wall\s*\{([^}]+)\}/)[1];
    const colors = Object.fromEntries(
        Array.from(
            palette.matchAll(/--([\w-]+):\s*#([\da-f]{6});/gi),
            ([, name, hex]) => [name, hex],
        ),
    );

    function luminance(hex) {
        const [r, g, b] = hex.match(/../g).map((channel) => {
            const value = parseInt(channel, 16) / 255;
            return value <= 0.04045
                ? value / 12.92
                : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    function contrast(lighter, darker) {
        return (
            (luminance(colors[lighter]) + 0.05) /
            (luminance(colors[darker]) + 0.05)
        );
    }
    assert.ok(contrast('panel', 'surface-page') >= 1.2);
    assert.ok(contrast('border-strong', 'surface-page') >= 3);
    assert.ok(contrast('text-secondary', 'panel') >= 7);
});
