import product from '@shared/mobile-app/product';
import { Text, View } from 'react-native';
import { Icon } from '../design-system/icon';
import {
    dafSemanticColors,
    getNavigatorRouteStyle,
} from '../design-system/tokens';
import {
    DIRECTIONS_ROUTE_FASTEST,
    formatDirectionsArrivalTime,
    formatDirectionsDistance,
    formatDirectionsDistanceDelta,
    formatDirectionsDuration,
    formatDirectionsDurationDelta,
} from './directions';

export function getRoutePreviewOption({
    directRoute,
    fastestRouteNodeCount,
    routeOption,
}) {
    const isFastest = routeOption.routeKey === DIRECTIONS_ROUTE_FASTEST;
    const distanceLabel = formatDirectionsDistance(routeOption.distance);
    const durationLabel = formatDirectionsDuration(routeOption.duration);
    const arrivalLabel = formatDirectionsArrivalTime(routeOption.duration);
    if (product.slug === 'navigator') {
        const routeStyle = getNavigatorRouteStyle(routeOption.routeKey);
        return {
            id: routeOption.routeKey,
            title: routeOption.routeLabel,
            icon: <Icon color={routeStyle.color} name="navigation" size={22} />,
            routeStyle,
            distanceLabel,
            durationLabel,
            arrivalLabel,
        };
    }
    const durationDelta =
        !isFastest && directRoute
            ? formatDirectionsDurationDelta(
                  (routeOption.duration ?? 0) - (directRoute.duration ?? 0),
              )
            : '';
    const distanceDelta =
        !isFastest && directRoute
            ? formatDirectionsDistanceDelta(
                  (routeOption.distance ?? 0) - (directRoute.distance ?? 0),
              )
            : '';
    const fastestNodeCount =
        routeOption.nodeCount ??
        fastestRouteNodeCount ??
        directRoute?.nodeCount ??
        0;
    const cameraCount = isFastest
        ? fastestNodeCount
        : (routeOption.nodeCount ?? 0);
    const cameraLabel =
        cameraCount === 0
            ? 'No cameras'
            : `${cameraCount} camera${cameraCount === 1 ? '' : 's'}`;
    const routeDeltaLabel = [durationDelta, distanceDelta]
        .filter(Boolean)
        .join(' / ');
    const icon = isFastest ? 'zap' : 'shield-check';
    const accentColor = isFastest
        ? dafSemanticColors.routeFast
        : dafSemanticColors.routePrivate;
    const title = isFastest ? 'Fastest Route' : 'Private Route';
    return {
        id: routeOption.routeKey,
        title,
        icon: <Icon color={accentColor} name={icon} size={22} />,
        tone: isFastest ? 'info' : 'accent',
        distanceLabel,
        durationLabel,
        arrivalLabel,
        routeDeltaLabel,
        detail: (
            <View className="flex-row items-center gap-1">
                <Icon
                    color={
                        cameraCount === 0
                            ? dafSemanticColors.routePrivate
                            : dafSemanticColors.markerAlpr
                    }
                    name={cameraCount === 0 ? 'check' : 'scan-eye'}
                    size={14}
                />
                <Text
                    className={`text-[13px] font-semibold ${
                        cameraCount === 0
                            ? 'text-daf-text-brand'
                            : 'text-daf-alert'
                    }`}
                    numberOfLines={1}
                    testID={`directions-route-option-${routeOption.routeKey}-camera-count`}
                >
                    {cameraLabel}
                </Text>
            </View>
        ),
    };
}
