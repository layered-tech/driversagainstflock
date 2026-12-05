import {
    createBackgroundRoutingStateResolver,
    parsePersistedSharedRoutingState,
    serializePersistedSharedRoutingState,
} from './shared-routing-state-persistence.js';

export function createDriveSession({
    read,
    persist,
    readTimeoutMs,
    routingStatesAreEqual,
}) {
    const DEFAULT_SHARED_ROUTING_STATE = {
        directionsRoute: null,
        drivingModeIsActive: false,
    };

    let sharedRoutingState = DEFAULT_SHARED_ROUTING_STATE;
    let liveRoutingStateHasBeenSet = false;
    let sharedRoutingStateHydrationPromise = null;
    let sharedRoutingStateStorageReadHasCompleted = false;
    let sharedRoutingStateStorageReadPromise = null;
    const sharedRoutingStateListeners = new Set();
    const resolveBackgroundRoutingState = createBackgroundRoutingStateResolver({
        getLiveState: () => sharedRoutingState,
        hasLiveState: () => liveRoutingStateHasBeenSet,
        readPersistedState: read,
        readTimeoutMs,
    });

    function normalizeRoutingState(state) {
        const directionsRoute = state?.directionsRoute ?? null;

        return {
            directionsRoute,
            drivingModeIsActive: state?.drivingModeIsActive === true,
        };
    }

    function getSharedRoutingState() {
        return sharedRoutingState;
    }

    function sharedRoutingStateCanPublish() {
        return (
            liveRoutingStateHasBeenSet ||
            sharedRoutingStateStorageReadHasCompleted
        );
    }

    function readPersistedSharedRoutingStateAsync() {
        if (sharedRoutingStateStorageReadPromise) {
            return sharedRoutingStateStorageReadPromise;
        }

        const storageRead = Promise.resolve()
            .then(read)
            .then((serializedState) => {
                sharedRoutingStateStorageReadHasCompleted = true;

                if (!liveRoutingStateHasBeenSet) {
                    const persistedState =
                        parsePersistedSharedRoutingState(serializedState);

                    if (persistedState) {
                        sharedRoutingState =
                            normalizeRoutingState(persistedState);
                    }
                }

                sharedRoutingStateListeners.forEach((listener) =>
                    listener(sharedRoutingState),
                );

                return sharedRoutingState;
            })
            .catch(() => sharedRoutingState)
            .finally(() => {
                if (sharedRoutingStateStorageReadPromise === storageRead) {
                    sharedRoutingStateStorageReadPromise = null;
                }
            });

        sharedRoutingStateStorageReadPromise = storageRead;

        return storageRead;
    }

    function hydrateSharedRoutingStateAsync() {
        if (sharedRoutingStateCanPublish()) {
            return Promise.resolve(sharedRoutingState);
        }

        if (sharedRoutingStateHydrationPromise) {
            return sharedRoutingStateHydrationPromise;
        }

        let hydrationTimeoutId = null;
        const hydrationTimeout = new Promise((resolve) => {
            hydrationTimeoutId = setTimeout(
                () => resolve(sharedRoutingState),
                readTimeoutMs,
            );
        });

        sharedRoutingStateHydrationPromise = Promise.race([
            readPersistedSharedRoutingStateAsync(),
            hydrationTimeout,
        ]).finally(() => {
            if (hydrationTimeoutId !== null) {
                clearTimeout(hydrationTimeoutId);
            }

            sharedRoutingStateHydrationPromise = null;
        });

        return sharedRoutingStateHydrationPromise;
    }

    async function getSharedRoutingStateForBackgroundAsync() {
        return (
            (await resolveBackgroundRoutingState()) ??
            DEFAULT_SHARED_ROUTING_STATE
        );
    }

    function setSharedRoutingState(nextState) {
        const normalizedState = normalizeRoutingState({
            ...sharedRoutingState,
            ...nextState,
        });
        const serializedState = serializePersistedSharedRoutingState(
            normalizedState,
            Date.now(),
        );

        liveRoutingStateHasBeenSet = true;

        if (serializedState) {
            persist(serializedState);
        }

        if (routingStatesAreEqual(sharedRoutingState, normalizedState)) {
            return;
        }

        sharedRoutingState = normalizedState;
        sharedRoutingStateListeners.forEach((listener) =>
            listener(sharedRoutingState),
        );
    }

    function addSharedRoutingStateListener(listener) {
        sharedRoutingStateListeners.add(listener);
        listener(sharedRoutingState);

        return () => {
            sharedRoutingStateListeners.delete(listener);
        };
    }

    return {
        getSharedRoutingState,
        sharedRoutingStateCanPublish,
        hydrateSharedRoutingStateAsync,
        getSharedRoutingStateForBackgroundAsync,
        setSharedRoutingState,
        addSharedRoutingStateListener,
    };
}
