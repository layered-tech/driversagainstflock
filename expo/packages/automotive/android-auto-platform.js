export function createAndroidAutoPlatform({ MapSurface, ClusterSurface }) {
    return {
        MapSurface,
        // Keep the previous Android Auto button footprint with Lucide's wider outlines.
        buttonGlyphScales: {
            arrows: 0.84,
            briefcase: 0.84,
            'compass-needle': 0.88,
            crosshairs: 0.84,
            house: 0.9,
            'list-ul': 0.94,
            'location-arrow': 0.8,
            map: 0.82,
            minus: 1.08,
            plus: 1.08,
            search: 0.95,
            sliders: 0.94,
            xmark: 0.73,
        },
        createErrorTemplate({
            autoPlayModule,
            headerActions,
            message,
            searchAction,
            title,
        }) {
            const { InformationTemplate } = autoPlayModule;

            return new InformationTemplate({
                actions: {
                    android: [searchAction],
                },
                headerActions,
                items: [
                    {
                        detailedText: message,
                        title,
                        type: 'text',
                    },
                ],
                title,
            });
        },
        logAction(action, payload = {}) {
            if (typeof __DEV__ === 'undefined' || !__DEV__) {
                return;
            }

            console.log(`[Android Auto] ${action}`, payload);
        },
        showsSearchAutocompleteLoading: true,
        preservesSearchResults: true,
        showsSearchResultsOnMap: true,
        buttonIconColor: 'default',
        maneuverCardAppearance: 'dark',
        maneuverCardIconColor: '#ffffff',
        usesDrivingMapViewButtonForDebugging: true,

        // MapTemplate callbacks that only exist on Android Auto: double-tap zoom
        // and the Play Store AUTO_DRIVE simulation handshake.
        getMapTemplatePlatformConfig({
            onAutoDriveEnabled,
            onDoubleClickZoomIn,
        }) {
            return {
                onAutoDriveEnabled,
                onDoubleClick: onDoubleClickZoomIn,
            };
        },

        registerPlatformListeners({
            autoPlayModule,
            onSessionRenderState,
            onVoiceNavigation,
        }) {
            if (ClusterSurface) {
                autoPlayModule.AutoPlayCluster.setComponent(
                    ClusterSurface,
                ).catch(() => {});
            }
            autoPlayModule.HybridAutoPlay.addListenerRenderState(
                'AutoPlayRoot',
                onSessionRenderState,
            );
            // Upstream reports only coordinates and query for Android Auto voice requests.
            autoPlayModule.HybridAutoPlay.addListenerVoiceInput(
                (coordinates, query) => onVoiceNavigation(coordinates, query),
            );
        },
    };
}
