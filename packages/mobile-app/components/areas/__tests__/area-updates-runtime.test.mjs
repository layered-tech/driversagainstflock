import assert from 'node:assert/strict';
import test from 'node:test';
import { loadTourModule } from '../../map/__tests__/tour-test-helpers.mjs';
import { notificationRoute } from '../area-geometry.js';

test('Area subscriptions own one listener per event from mount through resume and cleanup', async () => {
    const handlers = new Map();
    function subscribe(name, handler) {
        assert.equal(handlers.has(name), false);
        handlers.set(name, handler);
        return { remove: () => handlers.delete(name) };
    }
    const routes = [];
    const registrations = [];
    const refreshes = [];
    let watchUpdates = 0,
        cleared = 0;
    const response = {
        notification: {
            request: {
                identifier: 'test-notification',
                content: { data: { area_id: 2, change_id: 7 } },
            },
        },
    };
    const { startAreaUpdates } = loadTourModule(
        new URL('../area-updates-runtime.js', import.meta.url),
        {
            'expo-router': { router: { push: (route) => routes.push(route) } },
            'react-native': {
                AppState: {
                    currentState: 'active',
                    addEventListener: subscribe,
                },
            },
            './area-geometry': { notificationRoute },
            './areas-api': { hasAreaDevice: async () => true },
            './area-notifications': {
                registerAreaNotifications: async (options) =>
                    registrations.push(options),
                notificationsModule: () => ({
                    setNotificationHandler() {},
                    getLastNotificationResponseAsync: async () => response,
                    clearLastNotificationResponseAsync: () => {
                        cleared++;
                    },
                    addNotificationReceivedListener: (handler) =>
                        subscribe('received', handler),
                    addNotificationResponseReceivedListener: (handler) =>
                        subscribe('response', handler),
                    addPushTokenListener: (handler) =>
                        subscribe('token', handler),
                }),
            },
        },
    );
    const stop = startAreaUpdates(
        (options) => refreshes.push(options),
        () => {
            watchUpdates++;
        },
    );
    try {
        handlers.get('response')(response);
        await new Promise((done) => setImmediate(done));
        assert.deepEqual(routes, ['/areas/2/change?changeId=7']);
        assert.equal(cleared, 1);
        handlers.get('change')('background');
        handlers.get('change')('active');
        handlers.get('received')();
        handlers.get('token')('rotated-token');
        await new Promise((done) => setImmediate(done));
        assert.equal(handlers.size, 4);
        assert.deepEqual(
            refreshes,
            Array.from({ length: 3 }, () => ({ initialize: false })),
        );
        assert.equal(watchUpdates, 1);
        assert.equal(registrations.filter((item) => !item).length, 2);
        assert.deepEqual(registrations.filter(Boolean), [
            { devicePushToken: 'rotated-token' },
        ]);
    } finally {
        stop();
    }
    assert.equal(handlers.size, 0);
});
