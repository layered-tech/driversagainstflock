import { createAndroidAutoPlatform } from '../packages/automotive/android-auto-platform.js';
import { AndroidAutoMapSurface } from './android-auto-map-surface';
import { AutoPlayClusterSurface } from './auto-play-cluster-surface';
import { androidInstrumentClusterEnabled } from '../car-display-config';

export const autoPlayPlatform = createAndroidAutoPlatform({
    MapSurface: AndroidAutoMapSurface,
    ClusterSurface: androidInstrumentClusterEnabled
        ? AutoPlayClusterSurface
        : null,
});
