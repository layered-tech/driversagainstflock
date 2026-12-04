import { createCarPlayVoiceSearchController } from './carplay-voice-search.js';
import { prepareCarPlaySearchMap } from './search-template-lifecycle.js';

const DASHBOARD_SHORTCUT_GLYPH_SCALE = 0.98;

function applyDashboardButtons({
    CarPlayDashboard,
    makeGlyphImage,
    onDashboardAction,
    primaryLocations,
}) {
    const buttons = [
        {
            image: makeGlyphImage('search', {
                fontScale: DASHBOARD_SHORTCUT_GLYPH_SCALE,
            }),
            launchHeadUnitScene: true,
            onPress: () => onDashboardAction('search'),
            subtitleVariants: [],
            titleVariants: ['Search'],
        },
    ];
    const primaryType = primaryLocations?.home
        ? 'home'
        : primaryLocations?.work
          ? 'work'
          : null;

    if (primaryType) {
        buttons.push({
            image: makeGlyphImage(
                primaryType === 'home' ? 'house' : 'briefcase',
                { fontScale: DASHBOARD_SHORTCUT_GLYPH_SCALE },
            ),
            launchHeadUnitScene: true,
            onPress: () => onDashboardAction(primaryType),
            subtitleVariants: [],
            titleVariants: [primaryType === 'home' ? 'Home' : 'Work'],
        });
    }

    CarPlayDashboard.setButtons(buttons);
}

export function createCarPlayPlatform({
    MapSurface,
    DashboardSurface,
    ClusterSurface,
    getVoice = (voice) => voice,
}) {
    let voiceSearchController;
    let refreshDashboardButtons;

    return {
        MapSurface,
        serializesRootTemplatePresentation: true,
        usesHostButtonColors: true,
        buttonGlyphScale: 0.6,
        buttonGlyphScales: {
            briefcase: 0.64,
            house: 0.66,
            'list-ul': 0.7,
            'location-arrow': 0.66,
            map: 0.66,
            minus: 0.83,
            plus: 0.83,
            search: 0.69,
            sliders: 0.69,
            xmark: 0.98,
        },
        prepareSearchMap(options) {
            return prepareCarPlaySearchMap(options);
        },
        createErrorTemplate({ autoPlayModule, alertMessage, searchAction }) {
            const { HybridAutoPlay, MessageTemplate } = autoPlayModule;
            const recoverSearchAction = {
                ...searchAction,
                onPress: async () => {
                    await HybridAutoPlay.popTemplate();
                    searchAction.onPress();
                },
            };

            return new MessageTemplate({
                actions: {
                    ios: [recoverSearchAction],
                },
                message: alertMessage,
            });
        },
        logAction(action, payload = {}) {
            if (typeof __DEV__ === 'undefined' || !__DEV__) {
                return;
            }

            console.log(`[CarPlay] ${action}`, payload);
        },
        presentsVoiceSearchResultsInList: true,
        opensSavedDestinationsBeforeSearch: true,
        usesHeaderExitNavigationButton: true,
        usesPanZoomControlsOnly: true,
        autoHidesNavigationHeader: true,

        updateDashboardButtons() {
            refreshDashboardButtons?.();
        },

        cancelSearchVoiceInput() {
            voiceSearchController?.cancel();
        },

        startSearchVoiceInput(callbacks) {
            return voiceSearchController?.start(callbacks) ?? false;
        },

        getMapTemplatePlatformConfig() {
            // Double-tap zoom and the AUTO_DRIVE handshake are Android Auto concepts;
            // CarPlay zooms through the map buttons and pinch gesture callbacks.
            return {
                hideControls: 'none',
            };
        },

        registerPlatformListeners({
            autoPlayModule,
            getPrimaryLocations,
            makeGlyphImage,
            onDashboardAction,
            onSessionRenderState,
            onVoiceNavigation,
        }) {
            const { CarPlayDashboard, ErrorUtil, HybridAutoPlay, HybridVoice } =
                autoPlayModule;

            voiceSearchController?.cancel();
            const registeredVoiceSearchController =
                createCarPlayVoiceSearchController({
                    getHybridVoice: () => getVoice(HybridVoice),
                    isVoiceInputCanceledError:
                        ErrorUtil.isVoiceInputCanceledError,
                    onVoiceNavigation,
                });
            voiceSearchController = registeredVoiceSearchController;

            if (ClusterSurface) {
                autoPlayModule.AutoPlayCluster.setComponent(
                    ClusterSurface,
                ).catch(() => {});
            }

            // Dashboard runs in a secondary CarPlay scene, so it owns a surface
            // that waits for that scene before mounting Mapbox. A shortcut is still
            // required for visibility.
            CarPlayDashboard.setComponent(DashboardSurface);
            refreshDashboardButtons = () => {
                applyDashboardButtons({
                    CarPlayDashboard,
                    makeGlyphImage,
                    onDashboardAction,
                    primaryLocations: getPrimaryLocations(),
                });
            };
            refreshDashboardButtons();
            CarPlayDashboard.addListener('didConnect', () => {
                refreshDashboardButtons();
            });
            HybridAutoPlay.addListenerRenderState(
                'AutoPlayRoot',
                onSessionRenderState,
            );
        },
    };
}
