import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as session from '../../auto-play-session-state.js';
import { loadTourModule } from './tour-test-helpers.mjs';

test('only the focused phone map requests keep-awake for free drive and route guidance', () => {
    const source = readFileSync(
        new URL('../../map-screen.js', import.meta.url),
        'utf8',
    );
    assert.match(
        source,
        /\{screenIsFocused \? \(\s*<>\s*\{isDrivingMode \? <DrivingKeepAwake \/> : null\}/,
    );
});

test('a connected car suppresses keep-awake even when its map is hidden', (t) => {
    t.after(() => session.setAutoPlaySessionConnected(false));
    const keepAwake = t.mock.fn();
    const { DrivingKeepAwake } = loadTourModule(
        new URL('../driving-keep-awake.js', import.meta.url),
        {
            '../auto-play-session-state': session,
            'expo-keep-awake': { useKeepAwake: keepAwake },
            react: {
                useSyncExternalStore(subscribe, getSnapshot) {
                    assert.equal(
                        subscribe,
                        session.addAutoPlaySessionStateListener,
                    );
                    return getSnapshot();
                },
            },
        },
    );

    DrivingKeepAwake().type();
    assert.equal(keepAwake.mock.callCount(), 1);

    session.setAutoPlaySessionConnected(true);
    assert.equal(DrivingKeepAwake(), null);
    session.setAutoPlaySessionRenderState('didAppear');
    assert.equal(DrivingKeepAwake(), null);
    session.setAutoPlaySessionRenderState('didDisappear');
    assert.equal(DrivingKeepAwake(), null);

    session.setAutoPlaySessionConnected(false);
    DrivingKeepAwake().type();
    assert.equal(keepAwake.mock.callCount(), 2);
});
