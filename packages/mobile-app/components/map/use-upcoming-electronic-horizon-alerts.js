import product from '@shared/mobile-app/product';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getSelectedDirectionsRouteOption } from './directions';
import {
    getDirectionsRouteCoordinatesAhead,
    getElectronicHorizonPrimaryCoordinates,
    getUpcomingElectronicHorizonAlerts,
} from './electronic-horizon';
import {
    addElectronicHorizonAlprCoverageListener,
    addElectronicHorizonAlprNodesListener,
    EMPTY_ELECTRONIC_HORIZON_ALPR_NODES,
    getElectronicHorizonAlprCoordinatePathStateKey,
    getElectronicHorizonAlprDirectionsRoutePathKey,
    getElectronicHorizonAlprPathStateKey,
    getSharedElectronicHorizonAlprCoverageComplete,
    getSharedElectronicHorizonAlprNodes,
    hydrateElectronicHorizonAlprNodes,
    refreshElectronicHorizonAlprNodesIfStale,
} from './electronic-horizon-alpr-store';
import { shouldRefreshLocationData } from './location-watch-options';
import { recordMapPerformanceSignpost } from './map-performance-signposts';
import { usePersistentRoadMatchingWatchIsActive } from './use-device-location';

const ELECTRONIC_HORIZON_ALPR_STALE_CHECK_INTERVAL_MS = 15 * 1000;
const EMPTY_ALERT_PATH_STATE = Object.freeze({
    coordinates: Object.freeze([]),
    coordinatePathStateKey: '',
    pathSource: 'none',
    pathStateKey: '',
});
const EMPTY_ALERT_COMPUTATION = Object.freeze({
    durationMs: 0,
    upcomingAlerts: Object.freeze([]),
});

function getElectronicHorizonAlertPathState({
    electronicHorizon,
    routeOption,
    userLocation,
}) {
    const activeRouteCoordinates = getDirectionsRouteCoordinatesAhead(
        routeOption?.coordinates,
        userLocation,
    );
    const pathSource =
        activeRouteCoordinates.length >= 2 ? 'route' : 'electronic-horizon';
    const electronicHorizonCoordinates =
        pathSource === 'electronic-horizon'
            ? getElectronicHorizonPrimaryCoordinates(electronicHorizon)
            : [];
    const coordinates =
        pathSource === 'route'
            ? activeRouteCoordinates
            : electronicHorizonCoordinates;

    return {
        coordinates,
        coordinatePathStateKey:
            getElectronicHorizonAlprCoordinatePathStateKey(coordinates),
        pathSource,
        pathStateKey: getElectronicHorizonAlprPathStateKey({
            coordinates,
            electronicHorizon:
                pathSource === 'electronic-horizon' ? electronicHorizon : null,
            pathSource,
            routePathKey:
                getElectronicHorizonAlprDirectionsRoutePathKey(routeOption),
        }),
    };
}

export function useUpcomingElectronicHorizonAlerts({
    directionsRoute,
    electronicHorizon,
    enabled = true,
    maximumPathDistanceMeters,
    policeAlerts,
    userLocation,
} = {}) {
    const selectedDirectionsRouteOption =
        getSelectedDirectionsRouteOption(directionsRoute);
    const { coordinates, coordinatePathStateKey, pathSource, pathStateKey } =
        useMemo(
            () =>
                enabled
                    ? getElectronicHorizonAlertPathState({
                          electronicHorizon,
                          routeOption: selectedDirectionsRouteOption,
                          userLocation,
                      })
                    : EMPTY_ALERT_PATH_STATE,
            [
                electronicHorizon,
                enabled,
                selectedDirectionsRouteOption,
                userLocation?.latitude,
                userLocation?.longitude,
            ],
        );
    const alertPathStateRef = useRef({ coordinates, pathStateKey });
    const persistentRoadMatchingWatchIsActive =
        usePersistentRoadMatchingWatchIsActive();
    const alprEnabled = enabled && product.slug !== 'navigator';
    const [alprNodes, setAlprNodes] = useState(
        alprEnabled
            ? getSharedElectronicHorizonAlprNodes()
            : EMPTY_ELECTRONIC_HORIZON_ALPR_NODES,
    );
    const [alprCoverageComplete, setAlprCoverageComplete] = useState(
        alprEnabled ? getSharedElectronicHorizonAlprCoverageComplete() : null,
    );

    alertPathStateRef.current = { coordinates, pathStateKey };

    const refreshAlprNodesIfStale = useCallback(() => {
        if (
            !shouldRefreshLocationData({
                appState: AppState.currentState,
                persistentRoadMatchingWatchIsActive,
            })
        ) {
            return;
        }

        const currentPathState = alertPathStateRef.current;

        if (!alprEnabled || currentPathState.coordinates.length < 2) {
            return;
        }

        return refreshElectronicHorizonAlprNodesIfStale({
            coordinates: currentPathState.coordinates,
            primaryPathKey: currentPathState.pathStateKey,
        });
    }, [alprEnabled, persistentRoadMatchingWatchIsActive]);

    useEffect(() => {
        if (alprEnabled) {
            refreshAlprNodesIfStale();
        }
    }, [
        coordinatePathStateKey,
        alprEnabled,
        pathStateKey,
        refreshAlprNodesIfStale,
    ]);

    useEffect(() => {
        if (!alprEnabled) {
            setAlprNodes(EMPTY_ELECTRONIC_HORIZON_ALPR_NODES);
            setAlprCoverageComplete(null);

            return undefined;
        }

        setAlprNodes(getSharedElectronicHorizonAlprNodes());
        const alprNodesSubscription =
            addElectronicHorizonAlprNodesListener(setAlprNodes);
        const alprCoverageSubscription =
            addElectronicHorizonAlprCoverageListener(setAlprCoverageComplete);

        void hydrateElectronicHorizonAlprNodes();

        const intervalId = setInterval(
            refreshAlprNodesIfStale,
            ELECTRONIC_HORIZON_ALPR_STALE_CHECK_INTERVAL_MS,
        );
        const appStateSubscription = AppState.addEventListener(
            'change',
            (appState) => {
                if (appState === 'active') {
                    refreshAlprNodesIfStale();
                }
            },
        );

        refreshAlprNodesIfStale();

        return () => {
            alprNodesSubscription.remove();
            alprCoverageSubscription.remove();
            clearInterval(intervalId);
            appStateSubscription.remove();
        };
    }, [alprEnabled, refreshAlprNodesIfStale]);

    const upcomingAlertComputation = useMemo(() => {
        if (!enabled) {
            return EMPTY_ALERT_COMPUTATION;
        }

        const startedAt = Date.now();
        const upcomingAlerts = getUpcomingElectronicHorizonAlerts({
            alprNodes,
            electronicHorizon,
            maximumPathDistanceMeters,
            pathCoordinates: coordinates,
            policeAlerts,
        });

        return {
            durationMs: Math.max(0, Date.now() - startedAt),
            upcomingAlerts,
        };
    }, [
        alprNodes,
        coordinates,
        electronicHorizon,
        enabled,
        maximumPathDistanceMeters,
        policeAlerts,
    ]);

    useEffect(() => {
        if (!enabled) {
            return;
        }

        recordMapPerformanceSignpost('alerts.compute.completed', {
            alprNodeCount: alprNodes.length,
            durationMs: upcomingAlertComputation.durationMs,
            pathSource,
            upcomingAlertCount: upcomingAlertComputation.upcomingAlerts.length,
        });
    }, [alprNodes.length, enabled, pathSource, upcomingAlertComputation]);

    return {
        pathSource,
        pathPointCount: coordinates.length,
        alprCoverageComplete,
        alprNodes,
        upcomingAlerts: upcomingAlertComputation.upcomingAlerts,
    };
}
