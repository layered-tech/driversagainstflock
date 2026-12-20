import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { URL } from 'node:url';

const require = createRequire(import.meta.url);
const { code } = require('@babel/core').transformSync(
    readFileSync(
        new URL('../../../lib/mobile-user.js', import.meta.url),
        'utf8',
    ),
    {
        babelrc: false,
        configFile: false,
        plugins: [require('@babel/plugin-transform-modules-commonjs')],
    },
);
const base = 'https://driversagainstflock.test/api';
const directions = base + '/v1/directions';
const unauthorized = () =>
    new Response(null, {
        status: 401,
        headers: { 'WWW-Authenticate': 'Bearer realm="mobile"' },
    });

function phone() {
    const secure = new Map();
    const markers = new Map();
    const registrations = [];
    const requests = [];

    function launch({
        app = 'driversagainstflock',
        platform = 'ios',
        environment = 'production',
        url = base,
        register = async () => new Response(null, { status: 204 }),
        read = async (key) => secure.get(key) ?? null,
    } = {}) {
        const mocks = {
            '@shared/mobile-app/product': require(app + '/product.json'),
            'react-native': { Platform: { OS: platform } },
            'expo-crypto': { getRandomBytesAsync: async (n) => randomBytes(n) },
            '@react-native-async-storage/async-storage': {
                getItem: async (key) => markers.get(key) ?? null,
                setItem: async (key, value) => markers.set(key, value),
                removeItem: async (key) => markers.delete(key),
            },
            'expo-secure-store': {
                AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
                getItemAsync: read,
                setItemAsync: async (key, value, options) => {
                    assert.equal(options.keychainAccessible, 1);
                    secure.set(key, value);
                },
            },
            '../components/map/config': {
                API_BASE_URL: url,
                APP_ENVIRONMENT: environment,
                buildApiURL: (path) => url + '/' + path,
            },
        };
        const fetch = async (input, options) => {
            if (input === url + '/v1/mobile-users') {
                registrations.push(options);
                return register();
            }
            requests.push({ input, ...options });
            return new Response();
        };
        const exports = {};
        new Function('require', 'exports', 'fetch', 'process', code)(
            (name) => mocks[name],
            exports,
            fetch,
            { env: {} },
        );
        return exports;
    }
    return { launch, secure, markers, registrations, requests };
}

test('both native entry points start registration before the map without requiring a request', async () => {
    for (const app of ['driversagainstflock', 'navigator']) {
        const entry = require.resolve(app + '/index.js');
        assert.match(
            readFileSync(entry, 'utf8'),
            /import '@shared\/mobile-app\/startup'/,
        );
    }
    const startup = readFileSync(
        require.resolve('@shared/mobile-app/startup'),
        'utf8',
    );
    assert.match(
        startup,
        /initializeMobileUser\(\);[\s\S]*startRoadMatchingRuntime\(\);/,
    );
    const device = phone();
    device.launch().initializeMobileUser();
    await setImmediate();
    assert.equal(device.registrations.length, 1);
    assert.deepEqual([...device.markers.values()], ['registered']);
    assert.equal(device.requests.length, 0);
});

test('different apps and API environments never share a saved credential', async () => {
    const device = phone();
    const staging = 'https://staging.driversagainstflock.test/api';
    await device.launch().fetchMobileApi(directions);
    await device
        .launch({ app: 'navigator', platform: 'android' })
        .fetchMobileApi(directions);
    await device.launch({ url: staging }).fetchMobileApi(staging + '/markers');
    assert.equal(
        new Set(device.requests.map((r) => r.headers.get('Authorization')))
            .size,
        3,
    );
});

for (const [app, platform] of [
    ['driversagainstflock', 'ios'],
    ['driversagainstflock', 'android'],
    ['navigator', 'android'],
]) {
    test(`${app} on ${platform} registers once and reuses encrypted credentials after restart`, async () => {
        const device = phone();
        const client = device.launch({ app, platform });
        client.initializeMobileUser();
        await Promise.all([
            client.fetchMobileApi(directions),
            client.fetchMobileApi(base + '/markers'),
        ]);
        await device.launch({ app, platform }).fetchMobileApi(directions);
        const [token] = device.secure.values();
        assert.match(token, /^mobile_[a-f0-9]{64}$/);
        assert.deepEqual([...device.markers.values()], ['registered']);
        assert.equal(device.registrations.length, 1);
        const [registration] = device.registrations;
        assert.equal(registration.method, 'POST');
        assert.deepEqual(JSON.parse(registration.body), { app, platform });
        assert.equal(registration.headers.Authorization, 'Bearer ' + token);
        assert.equal(device.requests.length, 3);
        for (const request of device.requests) {
            assert.equal(
                request.headers.get('authorization'),
                'Bearer ' + token,
            );
            assert.equal(request.input.includes(token), false);
        }
    });
}

test('reinstall discards a surviving Keychain credential and restored markers alone cannot authenticate', async () => {
    const device = phone();
    await device.launch().fetchMobileApi(directions);
    device.markers.clear();
    await device.launch().fetchMobileApi(directions);
    device.secure.clear();
    await device.launch().fetchMobileApi(directions);
    assert.equal(
        new Set(device.registrations.map((r) => r.headers.Authorization)).size,
        3,
    );
});

test('offline registration keeps one pending credential, allows guest access and retries on restart', async () => {
    const device = phone();
    const client = device.launch({
        register: async () => {
            throw new Error('offline');
        },
    });
    await client.fetchMobileApi(directions);
    await client.fetchMobileApi(directions);
    assert.equal(device.registrations.length, 1);
    assert.deepEqual([...device.markers.values()], ['pending']);
    assert.equal(device.requests[0].headers, undefined);
    await device.launch().fetchMobileApi(directions);
    assert.equal(
        device.registrations[0].headers.Authorization,
        device.registrations[1].headers.Authorization,
    );
    assert.deepEqual([...device.markers.values()], ['registered']);
});

test('storage errors never overwrite an identity or fall back to plaintext', async () => {
    const device = phone();
    await device.launch().fetchMobileApi(directions);
    const saved = [...device.secure];
    const locked = device.launch({
        read: async () => {
            throw new Error('locked');
        },
    });
    await locked.fetchMobileApi(directions);
    assert.deepEqual([...device.secure], saved);
    assert.deepEqual([...device.markers.values()], ['registered']);
    assert.equal(device.requests.at(-1).headers, undefined);
    assert.equal(device.registrations.length, 1);
});

test('keeps existing authorization and external traffic separate and never registers web or mock sessions', async () => {
    const device = phone();
    const client = device.launch();
    await client.fetchMobileApi('https://third-party.test/api/markers');
    await client.fetchMobileApi(base + '/v1/areas', {
        headers: { authorization: 'Bearer area' },
    });
    await device.launch({ platform: 'web' }).fetchMobileApi(directions);
    await device.launch({ environment: 'e2e' }).fetchMobileApi(directions);
    await device
        .launch({ url: 'http://insecure.test/api' })
        .fetchMobileApi('http://insecure.test/api/markers');
    assert.equal(device.secure.size, 0);
    assert.equal(device.registrations.length, 0);
    assert.deepEqual(
        device.requests.map((r) => r.headers?.authorization),
        [undefined, 'Bearer area', undefined, undefined, undefined],
    );
});

test('replaces an expired user once across concurrent calls and keeps request options on the native transport', async () => {
    const device = phone();
    const client = device.launch();
    await client.fetchMobileApi(directions);
    const first = device.registrations[0].headers.Authorization;
    const controller = new AbortController();
    const send = async (url, options) => {
        assert.equal(url, directions);
        assert.equal(options.signal, controller.signal);
        assert.equal(options.headers.get('If-None-Match'), 'v2');
        assert.equal(options.body, '{}');
        return options.headers.get('Authorization') === first
            ? unauthorized()
            : new Response();
    };
    const options = {
        method: 'POST',
        body: '{}',
        signal: controller.signal,
        headers: { 'If-None-Match': 'v2' },
    };
    const results = await Promise.all([
        client.fetchMobileApi(directions, options, send),
        client.fetchMobileApi(directions, options, send),
    ]);
    assert.ok(results.every((response) => response.ok));
    assert.equal(device.registrations.length, 2);
    assert.notEqual(device.registrations[1].headers.Authorization, first);
    const unrelated = await client.fetchMobileApi(
        directions,
        options,
        async () => new Response(null, { status: 401 }),
    );
    assert.equal(unrelated.status, 401);
    assert.equal(device.registrations.length, 2);
});

test('cancelling a request does not cancel shared registration', async () => {
    const device = phone();
    const controller = new AbortController();
    let finish;
    const registration = new Promise((resolve) => {
        finish = resolve;
    });
    const client = device.launch({ register: () => registration });
    const cancelled = client.fetchMobileApi(directions, {
        signal: controller.signal,
    });
    const other = client.fetchMobileApi(directions);
    controller.abort();
    await assert.rejects(cancelled, { name: 'AbortError' });
    finish(new Response(null, { status: 204 }));
    await other;
    assert.equal(device.registrations.length, 1);
    assert.equal(device.requests.length, 1);
});
