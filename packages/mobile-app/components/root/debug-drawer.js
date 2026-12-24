import product from '@shared/mobile-app/product';
import { useRouter } from 'expo-router';
import {
    faCamera,
    faChevronDown,
    faChevronRight,
    faCodeBranch,
    faCrosshairs,
    faLocationDot,
    faMobileScreen,
    faNetworkWired,
    faRoute,
    faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import {
    Fragment,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Animated,
    Easing,
    KeyboardAvoidingView,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    useColorScheme,
    useWindowDimensions,
    View,
} from 'react-native';
import { useSafeAreaInsets } from '../../lib/safe-area-insets';
import {
    formatAndroidAutoPerformanceTrace,
    getAndroidAutoPerformanceTraceAsync,
} from '../android-auto-performance-trace';
import { useContribute } from '../contribute/contribute-state';
import { AlprPresenceDebugPane } from '../map/alpr-presence-debug-pane';
import { SHOW_MAP_DEBUG_CONTROLS } from '../map/config';
import { MAX_ZOOM_LEVEL, MIN_ZOOM_LEVEL } from '../map/constants';
import { setDebugCameraZoomLevel } from '../map/debug-camera-zoom';
import {
    DEBUG_OVERLAY_ALPR_PRESENCE,
    DEBUG_OVERLAY_ANDROID_AUTO_LOCATION,
    DEBUG_OVERLAY_CAMERA,
    DEBUG_OVERLAY_CAMERA_FOCUS,
    DEBUG_OVERLAY_DIRECTIONS_GEOMETRY,
    DEBUG_OVERLAY_ELECTRONIC_HORIZON,
    DEBUG_OVERLAY_NETWORK,
    DEBUG_OVERLAY_SAFE_AREA,
    DEBUG_OVERLAY_UPCOMING_ALERTS,
    DEBUG_OVERLAY_WAZE,
} from '../map/debug-overlays';
import { useSharedMapState } from '../map/shared-map-state';
import { UpcomingAlertDebugPane } from '../map/upcoming-alert-debug-pane';
import { RoadCorridorStatus } from '../map/road-corridor-status';
import { WeatherDebugPane } from '../map/weather-debug-pane';
import { useUserTour } from '../user-tours';
import { DebugDrawerToggleRow } from './debug-drawer-toggle-row';

const DEBUG_DRAWER_ANIMATION_MS = 180;
const DEBUG_DRAWER_MAX_WIDTH = 420;
const DEBUG_DRAWER_MIN_WIDTH = 300;

const DEBUG_DRAWER_ITEMS = [
    {
        icon: faCamera,
        key: DEBUG_OVERLAY_UPCOMING_ALERTS,
        label: 'Upcoming Alerts',
        testID: 'debug-drawer-upcoming-alerts-toggle',
    },
    {
        icon: faCamera,
        key: DEBUG_OVERLAY_ALPR_PRESENCE,
        label: 'ALPR Confirmation',
        testID: 'debug-drawer-alpr-presence-toggle',
    },
    {
        icon: faMobileScreen,
        key: DEBUG_OVERLAY_SAFE_AREA,
        label: 'Safe Area',
        testID: 'debug-drawer-safe-area-toggle',
    },
    {
        icon: faCrosshairs,
        key: DEBUG_OVERLAY_CAMERA_FOCUS,
        label: 'Camera Focus',
        testID: 'debug-drawer-camera-focus-toggle',
    },
    {
        icon: faCamera,
        key: DEBUG_OVERLAY_CAMERA,
        label: 'Camera Values',
        testID: 'debug-drawer-camera-toggle',
    },
    {
        icon: faNetworkWired,
        key: DEBUG_OVERLAY_NETWORK,
        label: 'Network Requests',
        testID: 'debug-drawer-network-toggle',
    },
    {
        icon: faRoute,
        key: DEBUG_OVERLAY_DIRECTIONS_GEOMETRY,
        label: 'Directions Geometry',
        testID: 'debug-drawer-directions-geometry-toggle',
    },
    {
        icon: faCodeBranch,
        key: DEBUG_OVERLAY_ELECTRONIC_HORIZON,
        label: 'Electronic Horizon',
        testID: 'debug-drawer-electronic-horizon-toggle',
    },
    {
        icon: faLocationDot,
        key: DEBUG_OVERLAY_ANDROID_AUTO_LOCATION,
        label: 'Android Auto Location',
        testID: 'debug-drawer-android-auto-location-toggle',
    },
    {
        icon: faLocationDot,
        key: DEBUG_OVERLAY_WAZE,
        label: 'Waze',
        testID: 'debug-drawer-waze-toggle',
    },
];

export function DebugDrawer({ onClose, visible }) {
    const router = useRouter();
    const { tour } = useContribute();
    const mapOptionsTour = useUserTour('map-options');
    const scorecardTour = useUserTour('scorecard');
    const tourResets = [
        {
            id: 'contribution',
            tour,
            label: 'Reset contribution tour',
            destination: 'Contribute',
        },
        {
            id: 'map-options',
            tour: mapOptionsTour,
            label: 'Reset map options tour',
            destination: 'Map settings',
        },
        {
            id: 'scorecard',
            tour: scorecardTour,
            label: 'Reset Scorecard tour',
            destination: 'Scorecard',
        },
    ].filter(
        (item) => product.slug !== 'navigator' || item.id === 'map-options',
    );
    const {
        debugOverlayVisibility,
        mapPreferencesAreLoaded,
        setDebugOverlayVisibility,
    } = useSharedMapState();
    const colorScheme = useColorScheme();
    const insets = useSafeAreaInsets();
    const { width: windowWidth } = useWindowDimensions();
    const isDarkMode = colorScheme === 'dark';
    const [shouldRender, setShouldRender] = useState(visible);
    const [androidAutoTraceText, setAndroidAutoTraceText] = useState('');
    const [androidAutoTraceStatus, setAndroidAutoTraceStatus] = useState('');
    const [cameraZoomInput, setCameraZoomInput] = useState('');
    const [cameraZoomError, setCameraZoomError] = useState('');
    const [tourResetStatus, setTourResetStatus] = useState({});
    const [expandedSections, setExpandedSections] = useState({});
    const tourResetIsInProgress =
        Object.values(tourResetStatus).includes('resetting');
    const animationProgressRef = useRef(new Animated.Value(visible ? 1 : 0));
    const drawerWidth = useMemo(
        () =>
            Math.min(
                windowWidth,
                Math.max(
                    DEBUG_DRAWER_MIN_WIDTH,
                    Math.min(DEBUG_DRAWER_MAX_WIDTH, windowWidth * 0.86),
                ),
            ),
        [windowWidth],
    );
    const iconColor = isDarkMode ? '#d4d4d4' : '#525252';
    const panelTranslateX = animationProgressRef.current.interpolate({
        inputRange: [0, 1],
        outputRange: [drawerWidth, 0],
    });
    const scrimOpacity = animationProgressRef.current.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 0.36],
    });
    const handleLoadAndroidAutoTrace = useCallback(async () => {
        setAndroidAutoTraceStatus('Loading trace…');

        const trace = await getAndroidAutoPerformanceTraceAsync();

        setAndroidAutoTraceText(formatAndroidAutoPerformanceTrace(trace));
        setAndroidAutoTraceStatus(
            trace
                ? 'Long-press the trace below, copy it, then paste it into this chat.'
                : 'Connect Android Auto and drive before retrieving a trace.',
        );
    }, []);
    const handleSetCameraZoom = useCallback(() => {
        const trimmedZoom = cameraZoomInput.trim();
        const zoomLevel = Number(trimmedZoom);

        if (
            !trimmedZoom ||
            !Number.isFinite(zoomLevel) ||
            zoomLevel < MIN_ZOOM_LEVEL ||
            zoomLevel > MAX_ZOOM_LEVEL
        ) {
            setCameraZoomError(
                `Enter a zoom level from ${MIN_ZOOM_LEVEL} to ${MAX_ZOOM_LEVEL}.`,
            );
            return;
        }

        setCameraZoomError('');
        setDebugCameraZoomLevel(zoomLevel);
    }, [cameraZoomInput]);

    const handleResetTour = useCallback(
        async (id, controller) => {
            setTourResetStatus((current) => ({
                ...current,
                [id]: 'resetting',
            }));
            try {
                await controller.reset();
                setTourResetStatus((current) => ({
                    ...current,
                    [id]: 'success',
                }));
                onClose();
            } catch {
                setTourResetStatus((current) => ({
                    ...current,
                    [id]: 'error',
                }));
            }
        },
        [onClose],
    );

    useEffect(() => {
        if (visible) {
            setShouldRender(true);
        }

        Animated.timing(animationProgressRef.current, {
            duration: DEBUG_DRAWER_ANIMATION_MS,
            easing: Easing.out(Easing.cubic),
            toValue: visible ? 1 : 0,
            useNativeDriver: true,
        }).start(({ finished }) => {
            if (finished && !visible) {
                setShouldRender(false);
            }
        });
    }, [visible]);

    function renderSection(id, title, keys, children = null) {
        const expanded = expandedSections[id] === true;
        const enabledCount = keys.filter(
            (key) => debugOverlayVisibility?.[key] === true,
        ).length;
        return (
            <View key={id} className="gap-2">
                <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    accessibilityLabel={`${title}${enabledCount ? `, ${enabledCount} overlays on` : ''}`}
                    className="min-h-hitComfy flex-row items-center gap-3 rounded-md border border-neutral-200 bg-white px-3 py-3 dark:border-neutral-800 dark:bg-neutral-900"
                    onPress={() =>
                        setExpandedSections((current) => ({
                            ...current,
                            [id]: !current[id],
                        }))
                    }
                    testID={`debug-drawer-section-${id}`}
                >
                    <Text className="min-w-0 flex-1 text-sm font-semibold text-neutral-950 dark:text-white">
                        {title}
                    </Text>
                    {enabledCount > 0 ? (
                        <Text className="text-xs text-blue-600 dark:text-blue-400">
                            {enabledCount} on
                        </Text>
                    ) : null}
                    <FontAwesomeIcon
                        icon={expanded ? faChevronDown : faChevronRight}
                        color={iconColor}
                        size={12}
                    />
                </Pressable>
                {expanded ? (
                    <View
                        className="gap-2"
                        testID={`debug-drawer-section-${id}-content`}
                    >
                        {DEBUG_DRAWER_ITEMS.filter((item) =>
                            keys.includes(item.key),
                        ).map((item) => (
                            <Fragment key={item.key}>
                                <DebugDrawerToggleRow
                                    iconColor={iconColor}
                                    isDarkMode={isDarkMode}
                                    isEnabled={
                                        debugOverlayVisibility?.[item.key] ===
                                        true
                                    }
                                    item={item}
                                    onValueChange={(isEnabled) => {
                                        if (mapPreferencesAreLoaded) {
                                            setDebugOverlayVisibility(
                                                item.key,
                                                isEnabled,
                                            );
                                        }
                                    }}
                                />
                                {item.key === DEBUG_OVERLAY_CAMERA ? (
                                    <View className="gap-2 rounded-md border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900">
                                        <Text className="text-sm font-semibold text-neutral-950 dark:text-white">
                                            Set camera zoom
                                        </Text>
                                        <View className="flex-row items-center gap-2">
                                            <TextInput
                                                accessibilityLabel="Camera zoom level"
                                                className="min-w-0 flex-1 rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                                                keyboardType="decimal-pad"
                                                onChangeText={(value) => {
                                                    setCameraZoomInput(value);
                                                    setCameraZoomError('');
                                                }}
                                                onSubmitEditing={
                                                    handleSetCameraZoom
                                                }
                                                placeholder={`${MIN_ZOOM_LEVEL}–${MAX_ZOOM_LEVEL}`}
                                                placeholderTextColor={
                                                    isDarkMode
                                                        ? '#a3a3a3'
                                                        : '#737373'
                                                }
                                                returnKeyType="done"
                                                testID="debug-drawer-camera-zoom-input"
                                                value={cameraZoomInput}
                                            />
                                            <Pressable
                                                accessibilityLabel="Set camera zoom"
                                                accessibilityRole="button"
                                                className="rounded-md bg-blue-600 px-4 py-2"
                                                onPress={handleSetCameraZoom}
                                                testID="debug-drawer-set-camera-zoom"
                                            >
                                                <Text className="text-sm font-semibold text-white">
                                                    Set Zoom
                                                </Text>
                                            </Pressable>
                                        </View>
                                        {cameraZoomError ? (
                                            <Text
                                                className="text-xs text-red-600 dark:text-red-400"
                                                testID="debug-drawer-camera-zoom-error"
                                            >
                                                {cameraZoomError}
                                            </Text>
                                        ) : null}
                                    </View>
                                ) : null}
                            </Fragment>
                        ))}
                        {children}
                    </View>
                ) : null}
            </View>
        );
    }

    if (!shouldRender || !SHOW_MAP_DEBUG_CONTROLS) {
        return null;
    }

    return (
        <KeyboardAvoidingView
            behavior="padding"
            className="absolute inset-0 z-[100]"
            pointerEvents={visible ? 'auto' : 'none'}
            testID="debug-drawer"
        >
            <Pressable
                accessibilityLabel="Close debug drawer"
                accessibilityRole="button"
                className="absolute inset-0"
                onPress={onClose}
            >
                <Animated.View
                    className="flex-1 bg-black"
                    style={{ opacity: scrimOpacity }}
                />
            </Pressable>
            <Animated.View
                className="flex-1 self-end border-l border-neutral-200 bg-neutral-50 shadow-[0px_0px_24px_rgba(0,0,0,0.24)] dark:border-neutral-800 dark:bg-neutral-950"
                style={{
                    paddingBottom: Math.max(insets.bottom, 16),
                    paddingTop: Math.max(insets.top, 16),
                    transform: [{ translateX: panelTranslateX }],
                    width: drawerWidth,
                }}
            >
                <View className="flex-row items-center justify-between gap-3 border-b border-neutral-200 px-4 pb-3 dark:border-neutral-800">
                    <Text className="text-lg font-bold text-neutral-950 dark:text-white">
                        Debug
                    </Text>
                    <Pressable
                        accessibilityLabel="Close debug drawer"
                        accessibilityRole="button"
                        className="h-9 w-9 items-center justify-center rounded-md bg-neutral-100 dark:bg-neutral-900"
                        onPress={onClose}
                        testID="debug-drawer-close-button"
                    >
                        <FontAwesomeIcon
                            color={iconColor}
                            icon={faXmark}
                            size={16}
                        />
                    </Pressable>
                </View>
                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{
                        gap: 10,
                        padding: 16,
                    }}
                >
                    {renderSection(
                        'camera',
                        product.slug === 'navigator'
                            ? 'Camera'
                            : 'Camera & markers',
                        [DEBUG_OVERLAY_CAMERA_FOCUS, DEBUG_OVERLAY_CAMERA],
                        product.slug !== 'navigator' ? (
                            <>
                                <Pressable
                                    accessibilityRole="button"
                                    className="rounded-md border border-neutral-200 p-3 dark:border-neutral-800"
                                    testID="debug-camera-marker-preview"
                                    onPress={() => {
                                        onClose();
                                        router.push('/camera-marker-preview');
                                    }}
                                >
                                    <Text className="font-semibold text-neutral-950 dark:text-white">
                                        Camera marker preview
                                    </Text>
                                </Pressable>
                            </>
                        ) : null,
                    )}
                    {renderSection(
                        'navigation',
                        'Navigation & Android Auto',
                        [
                            DEBUG_OVERLAY_DIRECTIONS_GEOMETRY,
                            DEBUG_OVERLAY_ELECTRONIC_HORIZON,
                            DEBUG_OVERLAY_ANDROID_AUTO_LOCATION,
                        ],
                        <>
                            <View className="gap-2 rounded-md border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900">
                                <View className="gap-1">
                                    <Text className="text-sm font-semibold text-neutral-950 dark:text-white">
                                        Android Auto performance trace
                                    </Text>
                                    <Text className="text-xs leading-4 text-neutral-600 dark:text-neutral-400">
                                        Stores timing and state only—never
                                        coordinates or route geometry.
                                    </Text>
                                </View>
                                <Pressable
                                    accessibilityLabel="Load Android Auto performance trace"
                                    accessibilityRole="button"
                                    className="items-center rounded-md bg-blue-600 px-3 py-2"
                                    onPress={handleLoadAndroidAutoTrace}
                                    testID="debug-drawer-load-android-auto-trace"
                                >
                                    <Text className="text-sm font-semibold text-white">
                                        Load latest trace
                                    </Text>
                                </Pressable>
                                {androidAutoTraceStatus ? (
                                    <Text className="text-xs leading-4 text-neutral-600 dark:text-neutral-400">
                                        {androidAutoTraceStatus}
                                    </Text>
                                ) : null}
                                {androidAutoTraceText ? (
                                    <Text
                                        className="rounded bg-neutral-100 p-2 font-mono text-[10px] leading-4 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100"
                                        selectable
                                        testID="debug-drawer-android-auto-trace"
                                    >
                                        {androidAutoTraceText}
                                    </Text>
                                ) : null}
                            </View>
                        </>,
                    )}
                    {renderSection(
                        'alerts',
                        'Alerts & detection',
                        [
                            DEBUG_OVERLAY_UPCOMING_ALERTS,
                            ...(product.slug === 'navigator'
                                ? []
                                : [DEBUG_OVERLAY_ALPR_PRESENCE]),
                            DEBUG_OVERLAY_WAZE,
                        ],
                        <>
                            {product.slug !== 'navigator' ? (
                                <AlprPresenceDebugPane />
                            ) : null}
                            <UpcomingAlertDebugPane />
                        </>,
                    )}
                    {renderSection(
                        'road-corridors',
                        'Road corridors',
                        [],
                        <RoadCorridorStatus />,
                    )}
                    {renderSection(
                        'weather',
                        'Weather',
                        [],
                        <WeatherDebugPane />,
                    )}
                    {renderSection('app', 'App diagnostics', [
                        DEBUG_OVERLAY_SAFE_AREA,
                        DEBUG_OVERLAY_NETWORK,
                    ])}
                    {renderSection(
                        'tours',
                        'Walkthroughs',
                        [],
                        <>
                            <Text className="text-xs text-neutral-600 dark:text-neutral-400">
                                Reset a tour to replay its walkthrough.
                            </Text>
                            {tourResets.map((item) => {
                                const isResetting =
                                    tourResetStatus[item.id] === 'resetting';
                                const isDisabled =
                                    tourResetIsInProgress ||
                                    !item.tour.progress;
                                return (
                                    <View key={item.id} className="gap-2">
                                        <Pressable
                                            accessibilityLabel={item.label}
                                            accessibilityRole="button"
                                            accessibilityState={{
                                                busy: isResetting,
                                                disabled: isDisabled,
                                            }}
                                            className="min-h-hitComfy items-center justify-center rounded-md bg-blue-600 px-3 py-2 disabled:opacity-50"
                                            disabled={isDisabled}
                                            onPress={() =>
                                                handleResetTour(
                                                    item.id,
                                                    item.tour,
                                                )
                                            }
                                            testID={`debug-drawer-reset-${item.id}-tour`}
                                        >
                                            <Text className="text-sm font-semibold text-white">
                                                {isResetting
                                                    ? 'Resetting…'
                                                    : item.label}
                                            </Text>
                                        </Pressable>
                                        {tourResetStatus[item.id] ===
                                        'success' ? (
                                            <Text
                                                accessibilityLiveRegion="polite"
                                                className="text-xs leading-4 text-neutral-600 dark:text-neutral-400"
                                                testID={`debug-drawer-${item.id}-tour-reset-success`}
                                            >
                                                Tour reset. Open{' '}
                                                {item.destination} to replay it.
                                            </Text>
                                        ) : tourResetStatus[item.id] ===
                                          'error' ? (
                                            <Text
                                                accessibilityLiveRegion="polite"
                                                className="text-xs leading-4 text-red-600 dark:text-red-400"
                                                testID={`debug-drawer-${item.id}-tour-reset-error`}
                                            >
                                                Could not reset the tour. Please
                                                try again.
                                            </Text>
                                        ) : null}
                                    </View>
                                );
                            })}
                        </>,
                    )}
                </ScrollView>
            </Animated.View>
        </KeyboardAvoidingView>
    );
}
