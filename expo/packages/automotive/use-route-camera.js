import { useEffect, useMemo, useRef } from 'react';
import {
    getAutoPlayRoutePreviewFitKey,
    getAutoPlaySearchResultsFitKey,
} from './template-state.js';

export function useAutomotiveRouteCamera({
    activeDirectionsRoute,
    controller,
    createNavigationOverviewBoundsTracker,
    displayedDirectionsRoute,
    getDirectionsRouteBounds,
    getDirectionsRouteOptionsBounds,
    getSubmittedSearchResultsBounds,
    isDrivingMode,
    isNavigating,
    isRootMapSurface,
    logAction,
    overviewIsActive,
    routePreviewIsActive,
    submittedSearchQuery,
    submittedSearchResults,
    userLocation,
    viewportKey,
}) {
    const fittedDirectionsRouteKeyRef = useRef('');
    const fittedDrivingRouteOverviewKeyRef = useRef('');
    const fittedSearchResultsKeyRef = useRef('');
    const trackNavigationOverviewBounds = useMemo(
        () => createNavigationOverviewBoundsTracker(),
        [createNavigationOverviewBoundsTracker],
    );
    const navigationOverviewBounds = useMemo(
        () =>
            isRootMapSurface && activeDirectionsRoute && overviewIsActive
                ? trackNavigationOverviewBounds(
                      activeDirectionsRoute,
                      userLocation,
                  )
                : null,
        [
            isRootMapSurface,
            activeDirectionsRoute,
            overviewIsActive,
            userLocation,
            trackNavigationOverviewBounds,
        ],
    );

    useEffect(() => {
        if (!isRootMapSurface || !activeDirectionsRoute || !overviewIsActive) {
            if (
                !overviewIsActive ||
                (isRootMapSurface && !activeDirectionsRoute)
            ) {
                fittedDrivingRouteOverviewKeyRef.current = '';
            }

            return undefined;
        }

        const bounds = navigationOverviewBounds;
        const overviewKey = [
            bounds?.sw,
            bounds?.ne,
            activeDirectionsRoute.selectedRouteKey,
            activeDirectionsRoute.routeKey,
            viewportKey,
        ]
            .flat()
            .join(':');

        if (
            !bounds ||
            fittedDrivingRouteOverviewKeyRef.current === overviewKey
        ) {
            return undefined;
        }

        let requestIsCurrent = true;

        void controller
            .fitDrivingCameraToBounds(bounds, {
                adaptsPaddingToViewport: true,
                allowBeforeMapReady: true,
                duration: 500,
                shouldApply: () => requestIsCurrent,
            })
            .then((wasFitted) => {
                if (requestIsCurrent && wasFitted) {
                    fittedDrivingRouteOverviewKeyRef.current = overviewKey;
                    logAction('driving-route-overview-fitted');
                }
            });

        return () => {
            requestIsCurrent = false;
        };
    }, [
        activeDirectionsRoute,
        navigationOverviewBounds,
        logAction,
        controller.fitDrivingCameraToBounds,
        controller.isMapReady,
        overviewIsActive,
        isRootMapSurface,
        viewportKey,
    ]);

    useEffect(() => {
        if (
            !isRootMapSurface ||
            !controller.isMapReady ||
            submittedSearchResults.length === 0
        ) {
            fittedSearchResultsKeyRef.current = '';
            return;
        }

        const bounds = getSubmittedSearchResultsBounds(submittedSearchResults);
        const searchResultsFitKey = getAutoPlaySearchResultsFitKey({
            bounds,
            query: submittedSearchQuery,
            viewportKey,
        });

        if (
            !bounds ||
            !searchResultsFitKey ||
            fittedSearchResultsKeyRef.current === searchResultsFitKey
        ) {
            return;
        }

        let isCancelled = false;
        const fitSearchResultsToBounds = async () => {
            if (fittedSearchResultsKeyRef.current === searchResultsFitKey) {
                return true;
            }

            if (
                await controller.fitCameraToBounds(bounds, {
                    adaptsPaddingToViewport: true,
                    shouldApply: () => !isCancelled,
                })
            ) {
                if (!isCancelled) {
                    fittedSearchResultsKeyRef.current = searchResultsFitKey;
                    logAction('search-results-fitted');
                }

                return true;
            }

            return false;
        };

        void fitSearchResultsToBounds();

        return () => {
            isCancelled = true;
        };
    }, [
        submittedSearchQuery,
        getSubmittedSearchResultsBounds,
        logAction,
        controller.fitCameraToBounds,
        controller.isMapReady,
        isRootMapSurface,
        submittedSearchResults,
        viewportKey,
    ]);

    useEffect(() => {
        if (!displayedDirectionsRoute || !controller.isMapReady) {
            return;
        }

        const navigationFallbackFitIsNeeded = Boolean(
            isNavigating && isDrivingMode && !userLocation,
        );

        if (!routePreviewIsActive && !navigationFallbackFitIsNeeded) {
            return;
        }

        const bounds = routePreviewIsActive
            ? (getDirectionsRouteOptionsBounds(displayedDirectionsRoute) ??
              displayedDirectionsRoute.bounds)
            : (getDirectionsRouteBounds(displayedDirectionsRoute) ??
              displayedDirectionsRoute.bounds);
        const boundsKey = [bounds?.sw, bounds?.ne]
            .flat()
            .filter((coordinate) => Number.isFinite(Number(coordinate)))
            .join(',');
        const routeFitKey = routePreviewIsActive
            ? getAutoPlayRoutePreviewFitKey({
                  bounds,
                  route: displayedDirectionsRoute,
                  viewportKey,
              })
            : [
                  'navigation',
                  displayedDirectionsRoute.requestedAt,
                  displayedDirectionsRoute.selectedRouteKey,
                  displayedDirectionsRoute.routeKey,
                  displayedDirectionsRoute.destination?.id,
                  displayedDirectionsRoute.destination?.label,
                  displayedDirectionsRoute.destination?.inputValue,
                  boundsKey,
                  viewportKey,
              ].join(':');

        if (
            routeFitKey &&
            fittedDirectionsRouteKeyRef.current === routeFitKey
        ) {
            return;
        }

        let isCancelled = false;
        const fitRouteToBounds = async () => {
            if (fittedDirectionsRouteKeyRef.current === routeFitKey) {
                return true;
            }

            if (
                await controller.fitCameraToBounds(bounds, {
                    adaptsPaddingToViewport: routePreviewIsActive,
                    shouldApply: () => !isCancelled,
                })
            ) {
                if (!isCancelled) {
                    fittedDirectionsRouteKeyRef.current = routeFitKey;
                }

                return true;
            }

            return false;
        };

        void fitRouteToBounds();

        return () => {
            isCancelled = true;
        };
    }, [
        isNavigating,
        getDirectionsRouteBounds,
        getDirectionsRouteOptionsBounds,
        controller.fitCameraToBounds,
        controller.isMapReady,
        displayedDirectionsRoute,
        isDrivingMode,
        userLocation,
        routePreviewIsActive,
        viewportKey,
    ]);
}
