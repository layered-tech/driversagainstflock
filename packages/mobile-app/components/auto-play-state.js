import product from '@shared/mobile-app/product';
import { useSyncExternalStore } from 'react';
import { DRIVING_MAP_VIEW_PERSPECTIVE } from './map/driving-map-view';

export const DEFAULT_AUTO_PLAY_STATE = {
    detailText:
        product.slug === 'navigator'
            ? 'Search for a destination to start a route.'
            : 'Search for a destination to start a private route.',
    directionsRoute: null,
    drivingMapViewMode: DRIVING_MAP_VIEW_PERSPECTIVE,
    drivingModeIsActive: true,
    errorText: '',
    isNavigating: false,
    maneuverText: '',
    routeDistanceText: '',
    routeDurationText: '',
    routeLoading: null,
    searchLoading: null,
    routeName: '',
    statusLabel: 'Ready',
    submittedSearchQuery: '',
    submittedSearchResults: [],
    title: product.name,
};

let autoPlayState = DEFAULT_AUTO_PLAY_STATE;

const autoPlayStateListeners = new Set();

export function getAutoPlayState() {
    return autoPlayState;
}

export function setAutoPlayState(nextState) {
    autoPlayState = {
        ...autoPlayState,
        ...nextState,
    };

    autoPlayStateListeners.forEach((listener) => listener(autoPlayState));
}

function subscribeToAutoPlayState(listener) {
    autoPlayStateListeners.add(listener);

    return () => {
        autoPlayStateListeners.delete(listener);
    };
}

export function useAutoPlayState() {
    return useSyncExternalStore(
        subscribeToAutoPlayState,
        getAutoPlayState,
        getAutoPlayState,
    );
}
