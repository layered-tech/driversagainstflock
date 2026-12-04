import { View } from 'react-native';
import { createCarPlayDashboardSurface } from '../packages/automotive/carplay-dashboard-surface';
import { CarPlayMapSurface } from './carplay-map-surface';

function DashboardPlaceholder() {
    return <View className="flex-1 bg-daf-surface-page dark:bg-[#0B0E12]" />;
}

export const CarPlayDashboardSurface = createCarPlayDashboardSurface({
    MapSurface: CarPlayMapSurface,
    Placeholder: DashboardPlaceholder,
});
