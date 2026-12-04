import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    BACKGROUND_ALERT_FETCH_TIMEOUT_MS,
    BACKGROUND_ALERT_STORAGE_TIMEOUT_MS,
} from './background-alert-budget';
import {
    POLICE_ALERTS_REFETCH_DISTANCE_METERS,
    POLICE_ALERTS_REFRESH_INTERVAL_MS,
} from './constants';
import { createPoliceReportStore } from '../../packages/map-alerts/police-store.js';
import { getWazePoliceAlerts } from './waze-alerts-api';

export {
    EMPTY_WAZE_POLICE_ALERTS,
    getWazePoliceAlertsCenter,
} from '../../packages/map-alerts/police-store.js';

export const wazePoliceAlertStore = createPoliceReportStore({
    getWazePoliceAlerts,
    storage: AsyncStorage,
    storageKey: 'driversagainstflock.wazePoliceAlertsSnapshot.v1',
    storageTimeoutMs: BACKGROUND_ALERT_STORAGE_TIMEOUT_MS,
    timeoutMs: BACKGROUND_ALERT_FETCH_TIMEOUT_MS,
    refreshIntervalMs: POLICE_ALERTS_REFRESH_INTERVAL_MS,
    refetchDistanceMeters: POLICE_ALERTS_REFETCH_DISTANCE_METERS,
});

export function addWazePoliceAlertsListener(listener) {
    return wazePoliceAlertStore.addListener(listener);
}

export function getSharedWazePoliceAlerts() {
    return wazePoliceAlertStore.getItems();
}

export function hydrateWazePoliceAlerts() {
    return wazePoliceAlertStore.hydrate();
}

export function invalidateWazePoliceAlerts() {
    wazePoliceAlertStore.invalidate();
}

export function sharedWazePoliceAlertsNeedRefresh(center) {
    return wazePoliceAlertStore.needsRefresh(center);
}

export function refreshWazePoliceAlertsIfStale(center) {
    return wazePoliceAlertStore.refreshIfStale(center);
}
