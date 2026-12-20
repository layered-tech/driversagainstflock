import { fetch as expoFetch } from 'expo/fetch';
import { fetchMobileApi } from '../../lib/mobile-user';
import { addCrashlyticsLog } from '../../lib/crashlytics';
import { createPoliceReportClient } from '@shared/map-alerts/police-api.js';
import { createPoliceMapFeatures } from '@shared/map-alerts/police-map.js';
import {
    getMockWazePoliceAlerts,
    mapApiMocksAreEnabled,
    mockWazePoliceAlertsAreEnabled,
} from './api-mocks';
import { buildApiURL } from './config';
import { EMPTY_FEATURE_COLLECTION } from './constants';

export { normalizeWazePoliceAlert } from '@shared/map-alerts/police-api.js';
export const makeWazePoliceAlertFeatureCollection = createPoliceMapFeatures(
    EMPTY_FEATURE_COLLECTION,
);
export const getWazePoliceAlerts = createPoliceReportClient({
    fetchReports: (url, options) => fetchMobileApi(url, options, expoFetch),
    buildReportURL: (query) => buildApiURL('v1/police-alerts', query),
    log: addCrashlyticsLog,
    mocksEnabled: () =>
        mapApiMocksAreEnabled() || mockWazePoliceAlertsAreEnabled(),
    getMockWazePoliceAlerts,
});
