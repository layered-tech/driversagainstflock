import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(
    new URL('../../auto-play-compass-images.js', import.meta.url),
    'utf8',
);

function createHarness() {
    const context = vm.createContext();
    vm.runInContext(source.replaceAll('export ', ''), context);
    return context;
}

test('each compass heading has a distinct codepoint for both native renderers', () => {
    const context = createHarness();
    for (let direction = 0; direction < 32; direction++) {
        assert.equal(
            context.getAutoPlayCompassNeedleCodepoint(direction),
            0xe900 + direction,
        );
    }
    assert.equal(context.getAutoPlayCompassNeedleCodepoint(-1), 0xe91f);
    assert.equal(context.getAutoPlayCompassNeedleCodepoint(32), 0xe900);
    assert.equal(context.getAutoPlayCompassNeedleCodepoint(NaN), 0xe900);
});

test('compass needle points north relative to the camera throughout a full rotation', () => {
    const context = createHarness();
    for (const [heading, direction] of [
        [0, 0],
        [90, 24],
        [180, 16],
        [270, 8],
        [360, 0],
        [-90, 8],
        [450, 24],
    ]) {
        assert.equal(
            context.getAutoPlayCompassNorthDirection(heading),
            direction,
        );
    }
    for (let index = 0; index < 32; index++) {
        assert.equal(
            context.getAutoPlayCompassNorthDirection(index * 11.25),
            (32 - index) % 32,
        );
    }
});
