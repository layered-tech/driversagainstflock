import { createAutomotiveMapSurface } from '../packages/automotive/map-surface.js';
import { SafeAreaInsetsOverrideProvider } from '../lib/safe-area-insets';
import { AutoPlayMapSurfaceContent } from './auto-play-map-surface-content';

export function createAutoPlayMapSurface(platformConfig) {
    return createAutomotiveMapSurface(platformConfig, {
        MapContent: AutoPlayMapSurfaceContent,
        InsetsProvider: SafeAreaInsetsOverrideProvider,
    });
}

export {
    getAutoPlayMapControlHandlers,
    setAutoPlayMapButtonAppearanceListener,
    setAutoPlayMapColorScheme,
} from './auto-play-map-surface-content';
