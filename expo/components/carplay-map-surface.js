import { CARPLAY_SURFACE_PLATFORM_CONFIG } from '../packages/automotive/carplay-map-config.js';
import { createAutoPlayMapSurface } from './auto-play-map-surface';

export const CarPlayMapSurface = createAutoPlayMapSurface(
    CARPLAY_SURFACE_PLATFORM_CONFIG,
);
