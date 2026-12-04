export * from '../packages/automotive/template-state.js';

function getAutoPlayNodeCount(value) {
    if (value === null || value === undefined || value === '') {
        return null;
    }

    const nodeCount = Number(value);

    return Number.isFinite(nodeCount)
        ? Math.max(0, Math.floor(nodeCount))
        : null;
}

export function getAutoPlayPotentiallyAvoidedNodeCount(
    routeOption,
    baselineRouteOption,
    route,
) {
    const baselineNodeCount =
        getAutoPlayNodeCount(
            route?.fastestRouteNodeCount ?? baselineRouteOption?.nodeCount,
        ) ??
        baselineRouteOption?.cameraCandidates?.length ??
        0;
    const routeNodeCount =
        getAutoPlayNodeCount(routeOption?.nodeCount) ??
        routeOption?.cameraCandidates?.length ??
        0;

    return Math.max(0, baselineNodeCount - routeNodeCount);
}

export function getAutoPlayMapContentVisibility({
    routePreviewIsActive,
    searchResultsMapIsActive,
    surveillanceMarkersVisible,
}) {
    const transientMapContextIsActive = Boolean(
        routePreviewIsActive || searchResultsMapIsActive,
    );

    return {
        compassIsVisible: !transientMapContextIsActive,
        drivingStatusIsVisible: !transientMapContextIsActive,
        surveillanceMarkersVisible: Boolean(
            surveillanceMarkersVisible && !searchResultsMapIsActive,
        ),
        userLocationPuckVisible: true,
    };
}
