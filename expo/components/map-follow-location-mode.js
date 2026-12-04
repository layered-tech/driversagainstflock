import { useSafeAreaInsets } from '../lib/safe-area-insets';
import { useFollowLocationMode as useMapFollowLocationMode } from '../packages/map-ui/camera/use-follow-location-mode';

export { getFollowSpeedZoomLevel } from './map/follow-zoom-update';

export function useFollowLocationMode(options) {
    const insets = useSafeAreaInsets();
    return useMapFollowLocationMode({ ...options, insets });
}
