import assert from 'node:assert/strict';
import test from 'node:test';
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
    assert.equal(displayScale(zoomed, false), 0.8);
    assert.equal(displayScale({ ...zoomed, innerHeight: 784 }, false), null);
});

test('fullscreen keeps the same grid at TV resolutions and scaled Pi sizes', () => {
    for (const [width, height] of [
        [1280, 720],
        [1920, 1080],
        [2182, 1227],
        [3840, 2160],
        [3440, 1440],
    ]) {
        const scale = displayScale(viewport(width, height), true);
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
