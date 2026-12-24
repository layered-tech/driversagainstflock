import product from '@shared/mobile-app/product';
import {
    getPrivateCacheItem,
    setPrivateCacheItem,
} from '../../lib/private-cache-storage';
import { getAdvancedRouteSettingsKey } from './advanced-route-settings';
import { BACKGROUND_ALERT_STORAGE_TIMEOUT_MS } from './background-alert-budget';
import { getSelectedDirectionsRouteOption } from './directions';
import { createMapPreferencesPersistenceScheduler } from './map-preferences-persistence';
import { createDriveSession } from '@shared/navigation-core/drive-session.js';

export const SHARED_ROUTING_STATE_STORAGE_KEY =
    product.slug === 'navigator'
        ? 'navigator.sharedRoutingState.v1'
        : 'driversagainstflock.sharedRoutingState.v1';

const sharedRoutingStatePersistenceScheduler =
    createMapPreferencesPersistenceScheduler({
        write: (serializedState) =>
            setPrivateCacheItem(
                SHARED_ROUTING_STATE_STORAGE_KEY,
                serializedState,
            ),
    });
const routeCoordinatesSyncKeyCache = new WeakMap();
const routeCameraArraySyncKeyCache = new WeakMap();
function getCoordinateSyncKey(coordinate) {
    if (!Array.isArray(coordinate) || coordinate.length < 2) {
        return '';
    }

    return coordinate
        .slice(0, 2)
        .map((value) => {
            const numericValue = Number(value);

            return Number.isFinite(numericValue) ? numericValue.toFixed(6) : '';
        })
        .join(',');
}

function getRouteCoordinatesSyncKey(coordinates) {
    if (!Array.isArray(coordinates)) {
        return '';
    }

    const cachedKey = routeCoordinatesSyncKeyCache.get(coordinates);

    if (cachedKey) {
        return cachedKey;
    }

    let hash = 2166136261;

    coordinates.forEach((coordinate) => {
        const coordinateKey = `${getCoordinateSyncKey(coordinate)};`;

        for (let index = 0; index < coordinateKey.length; index += 1) {
            hash = Math.imul(hash ^ coordinateKey.charCodeAt(index), 16777619);
        }
    });

    const key = `${coordinates.length}:${(hash >>> 0).toString(36)}`;

    routeCoordinatesSyncKeyCache.set(coordinates, key);

    return key;
}

function getRouteCameraArraySyncKey(cameras) {
    if (!Array.isArray(cameras)) {
        return '';
    }

    const cachedKey = routeCameraArraySyncKeyCache.get(cameras);

    if (cachedKey) {
        return cachedKey;
    }

    const cameraKeys = cameras
        .map((camera) => {
            const directions = Array.isArray(camera?.directions)
                ? camera.directions
                      .map(
                          (direction) =>
                              `${direction?.start ?? ''}:${direction?.end ?? ''}:${direction?.isRange === true || direction?.is_range === true ? 1 : 0}`,
                      )
                      .sort()
                      .join(',')
                : '';

            return [
                camera?.osmId ?? camera?.osm_id ?? '',
                getCoordinateSyncKey(camera?.coordinate),
                camera?.directionKnown === true ||
                camera?.direction_known === true
                    ? 1
                    : 0,
                directions,
            ].join(':');
        })
        .sort();
    let hash = 2166136261;

    for (const cameraKey of cameraKeys) {
        for (let index = 0; index < cameraKey.length; index += 1) {
            hash = Math.imul(hash ^ cameraKey.charCodeAt(index), 16777619);
        }
    }

    const key = `${cameras.length}:${(hash >>> 0).toString(36)}`;

    routeCameraArraySyncKeyCache.set(cameras, key);

    return key;
}

function getRouteCameraContractSyncKey(route, selectedRouteOption) {
    const routeOptions = route?.routes
        ? Object.values(route.routes)
        : Array.isArray(route?.routeOptions)
          ? route.routeOptions
          : selectedRouteOption
            ? [selectedRouteOption]
            : [];

    return [
        route?.avoidanceSearchComplete === true ? 1 : 0,
        ...routeOptions
            .filter(Boolean)
            .map((routeOption) =>
                [
                    routeOption.routeKey ?? '',
                    routeOption.cameraCoverageComplete === true ? 1 : 0,
                    getRouteCameraArraySyncKey(routeOption.cameraCandidates),
                    getRouteCameraArraySyncKey(
                        routeOption.monitoringCameraNodes,
                    ),
                ].join(':'),
            )
            .sort(),
    ].join(';');
}

export function getDirectionsRouteGeometrySyncKey(route) {
    if (!route) {
        return '';
    }

    const routeOption = getSelectedDirectionsRouteOption(route);

    return [
        route.requestedAt ?? '',
        route.selectedRouteKey ?? route.routeKey ?? routeOption?.routeKey ?? '',
        route.destination?.id ??
            route.destination?.placeId ??
            route.destination?.label ??
            route.destination?.inputValue ??
            '',
        route.start?.id ??
            route.start?.placeId ??
            route.start?.label ??
            route.start?.inputValue ??
            '',
        routeOption?.distance ?? '',
        routeOption?.duration ?? '',
        routeOption?.coordinates?.length ?? '',
        getRouteCoordinatesSyncKey(routeOption?.coordinates),
    ].join('|');
}

export function getDirectionsRouteSyncKey(route) {
    if (!route) {
        return '';
    }

    const routeOption = getSelectedDirectionsRouteOption(route);

    return [
        getDirectionsRouteGeometrySyncKey(route),
        getRouteCameraContractSyncKey(route, routeOption),
        getAdvancedRouteSettingsKey(route.advancedRouteSettings),
    ].join('|');
}

export function routingStatesAreEqual(firstState, secondState) {
    return (
        Boolean(firstState?.drivingModeIsActive) ===
            Boolean(secondState?.drivingModeIsActive) &&
        getDirectionsRouteSyncKey(firstState?.directionsRoute) ===
            getDirectionsRouteSyncKey(secondState?.directionsRoute)
    );
}

const session = createDriveSession({
    read: () => getPrivateCacheItem(SHARED_ROUTING_STATE_STORAGE_KEY),
    persist: (value) =>
        sharedRoutingStatePersistenceScheduler.schedule(value, {
            immediate: true,
        }),
    readTimeoutMs: BACKGROUND_ALERT_STORAGE_TIMEOUT_MS,
    routingStatesAreEqual,
});

export const getSharedRoutingState = session.getSharedRoutingState;
export const sharedRoutingStateCanPublish =
    session.sharedRoutingStateCanPublish;
export const hydrateSharedRoutingStateAsync =
    session.hydrateSharedRoutingStateAsync;
export const getSharedRoutingStateForBackgroundAsync =
    session.getSharedRoutingStateForBackgroundAsync;
export const setSharedRoutingState = session.setSharedRoutingState;
export const addSharedRoutingStateListener =
    session.addSharedRoutingStateListener;
