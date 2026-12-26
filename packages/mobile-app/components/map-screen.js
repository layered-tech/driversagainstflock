import product from '@shared/mobile-app/product';
import { usePersistentMapEnabled } from './map/persistent-map-host';
import { NativeNavigationAction } from './root/native-navigation';
import { useDuoDevice } from './root/duo-device-context';
import { getDuoPaneLayout } from './map/duo-bottom-sheet-layout';
import { getTabletPaneLayout } from './map/responsive-map-layout';
import { BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import { useIsFocused, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from '../lib/safe-area-insets';
import { ContributeCrosshair } from './contribute/contribute-crosshair';
import { ContributePlacementOverlay } from './contribute/contribute-placement-overlay';
import { ContributePlacementSheet } from './contribute/contribute-placement-sheet';
import { ContributeStartSheet } from './contribute/contribute-start-sheet';
import { useContribute } from './contribute/contribute-state';
import {
    fitRouteComparisonCamera,
    getDisplayedMapStyleURL,
    refitDuoMapViewport,
} from './map-screen-behavior';
import { logMapDrivingStarted, logMapDrivingStopped } from './map/analytics';
import { getMockMarkerPointsSnapshot } from './map/api-mocks';
import { useMapCameraPadding } from './map/camera-focus-padding';
import {
    MAPBOX_STANDARD_SATELLITE_STYLE_URL,
    SHOW_MAP_DEBUG_CONTROLS,
} from './map/config';
import {
    DIRECTIONS_ROUTE_SHEET_SNAP_POINTS,
    SEARCH_RESULTS_SHEET_SNAP_POINTS,
} from './map/constants';
import {
    DEBUG_OVERLAY_CAMERA,
    DEBUG_OVERLAY_CAMERA_FOCUS,
    DEBUG_OVERLAY_DIRECTIONS_GEOMETRY,
    DEBUG_OVERLAY_ELECTRONIC_HORIZON,
} from './map/debug-overlays';
import {
    createNavigationOverviewBoundsTracker,
    DIRECTIONS_MODE_DIRECTIONS,
    getDirectionsRouteBounds,
    getDirectionsRouteOptionsBounds,
    getSelectedDirectionsRouteOption,
    makeDirectionsDebugFeatureCollection,
    makeDirectionsRouteFeatureCollection,
} from './map/directions';
import { DirectionsRouteSheet } from './map/directions-route-sheet';
import { DrivingGuidanceOverlay } from './map/driving-guidance-overlay';
import { DrivingKeepAwake } from './map/driving-keep-awake';
import {
    DRIVING_MAP_VIEW_PERSPECTIVE,
    DRIVING_MAP_VIEW_ROUTE_OVERVIEW,
    getDrivingRouteOverviewPadding,
    getNextDrivingMapViewMode,
    shouldShowDrivingMapStatus,
} from './map/driving-map-view';
import { makeElectronicHorizonDebugFeatureCollection } from './map/electronic-horizon-debug';
import { makeMarkerFeatureCollection } from './map/geo';
import { LocationPermissionSheet } from './map/location-permission-sheet';
import { MapCanvas } from './map/map-canvas';
import { MapControlIcon } from './map/map-control-icon';
import { MapControlsOverlay } from './map/map-controls-overlay';
import { MapDebugControls } from './map/map-debug-controls';
import { MapFullScreenSearch } from './map/map-full-screen-search';
import { MapLayerSheet } from './map/map-layer-controls';
import { E2EMarkerTapOverlay } from './map/map-marker-views';
import {
    MapScreenProviders,
    useDirectionsRouteContextValue,
    useMapCanvasContextValue,
    useMapControlsContextValue,
    useMapDebugControlsContextValue,
    useMapLayerContextValue,
    useMapLocationContextValue,
    useMapSearchContextValue,
    useMarkerDetailsContextValue,
    usePermissionSheetContextValue,
    usePlaceSheetContextValue,
    useSearchResultsContextValue,
} from './map/map-screen-context';
import { MapSearchOverlay } from './map/map-search-overlay';
import { MarkerNotice } from './map/marker-loading-indicator';
import { MarkerDetailsSheet } from './map/marker-details-sheet';
import { getNavigationPuckSize } from './map/navigation-puck-layout';
import { RoadCorridorE2EProbe } from './map/road-corridor-e2e-probe';
import { RoadMatchingE2EProbe } from './map/road-matching-e2e-probe';
import { RouteExportModal } from './map/route-export-modal';
import { SearchResultsSheet } from './map/search-results-sheet';
import { SelectedPlaceSheet } from './map/selected-place-sheet';
import {
    useSharedMapLocationState,
    useSharedMapState,
} from './map/shared-map-state';
import {
    useDrivingModeLifecycle,
    useStartDrivingAction,
} from './map/use-driving-mode-lifecycle';
import { useMapApiMockControls } from './map/use-map-api-mock-controls';
import {
    useMapBottomSheetTrackingHandlers,
    useMapSearchBottomSheetTrackingHandlers,
} from './map/use-map-bottom-sheet-tracking-handlers';
import { useMapLayerSheetActions } from './map/use-map-layer-sheet-actions';
import { useMapboxStandardLightPreset } from './map/use-map-light-preset';
import { useMapLocationController } from './map/use-map-location-controller';
import {
    useMapMarkerInteractionHandlers,
    useMapMarkerSelectionState,
} from './map/use-map-marker-selection';
import { useMapPresentation } from './map/use-map-presentation';
import { useMapSearch } from './map/use-map-search';
import { makeWazePoliceAlertFeatureCollection } from './map/waze-alerts-api';

// Marker and POI taps are suppressed while contribute placement owns the map.
function noopMapInteractionHandler() {}

export default function LocationMapScreen({
    initialSearchMode,
    searchOverlayVisible,
    searchSource,
} = {}) {
    const persistentMap = usePersistentMapEnabled();
    const lockOnLocationUpdateAnimationDurationRef = useRef(null);
    const fittedDirectionsRouteChoicesKeyRef = useRef('');
    const fittedDrivingRouteOverviewKeyRef = useRef('');
    // Set by every programmatic sheet dismiss so the sheets' onDismiss handlers can
    // distinguish a user drag-to-close from an internal flow transition.
    const placeSheetProgrammaticDismissRef = useRef(false);
    const directionsRouteSheetProgrammaticDismissRef = useRef(false);
    const directionsRouteSheetHasMountedRef = useRef(false);
    // Latest-value ref for the route sheet's user-close handler, since the route
    // tracking handlers are created before `searchController` exists.
    const directionsRouteUserCloseRef = useRef(null);
    const [drivingLocationAnchorY, setDrivingLocationAnchorY] =
        useState(undefined);
    const [drivingMapViewMode, setDrivingMapViewMode] = useState(
        DRIVING_MAP_VIEW_PERSPECTIVE,
    );
    const [routeExportIsVisible, setRouteExportIsVisible] = useState(false);
    const { height: windowHeight, width: windowWidth } = useWindowDimensions();
    const duoDevice = useDuoDevice();
    const paneHeaderControls =
        windowWidth >= 768 &&
        (Platform.isPad || (Platform.OS === 'android' && duoDevice));
    const navigationPuckSize = useMemo(
        () =>
            getNavigationPuckSize({
                platform: Platform.OS,
                viewportHeight: windowHeight,
                viewportWidth: windowWidth,
            }),
        [windowHeight, windowWidth],
    );
    const bottomSheetAnimatedPosition = useSharedValue(windowHeight);
    const navigation = useNavigation();
    const safeAreaInsets = useSafeAreaInsets();
    const drivingCameraViewportInsets = useMemo(() => {
        const pane = Platform.isPad
            ? getTabletPaneLayout(windowWidth, safeAreaInsets)
            : duoDevice && getDuoPaneLayout(windowWidth, safeAreaInsets);
        return pane
            ? {
                  paddingLeft: pane.left + pane.width + 12,
                  paddingRight: safeAreaInsets.right,
                  paddingTop: safeAreaInsets.top,
                  paddingBottom: safeAreaInsets.bottom,
              }
            : undefined;
    }, [
        duoDevice,
        windowWidth,
        safeAreaInsets.left,
        safeAreaInsets.right,
        safeAreaInsets.top,
        safeAreaInsets.bottom,
    ]);
    const screenIsFocused = useIsFocused();
    const contributeTourTargets = useRef({});
    const { contributePlacementIsActive, pins: contributePins } =
        useContribute();
    const {
        advancedRouteSettings,
        debugOverlayVisibility,
        debugOverlayIsVisible,
        drivingModeIsActive,
        handleMarkerLoadingIndicatorHidden,
        initialCameraSettings,
        mapLightPresetPreference,
        mapPreferencesAreLoaded,
        mapStyleURL,
        mapTrafficEnabled,
        surveillanceMarkersVisible,
        markerClustersEnabled,
        cameraConesVisible,
        electronicHorizon,
        preferPrivateRoutes,
        policeAlerts,
        policeAlertsVisible,
        directionsRoute,
        markerLoadedAt,
        markerLoadError,
        markerLoadingIndicatorIsVisible,
        markerPoints,
        localityBoundary,
        pendingDirectionsRequest,
        pendingSearchResultRestore,
        renderMarkerLoadingIndicator,
        scheduleMarkerLoad: scheduleSharedMarkerLoad,
        setDirectionsRoute,
        setAdvancedRouteSettings,
        setDrivingModeIsActive,
        setDebugOverlayVisibility,
        setMapLightPresetPreference,
        setMapStyleURL,
        setMapTrafficEnabled,
        setSurveillanceMarkersVisible,
        setMarkerClustersEnabled,
        setCameraConesVisible,
        setPreferPrivateRoutes,
        setPoliceAlertsVisible,
        setLocalityBoundary,
        setPendingDirectionsRequest,
        setPendingSearchResultRestore,
    } = useSharedMapState();
    const { setUserLocation, userLocation } = useSharedMapLocationState();
    const isDrivingMode = drivingModeIsActive;
    const routeExportIsAvailable =
        SHOW_MAP_DEBUG_CONTROLS && debugOverlayIsVisible;

    useEffect(() => {
        if (!isDrivingMode) {
            setDrivingLocationAnchorY(undefined);
        }
    }, [isDrivingMode]);

    const cameraDebugStateUpdatesEnabled =
        SHOW_MAP_DEBUG_CONTROLS &&
        debugOverlayVisibility?.[DEBUG_OVERLAY_CAMERA] === true;
    const cameraFocusDebugOverlayIsVisible =
        SHOW_MAP_DEBUG_CONTROLS &&
        mapPreferencesAreLoaded &&
        debugOverlayVisibility?.[DEBUG_OVERLAY_CAMERA_FOCUS] === true;
    const mapLightPreset = useMapboxStandardLightPreset(
        mapLightPresetPreference,
        userLocation,
    );
    const {
        markerDetailsIsOpenRef,
        markerDetailsSheetRef,
        markerTapTimestampRef,
        pendingMarkerSelectionRef,
        selectedMarker,
        selectedMarkerId,
        setSelectedMarker,
    } = useMapMarkerSelectionState({ markerPoints });
    const {
        activeDirectionsRouteSheetCoverageRatio,
        directionsRouteSheetTrackingHandlers,
        markerDetailsSheetTrackingHandlers,
        permissionSheetTrackingHandlers,
    } = useMapBottomSheetTrackingHandlers({
        bottomSheetAnimatedPosition,
        directionsRouteSheetHasMountedRef,
        directionsRouteSheetProgrammaticDismissRef,
        directionsRouteUserCloseRef,
        markerDetailsIsOpenRef,
        pendingMarkerSelectionRef,
        setSelectedMarker,
        windowHeight,
    });
    const {
        cameraFocusPadding,
        directionsRouteCameraPadding,
        searchResultsCameraPadding,
        sideSheetLayoutIsActive,
    } = useMapCameraPadding({
        activeDirectionsRouteSheetCoverageRatio,
        safeAreaInsets,
        windowHeight,
        windowWidth,
    });
    const locationController = useMapLocationController({
        cameraFocusPadding,
        cameraDebugStateUpdatesEnabled,
        drivingCameraFollowViewportAnchorY: drivingLocationAnchorY,
        drivingCameraViewportInsets,
        drivingMapViewMode,
        initialCameraSettings,
        isDrivingMode,
        lockOnLocationUpdateAnimationDurationRef,
        mapBearingUpdatesEnabled: Boolean(selectedMarker),
        mapPreferencesAreLoaded,
        markersAreVisible: surveillanceMarkersVisible,
        markerLoadedAt,
        scheduleSharedMarkerLoad,
        screenIsFocused,
        setUserLocation,
        userLocation,
    });
    const { e2eMapApiMocksAreRequested } = useMapApiMockControls({
        locationController,
    });
    const e2eMarkerTapTargets = useMemo(
        () => (e2eMapApiMocksAreRequested ? getMockMarkerPointsSnapshot() : []),
        [e2eMapApiMocksAreRequested],
    );
    const searchController = useMapSearch({
        advancedRouteSettings,
        directionsDebugGeometryIsEnabled:
            debugOverlayVisibility?.[DEBUG_OVERLAY_DIRECTIONS_GEOMETRY] ===
            true,
        directionsRouteCameraPadding,
        directionsRoute,
        directionsRouteSheetHasMountedRef,
        directionsRouteSheetProgrammaticDismissRef,
        fitCameraToBounds: locationController.fitCameraToBounds,
        initialSearchMode,
        isMountedRef: locationController.isMountedRef,
        moveCameraToPlace: locationController.moveCameraToPlace,
        pendingDirectionsRequest,
        pendingSearchResultRestore,
        placeSheetProgrammaticDismissRef,
        searchResultRestoreEnabled: !isDrivingMode,
        searchResultsCameraPadding,
        searchSource,
        setDirectionsRoute,
        setAdvancedRouteSettings,
        setLocalityBoundary,
        setPendingDirectionsRequest,
        setPendingSearchResultRestore,
        userLocation,
    });
    // Point the route sheet's user-close ref at the back-arrow teardown now that
    // `searchController` exists (the route tracking handlers were created earlier).
    directionsRouteUserCloseRef.current =
        searchController.handleDirectionsModeDismiss;
    const {
        placeSheetTrackingHandlers,
        submittedSearchResultsSheetTrackingHandlers,
    } = useMapSearchBottomSheetTrackingHandlers({
        bottomSheetAnimatedPosition,
        handleClearSelectedSearchResult:
            searchController.handleClearSelectedSearchResult,
        handlePlaceSheetDismiss: searchController.handlePlaceSheetDismiss,
        handleSubmittedSearchResultsSheetDismiss:
            searchController.handleSubmittedSearchResultsSheetDismiss,
        placeSheetProgrammaticDismissRef,
        windowHeight,
    });
    const {
        handleMapPress,
        handleMarkerDetailsRecenterPress,
        handleMarkerSourcePress,
    } = useMapMarkerInteractionHandlers({
        locationController,
        markerDetailsIsOpenRef,
        markerDetailsSheetRef,
        markerPoints,
        markerTapTimestampRef,
        pendingMarkerSelectionRef,
        searchController,
        selectedMarker,
        selectedMarkerId,
        setSelectedMarker,
    });
    const selectedDirectionsRouteOption = useMemo(
        () => getSelectedDirectionsRouteOption(directionsRoute),
        [directionsRoute],
    );
    const trackNavigationOverviewBounds = useMemo(
        () => createNavigationOverviewBoundsTracker(),
        [],
    );
    const drivingRouteOverviewBounds = useMemo(
        () =>
            isDrivingMode &&
            drivingMapViewMode === DRIVING_MAP_VIEW_ROUTE_OVERVIEW
                ? trackNavigationOverviewBounds(directionsRoute, userLocation)
                : null,
        [
            isDrivingMode,
            drivingMapViewMode,
            directionsRoute,
            userLocation,
            trackNavigationOverviewBounds,
        ],
    );
    const drivingRouteOverviewPadding = useMemo(
        () => getDrivingRouteOverviewPadding(safeAreaInsets),
        [
            safeAreaInsets.bottom,
            safeAreaInsets.left,
            safeAreaInsets.right,
            safeAreaInsets.top,
        ],
    );
    const freeDriveIsActive = isDrivingMode && !selectedDirectionsRouteOption;
    const mapSearchOverlayIsVisible =
        searchOverlayVisible ?? (!isDrivingMode || freeDriveIsActive);
    const directionsFormIsActive =
        searchController.searchMode === DIRECTIONS_MODE_DIRECTIONS;
    const routeComparisonIsActive = Boolean(
        !isDrivingMode && directionsRoute && selectedDirectionsRouteOption,
    );
    const directionsModeIsActive =
        directionsFormIsActive || routeComparisonIsActive;
    const markerDetailsModeIsActive = Boolean(!isDrivingMode && selectedMarker);
    const placeDetailsModeIsActive = Boolean(
        !isDrivingMode &&
        !directionsModeIsActive &&
        searchController.selectedSearchResult,
    );
    const mapChromeIsVisible =
        !contributePlacementIsActive &&
        !markerDetailsModeIsActive &&
        !placeDetailsModeIsActive &&
        !directionsFormIsActive &&
        !routeComparisonIsActive;
    const resolvedMapSearchOverlayIsVisible =
        mapSearchOverlayIsVisible &&
        !contributePlacementIsActive &&
        !markerDetailsModeIsActive &&
        !placeDetailsModeIsActive &&
        !routeComparisonIsActive;
    const viewportRefit = useRef(null);
    viewportRefit.current = () =>
        refitDuoMapViewport({
            duoDevice: duoDevice || (Platform.isPad && windowWidth >= 768),
            isDrivingMode,
            selectedPlace: searchController.selectedPlaceDetails,
            selectedMarker,
            routeBounds: routeComparisonIsActive
                ? (getDirectionsRouteOptionsBounds(directionsRoute) ??
                  getDirectionsRouteBounds(directionsRoute))
                : null,
            cameraPadding: directionsRouteCameraPadding,
            locationController,
        });
    const handleMapViewportLayout = useCallback(() => {
        requestAnimationFrame(() => viewportRefit.current?.());
    }, []);
    const freeDriveSearchOverlayIsVisible =
        freeDriveIsActive && resolvedMapSearchOverlayIsVisible;

    const handleDrivingMapViewPress = useCallback(() => {
        const nextMode = getNextDrivingMapViewMode(drivingMapViewMode);

        setDrivingMapViewMode(nextMode);

        if (nextMode !== DRIVING_MAP_VIEW_ROUTE_OVERVIEW) {
            locationController.followLocationMode.recenter();
        }
    }, [drivingMapViewMode, locationController.followLocationMode]);
    const handleDrivingRecenterPress = useCallback(() => {
        if (drivingMapViewMode === DRIVING_MAP_VIEW_ROUTE_OVERVIEW) {
            setDrivingMapViewMode(DRIVING_MAP_VIEW_PERSPECTIVE);
        }

        return locationController.handleDrivingRecenterPress();
    }, [drivingMapViewMode, locationController.handleDrivingRecenterPress]);

    useEffect(() => {
        if (isDrivingMode && selectedDirectionsRouteOption) {
            return;
        }

        fittedDrivingRouteOverviewKeyRef.current = '';
        setDrivingMapViewMode((currentMode) =>
            currentMode === DRIVING_MAP_VIEW_PERSPECTIVE
                ? currentMode
                : DRIVING_MAP_VIEW_PERSPECTIVE,
        );
    }, [isDrivingMode, selectedDirectionsRouteOption]);

    useEffect(() => {
        if (
            drivingMapViewMode !== DRIVING_MAP_VIEW_ROUTE_OVERVIEW ||
            !isDrivingMode ||
            !selectedDirectionsRouteOption ||
            !locationController.isMapReady ||
            !Array.isArray(drivingRouteOverviewBounds?.sw) ||
            !Array.isArray(drivingRouteOverviewBounds?.ne)
        ) {
            if (drivingMapViewMode !== DRIVING_MAP_VIEW_ROUTE_OVERVIEW) {
                fittedDrivingRouteOverviewKeyRef.current = '';
            }

            return undefined;
        }

        const overviewKey = [
            drivingRouteOverviewBounds.sw.join(','),
            drivingRouteOverviewBounds.ne.join(','),
            drivingRouteOverviewPadding.join(','),
            windowHeight,
            windowWidth,
        ].join('|');

        if (fittedDrivingRouteOverviewKeyRef.current === overviewKey) {
            return undefined;
        }

        let requestIsCurrent = true;

        void locationController
            .fitDrivingCameraToBounds(drivingRouteOverviewBounds, {
                padding: drivingRouteOverviewPadding,
                shouldApply: () => requestIsCurrent,
            })
            .then((wasFitted) => {
                if (requestIsCurrent && wasFitted) {
                    fittedDrivingRouteOverviewKeyRef.current = overviewKey;
                }
            });

        return () => {
            requestIsCurrent = false;
        };
    }, [
        drivingMapViewMode,
        drivingRouteOverviewBounds,
        drivingRouteOverviewPadding,
        isDrivingMode,
        locationController.fitDrivingCameraToBounds,
        locationController.isMapReady,
        selectedDirectionsRouteOption,
        windowHeight,
        windowWidth,
    ]);

    useEffect(() => {
        if (!freeDriveIsActive || !searchController.searchPageIsVisible) {
            return;
        }

        logMapDrivingStopped({ route: null });
        setDrivingModeIsActive(false);
    }, [
        freeDriveIsActive,
        searchController.searchPageIsVisible,
        setDrivingModeIsActive,
    ]);

    useEffect(() => {
        if (surveillanceMarkersVisible || !selectedMarker) {
            return;
        }

        markerDetailsSheetRef.current?.dismiss();
        setSelectedMarker(null);
    }, [
        markerDetailsSheetRef,
        selectedMarker,
        setSelectedMarker,
        surveillanceMarkersVisible,
    ]);
    useEffect(() => {
        if (!routeComparisonIsActive) {
            fittedDirectionsRouteChoicesKeyRef.current = '';
            return;
        }

        if (!locationController.isMapReady) {
            return;
        }

        const bounds =
            getDirectionsRouteOptionsBounds(directionsRoute) ??
            directionsRoute?.bounds ??
            getDirectionsRouteBounds(directionsRoute);

        fittedDirectionsRouteChoicesKeyRef.current = fitRouteComparisonCamera({
            bounds,
            cameraPadding: directionsRouteCameraPadding,
            fitCameraToBounds: locationController.fitCameraToBounds,
            previousFitKey: fittedDirectionsRouteChoicesKeyRef.current,
        });
    }, [
        directionsRoute,
        directionsRouteCameraPadding,
        locationController.fitCameraToBounds,
        locationController.isMapReady,
        routeComparisonIsActive,
    ]);
    useEffect(() => {
        if (!contributePlacementIsActive) {
            return undefined;
        }

        navigation.setOptions({ swipeEnabled: false });

        return () => {
            navigation.setOptions({ swipeEnabled: true });
        };
    }, [contributePlacementIsActive, navigation]);
    const displayedMapStyleURL = getDisplayedMapStyleURL({
        contributionMapStyleURL: MAPBOX_STANDARD_SATELLITE_STYLE_URL,
        contributePlacementIsActive,
        mapStyleURL,
    });
    const handleMarkerDetailsClosePress = useCallback(() => {
        markerDetailsSheetRef.current?.dismiss();
        setSelectedMarker(null);
    }, [markerDetailsSheetRef, setSelectedMarker]);
    useDrivingModeLifecycle({
        directionsRoute,
        isDrivingMode,
        lockOnLocationUpdateAnimationDurationRef,
        pendingDirectionsRequest,
        screenIsFocused,
        searchController,
    });
    const presentation = useMapPresentation({
        hasActiveDirectionsRoute: Boolean(selectedDirectionsRouteOption),
        isDrivingMode,
        locationTrackingMode: locationController.locationTrackingMode,
        mapLightPreset,
        mapStyleURL: displayedMapStyleURL,
        searchSource,
        voiceSearchIsListening: searchController.voiceSearchIsListening,
    });
    const {
        dismissMapLayerSheet,
        handleMapLayerPress,
        handleMapLayerSelect,
        handleMapLayerSheetAnimate,
        handleMapLayerSheetChange,
        handleMapLayerSheetDismiss,
        handleMapLightPresetPreferenceChange,
        handleMapTrafficEnabledChange,
        handlePoliceAlertsVisibleChange,
        layerSheetRef,
        layerSheetResetCount,
    } = useMapLayerSheetActions({
        setMapLightPresetPreference,
        setMapStyleURL,
        setMapTrafficEnabled,
        setPoliceAlertsVisible,
    });
    const markerFeatureCollection = useMemo(
        () => makeMarkerFeatureCollection(markerPoints),
        [markerPoints],
    );
    const policeAlertFeatureCollection = useMemo(
        () => makeWazePoliceAlertFeatureCollection(policeAlerts),
        [policeAlerts],
    );
    const directionsRouteFeatureCollection = useMemo(
        () =>
            makeDirectionsRouteFeatureCollection(directionsRoute, {
                isNavigating: isDrivingMode,
            }),
        [directionsRoute, isDrivingMode],
    );
    const directionsDebugFeatureCollection = useMemo(
        () =>
            makeDirectionsDebugFeatureCollection(
                directionsRoute,
                debugOverlayVisibility?.[DEBUG_OVERLAY_DIRECTIONS_GEOMETRY] ===
                    true,
            ),
        [debugOverlayVisibility, directionsRoute],
    );
    const electronicHorizonDebugFeatureCollection = useMemo(
        () =>
            makeElectronicHorizonDebugFeatureCollection(
                electronicHorizon,
                debugOverlayVisibility?.[DEBUG_OVERLAY_ELECTRONIC_HORIZON] ===
                    true,
            ),
        [debugOverlayVisibility, electronicHorizon],
    );
    const renderBackdrop = useCallback(
        (props) => (
            <BottomSheetBackdrop
                {...props}
                appearsOnIndex={0}
                disappearsOnIndex={-1}
                opacity={0.45}
            />
        ),
        [],
    );
    const handleStartDriving = useStartDrivingAction({
        directionsRoute,
        dismissMapLayerSheet,
        searchController,
        selectedDirectionsRouteOption,
        setDrivingModeIsActive,
    });
    const handleStartFreeDrive = useCallback(() => {
        dismissMapLayerSheet();
        logMapDrivingStarted({ route: null });
        setDrivingModeIsActive(true);
    }, [dismissMapLayerSheet, setDrivingModeIsActive]);
    const handleRouteExportPress = useCallback(() => {
        if (!routeExportIsAvailable) {
            return;
        }

        setRouteExportIsVisible(true);
    }, [routeExportIsAvailable]);
    const handleStopFreeDrive = useCallback(() => {
        logMapDrivingStopped({ route: null });
        setDrivingModeIsActive(false);
    }, [setDrivingModeIsActive]);
    const canvasValue = useMapCanvasContextValue({
        contributePins,
        contributePlacementIsActive,
        directionsDebugFeatureCollection,
        directionsRouteFeatureCollection,
        electronicHorizonDebugFeatureCollection,
        handleMapPress: contributePlacementIsActive
            ? noopMapInteractionHandler
            : handleMapPress,
        handleMarkerSourcePress,
        initialCameraSettings: locationController.remountCameraSettings,
        isDrivingMode,
        navigationViewMode: drivingMapViewMode,
        navigationSurface: 'phone',
        locationController,
        mapLightPreset,
        mapPreferencesAreLoaded,
        mapStyleURL: displayedMapStyleURL,
        mapTrafficEnabled,
        surveillanceMarkersVisible,
        markerClustersEnabled,
        cameraConesVisible,
        localityBoundary,
        markerFeatureCollection,
        navigationPuckSize,
        policeAlertFeatureCollection,
        policeAlertsVisible,
        presentation,
        searchController,
    });
    const locationValue = useMapLocationContextValue(userLocation);
    const controlsValue = useMapControlsContextValue({
        drivingMapViewControlIsVisible: Boolean(
            isDrivingMode && selectedDirectionsRouteOption,
        ),
        drivingMapViewMode,
        freeDriveIsActive,
        handleDrivingRecenterPress,
        handleDrivingMapViewPress,
        handleStartFreeDrive,
        handleStopFreeDrive,
        handleMarkerLoadingIndicatorHidden,
        locationController,
        mapPreferencesAreLoaded,
        markerLoadError,
        markerLoadingIndicatorIsVisible,
        presentation,
        renderMarkerLoadingIndicator,
    });
    const debugControlsValue = useMapDebugControlsContextValue({
        cameraFocusPadding,
        debugOverlayVisibility,
        directionsRoute,
        directionsRouteCameraPadding,
        isDrivingMode,
        locationController,
        mapPreferencesAreLoaded,
        presentation,
        searchController,
        searchResultsCameraPadding,
        setDebugOverlayVisibility,
        sideSheetLayoutIsActive,
    });
    const directionsRouteValue = useDirectionsRouteContextValue({
        bottomSheetAnimatedPosition,
        directionsRoute,
        directionsRouteSheetSnapPoints: DIRECTIONS_ROUTE_SHEET_SNAP_POINTS,
        directionsRouteSheetTrackingHandlers,
        routeExportIsAvailable,
        handleRouteExportPress,
        handleStartDriving,
        mapPreferencesAreLoaded,
        presentation,
        searchController,
    });
    const layerValue = useMapLayerContextValue({
        handleMapLayerPress,
        handleMapLayerSelect,
        handleMapLayerSheetAnimate,
        handleMapLayerSheetChange,
        handleMapLayerSheetDismiss,
        handleMapLightPresetPreferenceChange,
        handleMapTrafficEnabledChange,
        handlePoliceAlertsVisibleChange,
        layerSheetRef,
        layerSheetResetCount,
        locationController,
        mapLightPresetPreference,
        mapPreferencesAreLoaded,
        mapStyleURL,
        mapTrafficEnabled,
        surveillanceMarkersVisible,
        markerClustersEnabled,
        cameraConesVisible,
        preferPrivateRoutes,
        policeAlertsVisible,
        presentation,
        renderBackdrop,
        setSurveillanceMarkersVisible,
        setMarkerClustersEnabled,
        setCameraConesVisible,
        setPreferPrivateRoutes,
    });
    const searchValue = useMapSearchContextValue({
        mapPreferencesAreLoaded,
        presentation,
        searchController,
    });
    const searchResultsValue = useSearchResultsContextValue({
        bottomSheetAnimatedPosition,
        mapPreferencesAreLoaded,
        presentation,
        searchController,
        submittedSearchResultsSheetSnapPoints: SEARCH_RESULTS_SHEET_SNAP_POINTS,
        submittedSearchResultsSheetTrackingHandlers,
    });
    const placeSheetValue = usePlaceSheetContextValue({
        bottomSheetAnimatedPosition,
        mapPreferencesAreLoaded,
        placeSheetTrackingHandlers,
        presentation,
        searchController,
    });
    const markerDetailsValue = useMarkerDetailsContextValue({
        bottomSheetAnimatedPosition,
        handleMarkerDetailsClosePress,
        handleMarkerDetailsRecenterPress,
        locationController,
        mapPreferencesAreLoaded,
        markerDetailsSheetRef,
        markerDetailsSheetTrackingHandlers,
        presentation,
        selectedMarker,
    });
    const permissionSheetValue = usePermissionSheetContextValue({
        bottomSheetAnimatedPosition,
        locationController,
        mapPreferencesAreLoaded,
        permissionSheetTrackingHandlers,
        presentation,
        renderBackdrop,
        searchController,
        userLocation,
    });

    return (
        <MapScreenProviders
            canvasValue={canvasValue}
            controlsValue={controlsValue}
            debugControlsValue={debugControlsValue}
            directionsRouteValue={directionsRouteValue}
            layerValue={layerValue}
            locationValue={locationValue}
            markerDetailsValue={markerDetailsValue}
            permissionSheetValue={permissionSheetValue}
            placeSheetValue={placeSheetValue}
            searchResultsValue={searchResultsValue}
            searchValue={searchValue}
        >
            <View
                pointerEvents={persistentMap ? 'box-none' : 'auto'}
                className={
                    persistentMap
                        ? 'flex-1'
                        : 'flex-1 bg-white dark:bg-neutral-950'
                }
            >
                <MapCanvas
                    onLayout={handleMapViewportLayout}
                    onRouteSelect={
                        product.slug === 'navigator' &&
                        screenIsFocused &&
                        routeComparisonIsActive &&
                        directionsRoute.routeOptions?.length > 1 &&
                        !searchController.directionsRouteIsLoading
                            ? searchController.handleDirectionsRouteSelect
                            : undefined
                    }
                />
                {screenIsFocused ? (
                    <>
                        {isDrivingMode ? <DrivingKeepAwake /> : null}
                        {surveillanceMarkersVisible &&
                        !contributePlacementIsActive &&
                        markerLoadError ? (
                            <MarkerNotice message={markerLoadError} />
                        ) : null}
                        {SHOW_MAP_DEBUG_CONTROLS &&
                        process.env.EXPO_PUBLIC_E2E_CORRIDOR_PROBE === '1' ? (
                            <RoadCorridorE2EProbe
                                location={userLocation}
                                roadLookAhead={electronicHorizon}
                            />
                        ) : null}
                        {e2eMapApiMocksAreRequested ? (
                            <RoadMatchingE2EProbe
                                mapViewRef={locationController.mapViewRef}
                                roadLookAhead={electronicHorizon}
                                userLocation={userLocation}
                            />
                        ) : null}
                        {contributePlacementIsActive ? (
                            <ContributeCrosshair
                                tourTargets={contributeTourTargets}
                            />
                        ) : null}
                        {isDrivingMode ? (
                            <DrivingGuidanceOverlay
                                currentRoadPillIsDarkMode={
                                    presentation.isDarkMapLayer ||
                                    presentation.isSystemDarkMode
                                }
                                debugRoadPillOutlineIsVisible={
                                    cameraFocusDebugOverlayIsVisible
                                }
                                cameraIsFollowingUser={
                                    locationController.nativeCameraFollowProps
                                        .enabled
                                }
                                drivingStatusIsVisible={shouldShowDrivingMapStatus(
                                    drivingMapViewMode,
                                )}
                                onLocationAnchorLayout={
                                    setDrivingLocationAnchorY
                                }
                                onRouteExport={handleRouteExportPress}
                                onResumeGuidance={handleDrivingRecenterPress}
                                onStepFocus={
                                    locationController.moveCameraToCoordinate
                                }
                                routeExportIsAvailable={routeExportIsAvailable}
                                topOverlay={
                                    freeDriveSearchOverlayIsVisible ? (
                                        <MapSearchOverlay
                                            showDestinationCategories={false}
                                        />
                                    ) : null
                                }
                            >
                                <MapControlsOverlay
                                    showFreeDriveButton={freeDriveIsActive}
                                    onDrawerPress={
                                        searchController.handleDrawerPress
                                    }
                                    showDrawerButton={Boolean(
                                        selectedDirectionsRouteOption,
                                    )}
                                />
                            </DrivingGuidanceOverlay>
                        ) : (
                            <View
                                className="absolute inset-0 z-40"
                                pointerEvents="box-none"
                                style={{
                                    paddingLeft: safeAreaInsets.left + 12,
                                    paddingRight: safeAreaInsets.right + 12,
                                    paddingTop:
                                        safeAreaInsets.top +
                                        (Platform.isPad ? 36 : 12),
                                }}
                            >
                                {contributePlacementIsActive ? (
                                    <ContributePlacementOverlay
                                        tourTargets={contributeTourTargets}
                                        locationController={locationController}
                                        screenIsFocused={screenIsFocused}
                                    />
                                ) : null}
                                {resolvedMapSearchOverlayIsVisible ? (
                                    <MapSearchOverlay
                                        mapControls={
                                            mapChromeIsVisible ? (
                                                <MapControlsOverlay />
                                            ) : null
                                        }
                                    />
                                ) : null}
                                {routeComparisonIsActive &&
                                !paneHeaderControls ? (
                                    <NativeNavigationAction
                                        railOnly
                                        kind="back"
                                        priority={10}
                                    >
                                        <Pressable
                                            accessibilityLabel="Back from route choices"
                                            accessibilityRole="button"
                                            className="dark:border-daf-border-glass-dark dark:bg-daf-surface-dark/90 h-[55px] w-[55px] items-center justify-center rounded-dafPill border border-daf-border-glass bg-white/90 shadow-[0px_4px_18px_rgba(11,14,18,0.16)] active:opacity-[0.82]"
                                            onPress={
                                                searchController.handleDirectionsModeDismiss
                                            }
                                            testID="directions-route-back-button"
                                        >
                                            <MapControlIcon
                                                color={
                                                    presentation.searchPrimaryIconColor
                                                }
                                                name="chevron-left"
                                            />
                                        </Pressable>
                                    </NativeNavigationAction>
                                ) : null}
                                {markerDetailsModeIsActive &&
                                !paneHeaderControls &&
                                (!contributePlacementIsActive || duoDevice) ? (
                                    <View className="items-end">
                                        <NativeNavigationAction
                                            railOnly
                                            kind="close"
                                            priority={
                                                contributePlacementIsActive
                                                    ? 200
                                                    : 10
                                            }
                                        >
                                            <Pressable
                                                accessibilityLabel="Close marker details"
                                                accessibilityRole="button"
                                                className="dark:border-daf-border-glass-dark dark:bg-daf-surface-dark/90 h-[55px] w-[55px] items-center justify-center rounded-dafPill border border-daf-border-glass bg-white/90 shadow-[0px_4px_18px_rgba(11,14,18,0.16)] active:opacity-[0.82]"
                                                onPress={
                                                    handleMarkerDetailsClosePress
                                                }
                                                testID="marker-details-close-button"
                                            >
                                                <MapControlIcon
                                                    color={
                                                        presentation.searchPrimaryIconColor
                                                    }
                                                    name="x"
                                                />
                                            </Pressable>
                                        </NativeNavigationAction>
                                    </View>
                                ) : null}
                                {placeDetailsModeIsActive &&
                                !paneHeaderControls ? (
                                    <View className="items-end">
                                        <NativeNavigationAction
                                            railOnly
                                            kind="close"
                                            priority={10}
                                        >
                                            <Pressable
                                                accessibilityLabel="Close place details"
                                                accessibilityRole="button"
                                                className="dark:border-daf-border-glass-dark dark:bg-daf-surface-dark/90 h-[55px] w-[55px] items-center justify-center rounded-dafPill border border-daf-border-glass bg-white/90 shadow-[0px_4px_18px_rgba(11,14,18,0.16)] active:opacity-[0.82]"
                                                onPress={
                                                    searchController.handleClearSelectedSearchResult
                                                }
                                                testID="place-details-close-button"
                                            >
                                                <MapControlIcon
                                                    color={
                                                        presentation.searchPrimaryIconColor
                                                    }
                                                    name="x"
                                                />
                                            </Pressable>
                                        </NativeNavigationAction>
                                    </View>
                                ) : null}
                                {e2eMarkerTapTargets.map((marker, index) => (
                                    <E2EMarkerTapOverlay
                                        contributePlacementIsActive={
                                            contributePlacementIsActive
                                        }
                                        key={`e2e-marker-${marker?.id ?? index}`}
                                        index={index}
                                        marker={marker}
                                        onPress={handleMarkerSourcePress}
                                    />
                                ))}
                            </View>
                        )}
                        <MapFullScreenSearch />
                        <MapDebugControls
                            mapChromeIsVisible={mapChromeIsVisible}
                        />
                    </>
                ) : null}
                <SearchResultsSheet />
                {product.slug !== 'navigator' ? <MarkerDetailsSheet /> : null}
                <SelectedPlaceSheet />
                {!isDrivingMode ? <DirectionsRouteSheet /> : null}
                <MapLayerSheet />
                <LocationPermissionSheet />
                <RouteExportModal
                    onDismiss={() => setRouteExportIsVisible(false)}
                    route={directionsRoute}
                    visible={routeExportIsAvailable && routeExportIsVisible}
                />
                {product.slug !== 'navigator' ? (
                    <>
                        <ContributeStartSheet
                            bottomSheetBackgroundStyle={
                                presentation.bottomSheetBackgroundStyle
                            }
                            bottomSheetHandleIndicatorStyle={
                                presentation.bottomSheetHandleIndicatorStyle
                            }
                            insets={safeAreaInsets}
                            mapPreferencesAreLoaded={mapPreferencesAreLoaded}
                            renderBackdrop={renderBackdrop}
                        />
                        <ContributePlacementSheet
                            tourTargets={contributeTourTargets}
                            bottomSheetBackgroundStyle={
                                presentation.bottomSheetBackgroundStyle
                            }
                            bottomSheetHandleIndicatorStyle={
                                presentation.bottomSheetHandleIndicatorStyle
                            }
                            insets={safeAreaInsets}
                            locationController={locationController}
                            mapPreferencesAreLoaded={mapPreferencesAreLoaded}
                            screenIsFocused={screenIsFocused}
                        />
                    </>
                ) : null}
            </View>
        </MapScreenProviders>
    );
}
