import { mapApiMocksAreEnabled } from './api-mocks';
import { getMockCurrentSpeedMps } from './speed-limit-mock';
import { useDisplaySpeed } from './use-display-speed';

export { getCurrentSpeedMph } from './display-speed-state';
export {
    useRouteSpeedLimit,
    getRetainedRouteSpeedLimit,
    SpeedLimitSign,
} from '../../packages/map-ui/driving/speed-limit-sign';

export function useDisplayedCurrentSpeedMps({ enabled, userLocation }) {
    return useDisplaySpeed({
        enabled,
        speedMps: getRouteCurrentSpeedMps(userLocation),
        recordedAt: userLocation?.recordedAt,
    });
}

export function getRouteCurrentSpeedMps(userLocation) {
    return mapApiMocksAreEnabled()
        ? getMockCurrentSpeedMps()
        : userLocation?.speed;
}
