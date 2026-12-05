import { useEffect, useSyncExternalStore } from 'react';
import { getAutoPlayClusterState } from './cluster-state.js';

export function createAutoPlayClusterSurface({
    MapSurface,
    routingStateStore,
    retainLocationSession,
    setMapColorScheme,
}) {
    return function AutoPlayClusterSurface(props) {
        const routingState = useSyncExternalStore(
            routingStateStore.subscribe,
            routingStateStore.getSnapshot,
            routingStateStore.getSnapshot,
        );

        useEffect(() => {
            const {
                AutoPlayCluster,
            } = require('@iternio/react-native-auto-play');

            return AutoPlayCluster.addListenerColorScheme((id, colorScheme) => {
                if (id === props.id) {
                    setMapColorScheme(colorScheme);
                }
            });
        }, [props.id]);

        useEffect(() => {
            let isActive = true;
            let session;

            // The host can keep only the cluster alive after closing the main map.
            void routingStateStore.hydrate().catch(() => {});
            void retainLocationSession({ persistent: true })
                .then((handle) => {
                    if (!isActive) {
                        handle.remove();
                        return;
                    }

                    session = handle;
                })
                .catch(() => {});

            return () => {
                isActive = false;
                session?.remove();
            };
        }, []);

        return (
            <MapSurface
                {...props}
                id={props?.id ?? 'AutoPlayCluster'}
                stateOverride={getAutoPlayClusterState(routingState)}
            />
        );
    };
}
