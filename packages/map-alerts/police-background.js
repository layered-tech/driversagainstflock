async function settleStorageReadWithinTimeout(read, timeoutMs) {
    const readResult = Promise.resolve()
        .then(read)
        .then(
            (value) => ({ status: 'fulfilled', value }),
            () => ({ status: 'rejected', value: null }),
        );
    let timeoutId = null;
    const timeoutResult = new Promise((resolve) => {
        timeoutId = setTimeout(
            () => resolve({ status: 'timed-out', value: null }),
            timeoutMs,
        );
    });
    const result = await Promise.race([readResult, timeoutResult]);

    if (timeoutId !== null) {
        clearTimeout(timeoutId);
    }

    return result;
}

export function createBackgroundPoliceRefresh({
    getLivePreference,
    readStoredPreference,
    retryDelayMs,
    readTimeoutMs,
    needsRefresh,
    refreshIfStale,
}) {
    let storedPoliceAlertsAreEnabledPromise = null;
    let storedPoliceAlertsPreferenceHasLoaded = false;
    let storedPoliceAlertsPreferenceIsEnabled = false;
    let storedPoliceAlertsPreferenceRetryAt = 0;

    async function storedPoliceAlertsAreEnabled() {
        const livePreference = getLivePreference();

        if (livePreference !== null) {
            return livePreference;
        }

        if (storedPoliceAlertsPreferenceHasLoaded) {
            return storedPoliceAlertsPreferenceIsEnabled;
        }

        if (
            !storedPoliceAlertsAreEnabledPromise &&
            Date.now() >= storedPoliceAlertsPreferenceRetryAt
        ) {
            const currentReadPromise = Promise.resolve()
                .then(readStoredPreference)
                .then((storedValue) => {
                    storedPoliceAlertsPreferenceIsEnabled =
                        storedValue === true;
                    storedPoliceAlertsPreferenceHasLoaded = true;
                    storedPoliceAlertsPreferenceRetryAt = 0;

                    return storedPoliceAlertsPreferenceIsEnabled;
                })
                .catch(() => {
                    storedPoliceAlertsPreferenceRetryAt =
                        Date.now() + retryDelayMs;

                    return false;
                })
                .finally(() => {
                    if (
                        storedPoliceAlertsAreEnabledPromise ===
                        currentReadPromise
                    ) {
                        storedPoliceAlertsAreEnabledPromise = null;
                    }
                });

            storedPoliceAlertsAreEnabledPromise = currentReadPromise;
        }

        if (!storedPoliceAlertsAreEnabledPromise) {
            return false;
        }

        const preferenceRead = storedPoliceAlertsAreEnabledPromise;
        const readResult = await settleStorageReadWithinTimeout(
            () => preferenceRead,
            readTimeoutMs,
        );
        const storedPreferenceIsEnabled =
            readResult.status === 'fulfilled' && readResult.value === true;
        return getLivePreference() ?? storedPreferenceIsEnabled;
    }

    // Start reading the preference when a fix arrives. The host can schedule
    // the request alongside other background work once its route is ready.
    return function prepareRefresh(center) {
        if (!center || !needsRefresh(center)) return null;
        const enabled = storedPoliceAlertsAreEnabled();
        return async () => ((await enabled) ? refreshIfStale(center) : null);
    };
}
