import product from '@shared/mobile-app/product';
import { createBackgroundPoliceRefresh } from '@shared/map-alerts/police-background.js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    BACKGROUND_ALERT_STORAGE_RETRY_DELAY_MS,
    BACKGROUND_ALERT_STORAGE_TIMEOUT_MS,
} from './background-alert-budget';
import { MAP_PREFERENCES_STORAGE_KEY } from './constants';
import { getSelectedDirectionsRouteOption } from './directions';
import {
    getDirectionsRouteCoordinatesAhead,
    getElectronicHorizonPrimaryCoordinates,
} from './electronic-horizon';
import {
    getElectronicHorizonAlprDirectionsRoutePathKey,
    getElectronicHorizonAlprPathStateKey,
    refreshElectronicHorizonAlprNodesIfStale,
} from './electronic-horizon-alpr-store';
import {
    getStoredPoliceAlertsVisible,
    parseStoredMapPreferences,
} from './map-preferences';
import { getSharedMapPreferencesState } from './shared-map-preferences-sync';
import { getSharedRoutingStateForBackgroundAsync } from './shared-routing-state';
import {
    getWazePoliceAlertsCenter,
    refreshWazePoliceAlertsIfStale,
    sharedWazePoliceAlertsNeedRefresh,
} from './waze-police-alert-store';

export async function settleBackgroundWorkWithinDeadlineAsync(
    work,
    deadlineMs,
) {
    const settledWork = Promise.resolve(work).then(
        () => true,
        () => true,
    );

    if (!Number.isFinite(deadlineMs) || deadlineMs <= 0) {
        return false;
    }

    let timeoutId = null;
    const deadline = new Promise((resolve) => {
        timeoutId = setTimeout(() => resolve(false), deadlineMs);
    });
    const workFinishedBeforeDeadline = await Promise.race([
        settledWork,
        deadline,
    ]);

    if (timeoutId !== null) {
        clearTimeout(timeoutId);
    }

    return workFinishedBeforeDeadline;
}

function getDeliveredLocation(context) {
    return (
        context?.location?.coords ??
        context?.location ??
        context?.rawLocation?.coords ??
        context?.rawLocation ??
        null
    );
}

const preparePoliceRefresh = createBackgroundPoliceRefresh({
    getLivePreference() {
        const preferences = getSharedMapPreferencesState();
        return preferences.mapPreferencesAreLoaded
            ? preferences.policeAlertsVisible === true
            : null;
    },
    readStoredPreference: async () =>
        getStoredPoliceAlertsVisible(
            parseStoredMapPreferences(
                await AsyncStorage.getItem(MAP_PREFERENCES_STORAGE_KEY),
            ),
        ),
    retryDelayMs: BACKGROUND_ALERT_STORAGE_RETRY_DELAY_MS,
    readTimeoutMs: BACKGROUND_ALERT_STORAGE_TIMEOUT_MS,
    needsRefresh: sharedWazePoliceAlertsNeedRefresh,
    refreshIfStale: refreshWazePoliceAlertsIfStale,
});

export async function refreshBackgroundAlertsForLocationAsync(context) {
    const deliveredLocation = getDeliveredLocation(context);
    const policeAlertsCenter = getWazePoliceAlertsCenter(deliveredLocation);
    const refreshPolice = preparePoliceRefresh(policeAlertsCenter);
    if (product.slug === 'navigator') {
        if (refreshPolice) await Promise.allSettled([refreshPolice()]);
        return;
    }
    const sharedRoutingState = await getSharedRoutingStateForBackgroundAsync();
    const routeOption = sharedRoutingState.drivingModeIsActive
        ? getSelectedDirectionsRouteOption(sharedRoutingState.directionsRoute)
        : null;
    const activeRouteCoordinates =
        routeOption && policeAlertsCenter
            ? getDirectionsRouteCoordinatesAhead(
                  routeOption.coordinates,
                  policeAlertsCenter,
              )
            : [];
    const pathSource =
        activeRouteCoordinates.length >= 2 ? 'route' : 'electronic-horizon';
    const electronicHorizonCoordinates =
        pathSource === 'electronic-horizon'
            ? getElectronicHorizonPrimaryCoordinates(context?.roadLookAhead)
            : [];
    const alprCoordinates =
        pathSource === 'route'
            ? activeRouteCoordinates
            : electronicHorizonCoordinates;
    const work = [];
    const alprRefresh = refreshElectronicHorizonAlprNodesIfStale({
        coordinates: alprCoordinates,
        primaryPathKey: getElectronicHorizonAlprPathStateKey({
            coordinates: alprCoordinates,
            electronicHorizon:
                pathSource === 'electronic-horizon'
                    ? context?.roadLookAhead
                    : null,
            pathSource,
            routePathKey:
                getElectronicHorizonAlprDirectionsRoutePathKey(routeOption),
        }),
    });

    if (alprRefresh) {
        work.push(alprRefresh);
    }

    if (refreshPolice) work.push(refreshPolice());

    await Promise.allSettled(work);
}
