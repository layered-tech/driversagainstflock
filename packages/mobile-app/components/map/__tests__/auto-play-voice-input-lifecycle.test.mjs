import assert from 'node:assert/strict';
import test from 'node:test';
import { createAndroidAutoPlatform } from '@shared/automotive/android-auto-platform.js';

test('Android routes typed voice intents and looks up stops without replacing the destination', () => {
    const calls = [];
    const location = { latitude: 43, longitude: -88 };
    let listener;
    createAndroidAutoPlatform({}).registerPlatformListeners({
        autoPlayModule: {
            HybridAutoPlay: { addListenerRenderState() {} },
            HybridAndroidAutoNavigation: {
                addListenerNavigationIntent(callback) {
                    listener = callback;
                    callback({ query: 'Home', intent: 'navigation' });
                },
            },
        },
        onVoiceNavigation: (...args) => calls.push(args),
    });
    listener({ location, intent: 'directions' });
    listener({ location, query: 'Coffee', intent: 'search' });
    listener({ location, query: 'Charging', intent: 'add_a_stop' });
    assert.deepEqual(calls, [
        [undefined, 'Home', 'navigation'],
        [location, undefined, 'directions'],
        [location, 'Coffee', 'search'],
        [location, 'Charging', 'search'],
    ]);
});
