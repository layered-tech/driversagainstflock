import { createReroutingController } from '../../packages/navigation-core/rerouting.js';
import * as routing from './directions';

export function createSharedNavigationReroutingController({
    getDirections,
    getShowZone = () => false,
    ...options
}) {
    return createReroutingController({
        ...options,
        routing,
        requestRoute: (route, request) =>
            getDirections({
                ...request,
                advancedRouteSettings: route.advancedRouteSettings,
                showZone: getShowZone(),
            }),
        getRouteDetails: (route, response) => ({
            advancedRouteSettings: route.advancedRouteSettings,
            debugGeometry: response.debugGeometry,
            exclusionZone: response.exclusionZone,
        }),
    });
}
