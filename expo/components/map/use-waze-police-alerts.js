import { createUsePoliceReports } from '../../packages/map-alerts/use-police-reports';
import { useMockWazePoliceAlertsEnabled } from './api-mocks';
import { POLICE_ALERTS_STALE_CHECK_INTERVAL_MS } from './constants';
import { usePersistentRoadMatchingWatchIsActive } from './use-device-location';
import { wazePoliceAlertStore } from './waze-police-alert-store';

export const useWazePoliceAlerts = createUsePoliceReports({
    store: wazePoliceAlertStore,
    useMockWazePoliceAlertsEnabled,
    usePersistentRoadMatchingWatchIsActive,
    checkIntervalMs: POLICE_ALERTS_STALE_CHECK_INTERVAL_MS,
});
