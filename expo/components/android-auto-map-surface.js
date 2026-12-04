import { ANDROID_AUTO_SURFACE_PLATFORM_CONFIG } from '../packages/automotive/android-auto-map-config.js';
import { createAutoPlayMapSurface } from './auto-play-map-surface';

export const AndroidAutoMapSurface = createAutoPlayMapSurface(
    ANDROID_AUTO_SURFACE_PLATFORM_CONFIG,
);
