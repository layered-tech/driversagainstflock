import { View } from 'react-native';

export function AutomotiveMapView({
    MapCanvas,
    children,
    isDark,
    mapLayers,
    onLayout,
    weatherEffectsEnabled,
}) {
    return (
        <View
            className="flex-1"
            onLayout={onLayout}
            style={{ backgroundColor: isDark ? '#111827' : '#f5f5f5' }}
        >
            <MapCanvas weatherEffectsEnabled={weatherEffectsEnabled}>
                {mapLayers}
            </MapCanvas>
            {children}
        </View>
    );
}
