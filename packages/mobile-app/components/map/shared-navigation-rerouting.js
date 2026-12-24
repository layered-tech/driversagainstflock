import product from '@shared/mobile-app/product';
import { createReroutingController } from '@shared/navigation-core/rerouting.js';
import * as routing from './directions';

export function createSharedNavigationReroutingController({
    getDirections,
    getShowZone = () => false,
    ...options
}) {
    return createReroutingController({
        ...options,
        // Alternative indices describe only the original trip. After a deviation
        // the new origin may have a different number and ordering of paths.
        routing:
            product.slug === 'navigator'
                ? {
                      ...routing,
                      getSelectedDirectionsRouteKey: () =>
                          routing.DIRECTIONS_ROUTE_FASTEST,
                  }
                : routing,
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
