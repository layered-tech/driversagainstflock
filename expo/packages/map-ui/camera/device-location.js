import * as Location from 'expo-location';
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    getCurrentPositionForActiveLocationSource,
    getLocationUpdateRecordedAt,
    getLocationWatchOptions,
    isRoadMatchedLocationUpdate,
    locationUpdateIsStale,
} from './location-watch-options.js';

export function createDeviceLocationHooks({
    publishAcceptedDeviceLocation,
    getLocationCompassHeading,
    getLocationCourseHeading,
    getLocationUpdate,
    getSmoothedCourseHeading,
    addRoadMatchedLocationListener,
    addRoadMatchingSessionStateListener,
    getLastRoadMatchedLocationAsync,
    getPersistentRoadMatchingWatchIsActive,
    retainRoadMatchingSessionAsync,
    roadMatchingLocationIsSupported,
    getSharedMapUserLocation,
}) {
    const COMPASS_HEADING_UPDATE_INTERVAL_MS = 2000;
    const headingListeners = new Set();
    let sharedHeadingWatch = null;

    function retainSharedHeadingWatch(listener) {
        headingListeners.add(listener);

        if (!sharedHeadingWatch) {
            const watch = { subscription: null, lastHeadingUpdateAt: null };

            sharedHeadingWatch = watch;
            Location.watchHeadingAsync((heading) => {
                if (
                    sharedHeadingWatch !== watch ||
                    headingListeners.size === 0
                ) {
                    return;
                }

                const nextHeading = getLocationCompassHeading(heading);

                if (nextHeading === null) {
                    return;
                }

                const now = Date.now();

                if (
                    watch.lastHeadingUpdateAt !== null &&
                    now - watch.lastHeadingUpdateAt <
                        COMPASS_HEADING_UPDATE_INTERVAL_MS
                ) {
                    return;
                }

                watch.lastHeadingUpdateAt = now;

                headingListeners.forEach((headingListener) => {
                    try {
                        headingListener(nextHeading);
                    } catch {}
                });
            })
                .then((subscription) => {
                    if (headingListeners.size === 0) {
                        sharedHeadingWatch = null;
                        subscription.remove();
                        return;
                    }

                    watch.subscription = subscription;
                })
                .catch(() => {
                    if (sharedHeadingWatch === watch) {
                        sharedHeadingWatch = null;
                    }
                });
        }

        return () => {
            headingListeners.delete(listener);

            if (
                headingListeners.size === 0 &&
                sharedHeadingWatch?.subscription
            ) {
                const subscription = sharedHeadingWatch.subscription;

                sharedHeadingWatch = null;
                subscription.remove();
            }
        };
    }

    function subscribeToPersistentRoadMatchingWatchActivity(listener) {
        const subscription = addRoadMatchingSessionStateListener(listener);

        return () => {
            subscription.remove();
        };
    }

    function usePersistentRoadMatchingWatchIsActive() {
        return useSyncExternalStore(
            subscribeToPersistentRoadMatchingWatchActivity,
            getPersistentRoadMatchingWatchIsActive,
            getPersistentRoadMatchingWatchIsActive,
        );
    }

    function useCurrentLocation({
        currentCourseHeadingRef,
        isMountedRef,
        roadMatchedLocationWatchEnabledRef,
        setUserLocation,
    }) {
        const [isLocating, setIsLocating] = useState(false);
        const [locationError, setLocationError] = useState('');

        const findCurrentLocation = useCallback(async () => {
            setIsLocating(true);
            setLocationError('');

            try {
                const position =
                    await getCurrentPositionForActiveLocationSource({
                        getCurrentPositionAsync: () =>
                            Location.getCurrentPositionAsync({
                                accuracy: Location.Accuracy.High,
                            }),
                        getLastRoadMatchedLocation:
                            getLastRoadMatchedLocationAsync,
                        isMountedRef,
                        roadMatchedLocationWatchEnabledRef,
                    });

                if (!isMountedRef.current) {
                    return null;
                }

                if (!position) {
                    setLocationError(
                        'Your current location is not available yet.',
                    );
                    return null;
                }

                const nextLocation = getLocationUpdate(position);

                if (!nextLocation) {
                    setLocationError(
                        'Your current location is not available yet.',
                    );
                    return null;
                }

                const latestLocation = getSharedMapUserLocation();

                if (
                    locationUpdateIsStale({
                        currentLocation: latestLocation,
                        nextLocation,
                    })
                ) {
                    return latestLocation;
                }

                const nextHeading = getLocationCourseHeading(position);

                if (nextHeading !== null) {
                    currentCourseHeadingRef.current = getSmoothedCourseHeading(
                        currentCourseHeadingRef.current,
                        nextHeading,
                    );
                }

                const currentLocation = {
                    ...nextLocation,
                    ...(currentCourseHeadingRef.current !== null
                        ? { heading: currentCourseHeadingRef.current }
                        : {}),
                };

                if (!isRoadMatchedLocationUpdate(position)) {
                    setUserLocation(currentLocation);
                }

                return currentLocation;
            } catch {
                if (isMountedRef.current) {
                    setLocationError(
                        'Your current location is not available yet.',
                    );
                }

                return null;
            } finally {
                if (isMountedRef.current) {
                    setIsLocating(false);
                }
            }
        }, [
            currentCourseHeadingRef,
            isMountedRef,
            roadMatchedLocationWatchEnabledRef,
            setUserLocation,
        ]);

        return {
            findCurrentLocation,
            isLocating,
            locationError,
            setLocationError,
        };
    }

    function useLocationWatch({
        enabled = true,
        handleUserLocationUpdate,
        isDrivingMode,
        isLocationTrackingActive = false,
        isMountedRef,
        locationAccessGranted,
        setLocationError,
    }) {
        const handleUserLocationUpdateRef = useRef(handleUserLocationUpdate);
        const handleUserLocationUpdateIsAvailable =
            typeof handleUserLocationUpdate === 'function';

        handleUserLocationUpdateRef.current = handleUserLocationUpdate;

        useEffect(() => {
            if (
                !enabled ||
                !locationAccessGranted ||
                !handleUserLocationUpdateIsAvailable
            ) {
                return undefined;
            }
            let isActive = true;
            let subscription = null;

            Location.watchPositionAsync(
                getLocationWatchOptions({
                    accuracies: Location.Accuracy,
                    isDrivingMode,
                    isLocationTrackingActive,
                }),
                (location) => {
                    if (isActive) {
                        publishAcceptedDeviceLocation(location);
                        handleUserLocationUpdateRef.current?.(location);
                    }
                },
            )
                .then((nextSubscription) => {
                    if (isActive) {
                        subscription = nextSubscription;
                        return;
                    }

                    nextSubscription.remove();
                })
                .catch(() => {
                    if (isActive && isMountedRef.current) {
                        setLocationError(
                            'Your current location is not available yet.',
                        );
                    }
                });

            return () => {
                isActive = false;
                subscription?.remove();
            };
        }, [
            enabled,
            handleUserLocationUpdateIsAvailable,
            isDrivingMode,
            isLocationTrackingActive,
            isMountedRef,
            locationAccessGranted,
            setLocationError,
        ]);

        return null;
    }

    function useRoadMatchedLocationWatch({
        enabled = true,
        handleUserLocationUpdate,
        isMountedRef,
        persistent = false,
    }) {
        const handleUserLocationUpdateRef = useRef(handleUserLocationUpdate);
        const handleUserLocationUpdateIsAvailable =
            typeof handleUserLocationUpdate === 'function';

        handleUserLocationUpdateRef.current = handleUserLocationUpdate;

        useEffect(() => {
            if (
                !enabled ||
                !handleUserLocationUpdateIsAvailable ||
                !isMountedRef.current ||
                !roadMatchingLocationIsSupported()
            ) {
                return undefined;
            }

            let isActive = true;
            let latestDeliveredRecordedAt = null;
            let sessionHandle = null;
            const handleLocation = (location) => {
                if (!isActive || !isMountedRef.current) {
                    return;
                }

                const recordedAt = getLocationUpdateRecordedAt(location);

                if (
                    recordedAt !== null &&
                    latestDeliveredRecordedAt !== null &&
                    recordedAt < latestDeliveredRecordedAt
                ) {
                    return;
                }

                if (recordedAt !== null) {
                    latestDeliveredRecordedAt = Math.max(
                        latestDeliveredRecordedAt ?? recordedAt,
                        recordedAt,
                    );
                }

                handleUserLocationUpdateRef.current?.(location);
            };
            const locationSubscription =
                addRoadMatchedLocationListener(handleLocation);

            getLastRoadMatchedLocationAsync()
                .then((location) => {
                    if (location) {
                        handleLocation(location);
                    }
                })
                .catch(() => {});

            retainRoadMatchingSessionAsync({ persistent }).then((handle) => {
                if (isActive) {
                    sessionHandle = handle;
                } else {
                    handle.remove();
                }
            });

            return () => {
                isActive = false;
                locationSubscription.remove();
                sessionHandle?.remove();
            };
        }, [
            enabled,
            handleUserLocationUpdateIsAvailable,
            isMountedRef,
            persistent,
        ]);

        return null;
    }

    function useHeadingWatch({
        handleHeadingUpdate,
        isDrivingMode,
        locationAccessGranted,
    }) {
        const handleHeadingUpdateRef = useRef(handleHeadingUpdate);
        const handleHeadingUpdateIsAvailable =
            typeof handleHeadingUpdate === 'function';

        handleHeadingUpdateRef.current = handleHeadingUpdate;

        useEffect(() => {
            if (
                !locationAccessGranted ||
                !isDrivingMode ||
                !handleHeadingUpdateIsAvailable
            ) {
                return undefined;
            }

            return retainSharedHeadingWatch((heading) => {
                handleHeadingUpdateRef.current?.(heading);
            });
        }, [
            handleHeadingUpdateIsAvailable,
            isDrivingMode,
            locationAccessGranted,
        ]);

        return null;
    }

    return {
        usePersistentRoadMatchingWatchIsActive,
        useCurrentLocation,
        useLocationWatch,
        useRoadMatchedLocationWatch,
        useHeadingWatch,
    };
}
