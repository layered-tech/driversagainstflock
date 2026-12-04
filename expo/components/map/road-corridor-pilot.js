import { createCorridorCache } from '../../packages/map-ui/roads/corridor-cache';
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
    bundledCatalog,
    buildApiURL,
    getRoadCorridor,
    mapApiMocksAreEnabled,
    normalizeRoadCorridorWay,
    reportCorridorFailure,
});
