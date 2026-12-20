import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getStoredNumber } from '../navigation-core/coordinates.js';
import { shouldRefreshLocationData } from '../map-ui/camera/location-watch-options.js';
import {
    EMPTY_WAZE_POLICE_ALERTS,
    getWazePoliceAlertsCenter,
} from './police-store.js';

export function createUsePoliceReports({
    store,
    useMockWazePoliceAlertsEnabled,
    usePersistentRoadMatchingWatchIsActive,
    checkIntervalMs,
}) {
    return function useWazePoliceAlerts({
        policeAlertsAreEnabled,
        userLocation,
    }) {
        const mockWazePoliceAlertsEnabled = useMockWazePoliceAlertsEnabled();
        const persistentRoadMatchingWatchIsActive =
            usePersistentRoadMatchingWatchIsActive();
        const [policeAlerts, setPoliceAlerts] = useState(
            policeAlertsAreEnabled
                ? store.getItems()
                : EMPTY_WAZE_POLICE_ALERTS,
        );
        const currentCenter = getWazePoliceAlertsCenter(userLocation);
        const centerRef = useRef(currentCenter);
        const previousMockWazePoliceAlertsEnabledRef = useRef(
            mockWazePoliceAlertsEnabled,
        );
        const latitude = getStoredNumber(userLocation?.latitude);
        const longitude = getStoredNumber(userLocation?.longitude);

        centerRef.current = currentCenter;

        useEffect(() => {
            if (
                previousMockWazePoliceAlertsEnabledRef.current ===
                mockWazePoliceAlertsEnabled
            ) {
                return;
            }

            previousMockWazePoliceAlertsEnabledRef.current =
                mockWazePoliceAlertsEnabled;
            store.invalidate();
        }, [mockWazePoliceAlertsEnabled]);

        const refreshPoliceAlertsIfStale = useCallback(() => {
            if (
                !policeAlertsAreEnabled ||
                !shouldRefreshLocationData({
                    appState: AppState.currentState,
                    persistentRoadMatchingWatchIsActive,
                })
            ) {
                return;
            }

            const center = centerRef.current;

            if (!center) {
                return;
            }

            return store.refreshIfStale(center);
        }, [
            mockWazePoliceAlertsEnabled,
            persistentRoadMatchingWatchIsActive,
            policeAlertsAreEnabled,
        ]);

        useEffect(() => {
            if (policeAlertsAreEnabled) {
                refreshPoliceAlertsIfStale();
            }
        }, [
            latitude,
            longitude,
            mockWazePoliceAlertsEnabled,
            policeAlertsAreEnabled,
            refreshPoliceAlertsIfStale,
        ]);

        useEffect(() => {
            if (!policeAlertsAreEnabled) {
                setPoliceAlerts(EMPTY_WAZE_POLICE_ALERTS);

                return undefined;
            }

            setPoliceAlerts(store.getItems());
            const policeAlertsSubscription = store.addListener(setPoliceAlerts);

            void store.hydrate();

            const intervalId = setInterval(
                refreshPoliceAlertsIfStale,
                checkIntervalMs,
            );
            const appStateSubscription = AppState.addEventListener(
                'change',
                (appState) => {
                    if (appState === 'active') {
                        refreshPoliceAlertsIfStale();
                    }
                },
            );

            refreshPoliceAlertsIfStale();

            return () => {
                policeAlertsSubscription.remove();
                clearInterval(intervalId);
                appStateSubscription.remove();
            };
        }, [
            mockWazePoliceAlertsEnabled,
            policeAlertsAreEnabled,
            refreshPoliceAlertsIfStale,
        ]);

        return { policeAlerts };
    };
}
