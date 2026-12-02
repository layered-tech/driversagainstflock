const NETWORK_ERROR_MONITOR_STORE_KEY = '__dafNetworkErrorMonitorStore';

function getNetworkErrorMonitorStore() {
    if (!globalThis[NETWORK_ERROR_MONITOR_STORE_KEY]) {
        globalThis[NETWORK_ERROR_MONITOR_STORE_KEY] = {
            fetchIsInstalled: false,
        };
    }

    return globalThis[NETWORK_ERROR_MONITOR_STORE_KEY];
}

function getRequestMethod(input, init) {
    const method = init?.method ?? input?.method ?? 'GET';

    return String(method).toUpperCase();
}

function getRequestURL(input) {
    if (typeof input === 'string') {
        return input;
    }

    if (input?.url) {
        return String(input.url);
    }

    if (input?.href) {
        return String(input.href);
    }

    return String(input ?? '');
}

function stripRequestURLSearchAndHash(url) {
    const searchIndex = url.indexOf('?');
    const hashIndex = url.indexOf('#');
    const endIndex = [searchIndex, hashIndex]
        .filter((index) => index >= 0)
        .sort((first, second) => first - second)[0];

    return endIndex === undefined ? url : url.slice(0, endIndex);
}

function isErrorResponse(response) {
    const status = Number(response?.status);

    return Number.isInteger(status) && status >= 400 && status < 600;
}

export function installNetworkErrorMonitor({
    onHttpError,
    onRequestSettled,
} = {}) {
    const store = getNetworkErrorMonitorStore();

    if (typeof onHttpError === 'function') {
        store.onHttpError = onHttpError;
    }
    if (typeof onRequestSettled === 'function') {
        store.onRequestSettled = onRequestSettled;
    }
    if (
        store.fetchIsInstalled ||
        typeof globalThis.fetch !== 'function' ||
        (!store.onHttpError && !store.onRequestSettled)
    ) {
        return false;
    }

    const originalFetch = globalThis.fetch.bind(globalThis);
    let latestRequestId = 0;

    store.fetchIsInstalled = true;
    globalThis.fetch = async function networkErrorMonitorFetch(input, init) {
        const requestId = ++latestRequestId;
        const notifyRequestSettled = (status) => {
            try {
                if ((init?.signal ?? input?.signal)?.aborted) return;
                store.onRequestSettled?.({
                    requestId,
                    status,
                    url: stripRequestURLSearchAndHash(getRequestURL(input)),
                });
            } catch {}
        };

        let response;
        try {
            response = await originalFetch(input, init);
        } catch (error) {
            if (store.onRequestSettled && error?.name !== 'AbortError') {
                notifyRequestSettled(null);
            }
            throw error;
        }

        if (store.onRequestSettled) {
            notifyRequestSettled(Number(response.status));
        }
        if (store.onHttpError && isErrorResponse(response)) {
            try {
                store.onHttpError({
                    method: getRequestMethod(input, init),
                    status: Number(response.status),
                    url: stripRequestURLSearchAndHash(getRequestURL(input)),
                });
            } catch {}
        }

        return response;
    };

    return true;
}
