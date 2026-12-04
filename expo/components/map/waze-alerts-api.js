import { fetch as expoFetch } from 'expo/fetch';
import { addCrashlyticsLog } from '../../lib/crashlytics';
import { createPoliceReportClient } from '../../packages/map-alerts/police-api.js';
import { createPoliceMapFeatures } from '../../packages/map-alerts/police-map.js';
import {
    getMockWazePoliceAlerts,
    mapApiMocksAreEnabled,
    mockWazePoliceAlertsAreEnabled,
} from './api-mocks';
import { buildApiURL } from './config';
import { EMPTY_FEATURE_COLLECTION } from './constants';

export { normalizeWazePoliceAlert } from '../../packages/map-alerts/police-api.js';
export const makeWazePoliceAlertFeatureCollection = createPoliceMapFeatures(
    EMPTY_FEATURE_COLLECTION,
);
export const getWazePoliceAlerts = createPoliceReportClient({
    fetchReports: expoFetch,
    buildReportURL: (query) => buildApiURL('v1/police-alerts', query),
    log: addCrashlyticsLog,
    mocksEnabled: () =>
        mapApiMocksAreEnabled() || mockWazePoliceAlertsAreEnabled(),
    getMockWazePoliceAlerts,
});
