import { createMapControlButton } from '../../packages/map-ui/map-control-button';
import { NativeNavigationAction } from '../root/native-navigation';
import { MAP_CONTROL_BUTTON_SIZE } from './constants';
import { getDuoRailIcon } from './duo-rail-icons';
import { mapLiquidGlassIsAvailable } from './map-liquid-glass';
import { NativeWindGlassView } from './native-components';

export const MapControlButton = createMapControlButton({
    NavigationAction: NativeNavigationAction,
    GlassView: NativeWindGlassView,
    getRailIcon: getDuoRailIcon,
    hasGlass: mapLiquidGlassIsAvailable,
    size: MAP_CONTROL_BUTTON_SIZE,
});
