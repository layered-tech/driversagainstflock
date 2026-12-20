import { createCorridorCache } from '@shared/map-ui/roads/corridor-cache';
import { fetchMobileApi } from '../../lib/mobile-user';
import bundledCatalog from '../../assets/map/wisconsin-corridor.json';
import { getRoadCorridor, normalizeRoadCorridorWay } from './api';
import { mapApiMocksAreEnabled } from './api-mocks';
import { buildApiURL } from './config';
import { reportCorridorFailure } from './road-corridor-diagnostics';

export const {
    getPilotCacheRevision,
    subscribeCorridorRelease,
    getCorridorRelease,
    setCorridorServiceOnly,
    initializeCorridorReleases,
    getPilotRoadCorridor,
} = createCorridorCache({
    fetchApi: fetchMobileApi,
    bundledCatalog,
    buildApiURL,
    getRoadCorridor,
    mapApiMocksAreEnabled,
    normalizeRoadCorridorWay,
    reportCorridorFailure,
});
