import { createAutoPlayClusterSurface } from '../packages/automotive/cluster-surface';
import { AUTO_PLAY_CLUSTER_PLATFORM_CONFIG } from './auto-play-cluster-state';
import {
    createAutoPlayMapSurface,
    setAutoPlayMapColorScheme,
} from './auto-play-map-surface';
import { retainRoadMatchingSessionAsync } from './map/road-matching-session';
import {
    addSharedRoutingStateListener,
    getSharedRoutingState,
    hydrateSharedRoutingStateAsync,
} from './map/shared-routing-state';

const ClusterMapSurface = createAutoPlayMapSurface(
    AUTO_PLAY_CLUSTER_PLATFORM_CONFIG,
);

export const AutoPlayClusterSurface = createAutoPlayClusterSurface({
    MapSurface: ClusterMapSurface,
    retainLocationSession: retainRoadMatchingSessionAsync,
    routingStateStore: {
        subscribe: addSharedRoutingStateListener,
        getSnapshot: getSharedRoutingState,
        hydrate: hydrateSharedRoutingStateAsync,
    },
    setMapColorScheme: setAutoPlayMapColorScheme,
});
