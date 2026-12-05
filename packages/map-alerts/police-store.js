import {
    getCoordinateDistanceMeters,
    getStoredNumber,
} from '../navigation-core/coordinates.js';
import { createDurableAlertStore } from './durable-alert-store.js';

export const EMPTY_WAZE_POLICE_ALERTS = Object.freeze([]);

export function getWazePoliceAlertsCenter(location) {
    const latitude = getStoredNumber(location?.latitude);
    const longitude = getStoredNumber(location?.longitude);

    if (
        latitude === null ||
        longitude === null ||
        latitude < -90 ||
        latitude > 90
    ) {
        return null;
    }

    return { latitude, longitude };
}

function normalizeWazePoliceAlert(alert, index) {
    const coordinateCenter = getWazePoliceAlertsCenter({
        latitude: alert?.coordinate?.[1],
        longitude: alert?.coordinate?.[0],
    });

    if (!coordinateCenter) {
        return null;
    }

    return {
        city: typeof alert.city === 'string' ? alert.city : '',
        confidence: getStoredNumber(alert.confidence),
        coordinate: [coordinateCenter.longitude, coordinateCenter.latitude],
        id: String(alert.id ?? `police-alert-${index}`),
        numThumbsUp: getStoredNumber(alert.numThumbsUp) ?? 0,
        publishedAt:
            typeof alert.publishedAt === 'string' ? alert.publishedAt : null,
        reliability: getStoredNumber(alert.reliability),
        street: typeof alert.street === 'string' ? alert.street : '',
        subtype: typeof alert.subtype === 'string' ? alert.subtype : '',
    };
}

function normalizeWazePoliceAlerts(alerts) {
    if (!Array.isArray(alerts)) {
        return null;
    }

    const normalizedAlerts = alerts.map(normalizeWazePoliceAlert);

    if (normalizedAlerts.some((alert) => alert === null)) {
        return null;
    }

    return normalizedAlerts.length
        ? normalizedAlerts
        : EMPTY_WAZE_POLICE_ALERTS;
}

function normalizeWazePoliceAlertsInput(input) {
    return getWazePoliceAlertsCenter(input);
}

function normalizeWazePoliceAlertsMetadata(metadata) {
    const fetchCenter = getWazePoliceAlertsCenter(metadata?.fetchCenter);

    return fetchCenter ? { fetchCenter } : null;
}

export function createPoliceReportStore({
    storage,
    storageKey,
    getWazePoliceAlerts,
    storageTimeoutMs,
    timeoutMs,
    refreshIntervalMs,
    refetchDistanceMeters,
}) {
    function sharedPoliceAlertsAreFresh(state, center, now) {
        const fetchCenter = state.metadata?.fetchCenter;

        if (!state.fetchedAt || !fetchCenter) {
            return false;
        }

        if (now - state.fetchedAt >= refreshIntervalMs) {
            return false;
        }

        const distanceMeters = getCoordinateDistanceMeters(
            [fetchCenter.longitude, fetchCenter.latitude],
            [center.longitude, center.latitude],
        );

        return (
            distanceMeters !== null && distanceMeters < refetchDistanceMeters
        );
    }

    function policeAlertInputsAreEquivalent(firstCenter, secondCenter) {
        const distanceMeters = getCoordinateDistanceMeters(
            [firstCenter.longitude, firstCenter.latitude],
            [secondCenter.longitude, secondCenter.latitude],
        );

        return (
            distanceMeters !== null && distanceMeters < refetchDistanceMeters
        );
    }

    return createDurableAlertStore({
        emptyItems: EMPTY_WAZE_POLICE_ALERTS,
        failureBackoffMs: 60 * 1000,
        maxFailureBackoffMs: 15 * 60 * 1000,
        fetchItems: (center, signal) =>
            getWazePoliceAlerts({ location: center, signal }),
        getMetadataForInput: (center) => ({ fetchCenter: center }),
        inputsAreEquivalent: policeAlertInputsAreEquivalent,
        isFresh: sharedPoliceAlertsAreFresh,
        normalizeInput: normalizeWazePoliceAlertsInput,
        normalizeItems: normalizeWazePoliceAlerts,
        normalizeMetadata: normalizeWazePoliceAlertsMetadata,
        storage,
        storageKey,
        storageTimeoutMs,
        timeoutMs,
    });
}
