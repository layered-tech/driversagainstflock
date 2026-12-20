import { View } from 'react-native';
import { createCarPlayDashboardSurface } from '@shared/automotive/carplay-dashboard-surface';
import { CarPlayMapSurface } from './carplay-map-surface';

function DashboardPlaceholder() {
    return (
        <View className="dark:bg-mobile-ink950 flex-1 bg-daf-surface-page" />
    );
}

export const CarPlayDashboardSurface = createCarPlayDashboardSurface({
    MapSurface: CarPlayMapSurface,
    Placeholder: DashboardPlaceholder,
});
