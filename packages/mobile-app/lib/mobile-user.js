import AsyncStorage from '@react-native-async-storage/async-storage';
import product from '@shared/mobile-app/product';
import { getRandomBytesAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
    API_BASE_URL,
    APP_ENVIRONMENT,
    buildApiURL,
} from '../components/map/config';

const enabled =
    ['ios', 'android'].includes(Platform.OS) &&
    APP_ENVIRONMENT !== 'e2e' &&
    process.env.EXPO_PUBLIC_E2E_MAP_API_MOCKS !== '1' &&
    (API_BASE_URL.startsWith('https://') ||
        (APP_ENVIRONMENT === 'development' &&
            /^http:\/\/(127\.0\.0\.1|localhost|10\.0\.2\.2)(:\d+)?\//.test(
                API_BASE_URL,
            )));

const scope = API_BASE_URL.replace(
    /[^a-zA-Z0-9.-]/g,
    (char) => '_' + char.charCodeAt(0),
);
const tokenKey = `mobile.user.v1.${product.slug}.${scope}`;
const installKey = `${tokenKey}.installation`;
const secureOptions = {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let activeToken = null;
let inFlight = null;
let retryAfter = 0;

async function loadOrRegister(replace) {
    // Keychain entries can outlive an iOS installation. Only the non-secret
    // registration state lives in app storage, which disappears on uninstall.
    const state = replace ? null : await AsyncStorage.getItem(installKey);
    let token = state
        ? await SecureStore.getItemAsync(tokenKey, secureOptions)
        : null;
    if (!/^mobile_[0-9a-f]{64}$/.test(token)) {
        const bytes = await getRandomBytesAsync(32);
        token =
            'mobile_' +
            Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        await AsyncStorage.removeItem(installKey);
        await SecureStore.setItemAsync(tokenKey, token, secureOptions);
        await AsyncStorage.setItem(installKey, 'pending');
    } else if (state === 'registered') {
        return token;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(buildApiURL('v1/mobile-users'), {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ app: product.slug, platform: Platform.OS }),
            signal: controller.signal,
            redirect: 'error',
        });
        if (response.status !== 204)
            throw new Error('Mobile registration unavailable');
        await AsyncStorage.setItem(installKey, 'registered');
        return token;
    } finally {
        clearTimeout(timeout);
    }
}

function getMobileToken(rejectedToken = null) {
    if (!enabled || Date.now() < retryAfter) return null;
    if (inFlight) return inFlight;
    if (activeToken && activeToken !== rejectedToken) return activeToken;

    activeToken = null;
    inFlight = loadOrRegister(rejectedToken !== null)
        .then((token) => {
            activeToken = token;
            return token;
        })
        .catch(() => {
            // Keep guest access available during storage or network failures.
            retryAfter = Date.now() + 30000;
            return null;
        })
        .finally(() => {
            inFlight = null;
        });
    return inFlight;
}

async function tokenForRequest(signal, rejectedToken) {
    if (signal?.aborted) throw signal.reason ?? new Error('Request aborted.');
    const token = getMobileToken(rejectedToken);
    if (!token || typeof token === 'string') return token;

    // A locked phone or slow registration must not stall navigation. Let the
    // shared registration finish even if this particular request is cancelled.
    let timeout;
    let abort;
    try {
        return await Promise.race([
            token,
            new Promise((resolve, reject) => {
                timeout = setTimeout(() => resolve(null), 1000);
                abort = () =>
                    reject(signal.reason ?? new Error('Request aborted.'));
                signal?.addEventListener('abort', abort, { once: true });
            }),
        ]);
    } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
    }
}

export function initializeMobileUser() {
    void getMobileToken();
}

export async function fetchMobileApi(url, options = {}, send = fetch) {
    const headers = new Headers(options.headers);
    if (
        !enabled ||
        !url.startsWith(API_BASE_URL + '/') ||
        headers.has('Authorization')
    ) {
        return send(url, options);
    }
    const token = await tokenForRequest(options.signal);
    if (!token) return send(url, options);

    const request = (credential) => {
        const authenticated = new Headers(headers);
        authenticated.set('Authorization', `Bearer ${credential}`);
        return send(url, {
            ...options,
            redirect: 'error',
            headers: authenticated,
        });
    };
    const response = await request(token);
    if (
        response.status !== 401 ||
        options.signal?.aborted ||
        response.headers.get('WWW-Authenticate') !== 'Bearer realm="mobile"'
    ) {
        return response;
    }

    // The server prunes idle mobile users. Share one replacement across callers.
    const replacement = await tokenForRequest(options.signal, token);
    return replacement ? request(replacement) : response;
}
