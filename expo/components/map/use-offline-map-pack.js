import { createUseOfflineMapPack } from '../../packages/map-ui/offline/use-offline-map-pack';
import {
    OFFLINE_MAP_METADATA_SOURCE,
    OFFLINE_MAP_PACK_NAME,
} from './offline-map-utils';

export const useOfflineMapPack = createUseOfflineMapPack({
    packName: OFFLINE_MAP_PACK_NAME,
    metadataSource: OFFLINE_MAP_METADATA_SOURCE,
});
