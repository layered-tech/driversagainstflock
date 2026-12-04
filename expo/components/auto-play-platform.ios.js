import { createCarPlayPlatform } from '../packages/automotive/carplay-platform.js';
import { carPlayInstrumentClusterEnabled } from '../car-display-config';
import { AutoPlayClusterSurface } from './auto-play-cluster-surface';
import { CarPlayDashboardSurface } from './carplay-dashboard-surface';
import { CarPlayMapSurface } from './carplay-map-surface';
import { getCarPlayE2EVoice } from './map/carplay-e2e-fixture';

export const autoPlayPlatform = createCarPlayPlatform({
    MapSurface: CarPlayMapSurface,
    DashboardSurface: CarPlayDashboardSurface,
    ClusterSurface: carPlayInstrumentClusterEnabled
        ? AutoPlayClusterSurface
        : null,
    getVoice: getCarPlayE2EVoice,
});
