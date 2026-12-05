import mobilePalette from '@shared/mobile-ui/palette';
import {
    PersistentMapScene,
    usePersistentMapEnabled,
} from '../../components/map/persistent-map-host';
import { Stack } from 'expo-router/stack';
import { DuoPaneScreen } from '../../components/root/duo-pane-screen';
import { useFonts } from 'expo-font';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { getDafTheme } from '../../components/design-system/tokens';

const AREA_FONTS = {
    'HankenGrotesk-Regular': require('../../assets/fonts/HankenGrotesk-Regular.ttf'),
    'HankenGrotesk-Medium': require('../../assets/fonts/HankenGrotesk-Medium.ttf'),
    'HankenGrotesk-SemiBold': require('../../assets/fonts/HankenGrotesk-SemiBold.ttf'),
    'HankenGrotesk-Bold': require('../../assets/fonts/HankenGrotesk-Bold.ttf'),
    'Geist-Bold': require('../../assets/fonts/Geist-Bold.ttf'),
    'JetBrainsMono-Regular': require('../../assets/fonts/JetBrainsMono-Regular.ttf'),
    'JetBrainsMono-SemiBold': require('../../assets/fonts/JetBrainsMono-SemiBold.ttf'),
    'JetBrainsMono-Bold': require('../../assets/fonts/JetBrainsMono-Bold.ttf'),
};

function screenLayout({ children, route }) {
    return (
        <PersistentMapScene>
            {['index', '[areaId]/index', '[areaId]/alerts'].includes(
                route.name,
            ) ? (
                <DuoPaneScreen>{children}</DuoPaneScreen>
            ) : (
                children
            )}
        </PersistentMapScene>
    );
}

export default function AreasLayout() {
    const persistentMap = usePersistentMapEnabled();
    const theme = getDafTheme(useColorScheme());
    const [fontsLoaded, fontError] = useFonts(AREA_FONTS);
    return (
        <View
            pointerEvents={persistentMap ? 'box-none' : 'auto'}
            className={
                persistentMap
                    ? 'flex-1'
                    : 'flex-1 bg-daf-surface-page dark:bg-daf-surface-inverse'
            }
        >
            {!fontsLoaded && !fontError ? (
                <ActivityIndicator
                    className="flex-1"
                    color={mobilePalette.green500}
                />
            ) : (
                <Stack
                    screenLayout={screenLayout}
                    screenOptions={{
                        headerShown: false,
                        contentStyle: {
                            pointerEvents: persistentMap ? 'box-none' : 'auto',
                            backgroundColor: persistentMap
                                ? 'transparent'
                                : theme.surface.page,
                        },
                    }}
                />
            )}
        </View>
    );
}
