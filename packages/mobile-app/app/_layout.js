import product from '@shared/mobile-app/product';
import mobilePalette from '@shared/mobile-ui/palette';
import 'react-native-gesture-handler';

import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { usePathname } from 'expo-router';
import {
    PersistentMapHost,
    usePersistentMapEnabled,
} from '../components/map/persistent-map-host';
import { Drawer } from 'expo-router/drawer';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
    initialWindowMetrics,
    SafeAreaProvider,
} from 'react-native-safe-area-context';
import { AreasProvider } from '../components/areas/areas-context';
import { ContributeProvider } from '../components/contribute/contribute-state';
import { Icon } from '../components/design-system/icon';
import { DuoTypographyProvider } from '../components/design-system/duo-typography';
import {
    DuoDeviceProvider,
    useDuoDevice,
} from '../components/root/duo-device-context';
import { FirstLaunchSupportGate } from '../components/information/first-launch-support-gate';
import { SharedMapStateProvider } from '../components/map/shared-map-state';
import { APP_ENVIRONMENT } from '../components/map/config';
import { nativeNavigationScreenLayout } from '../components/root/native-navigation';
import { AppDrawerContent } from '../components/root/app-drawer-content';
import { AndroidGeoIntentHandler } from '../components/root/android-geo-intent-handler';
import { AuthCallbackHandler } from '../components/root/auth-callback-handler';
import { DebugDrawer } from '../components/root/debug-drawer';
import { E2EMapApiMockHandler } from '../components/root/e2e-map-api-mock-handler';
import {
    DARK_SYSTEM_BAR_BACKGROUND,
    LIGHT_SYSTEM_BAR_BACKGROUND,
    SystemBars,
} from '../components/root/system-bars';
import { ScorecardArrivalRecap } from '../components/scorecard/scorecard-arrival-recap';
import { ScorecardProvider } from '../components/scorecard/scorecard-context';
import { UserToursProvider } from '../components/user-tours';
import { logAnalyticsScreenView } from '../lib/analytics';
import { AuthProvider } from '../lib/auth';
import { installNetworkDebugFetchMonitor } from '../lib/network-debug';
import { useCrashlyticsRouteTracking } from '../lib/crashlytics';

export { CrashReportingErrorBoundary as ErrorBoundary } from '../components/root/crash-reporting-error-boundary';

installNetworkDebugFetchMonitor();

const isNavigator = product.slug === 'navigator';
const AccountProvider = isNavigator ? Fragment : AuthProvider;

function DafFeatureProviders({ children }) {
    if (isNavigator) {
        return (
            <UserToursProvider>
                <DuoTypographyProvider>{children}</DuoTypographyProvider>
            </UserToursProvider>
        );
    }

    return (
        <ScorecardProvider>
            <ContributeProvider>
                <AreasProvider>
                    <UserToursProvider>
                        <DuoTypographyProvider>
                            {children}
                        </DuoTypographyProvider>
                    </UserToursProvider>
                </AreasProvider>
            </ContributeProvider>
        </ScorecardProvider>
    );
}

function RootLayoutContents() {
    const colorScheme = useColorScheme();
    const duoDevice = useDuoDevice();
    const pathname = usePathname();
    const persistentMap = usePersistentMapEnabled();
    const [debugDrawerIsVisible, setDebugDrawerIsVisible] = useState(false);
    const isDarkMode = colorScheme === 'dark';
    const systemBarBackground = isDarkMode
        ? DARK_SYSTEM_BAR_BACKGROUND
        : LIGHT_SYSTEM_BAR_BACKGROUND;

    useCrashlyticsRouteTracking();

    useEffect(() => {
        if (APP_ENVIRONMENT === 'e2e') {
            console.info('[E2E] phone-root-mounted');
        }
    }, []);

    useEffect(() => {
        logAnalyticsScreenView(pathname);
    }, [pathname]);
    const handleCloseDebugDrawer = useCallback(() => {
        setDebugDrawerIsVisible(false);
    }, []);
    const handleOpenDebugDrawer = useCallback(() => {
        setDebugDrawerIsVisible(true);
    }, []);

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider initialMetrics={initialWindowMetrics}>
                <BottomSheetModalProvider>
                    <AccountProvider>
                        {!isNavigator ? <AuthCallbackHandler /> : null}
                        <E2EMapApiMockHandler />
                        <SystemBars />
                        <SharedMapStateProvider>
                            <AndroidGeoIntentHandler />
                            <DafFeatureProviders>
                                <FirstLaunchSupportGate>
                                    <PersistentMapHost>
                                        <Drawer
                                            screenLayout={
                                                nativeNavigationScreenLayout
                                            }
                                            drawerContent={(props) => (
                                                <AppDrawerContent
                                                    {...props}
                                                    onOpenDebugDrawer={
                                                        handleOpenDebugDrawer
                                                    }
                                                />
                                            )}
                                            screenOptions={{
                                                drawerType: 'front',
                                                drawerActiveTintColor:
                                                    isDarkMode
                                                        ? mobilePalette.ink050
                                                        : mobilePalette.ink900,
                                                drawerInactiveTintColor:
                                                    isDarkMode
                                                        ? mobilePalette.ink050
                                                        : mobilePalette.ink900,
                                                drawerItemStyle: {
                                                    borderRadius: 10,
                                                },
                                                drawerStyle: {
                                                    backgroundColor:
                                                        systemBarBackground,
                                                    borderTopRightRadius:
                                                        duoDevice ? 22 : 0,
                                                    borderBottomRightRadius:
                                                        duoDevice ? 22 : 0,
                                                    overflow: 'hidden',
                                                    width: 308,
                                                },
                                                headerShown: false,
                                                sceneStyle: {
                                                    pointerEvents: persistentMap
                                                        ? 'box-none'
                                                        : 'auto',
                                                    backgroundColor:
                                                        persistentMap
                                                            ? 'transparent'
                                                            : systemBarBackground,
                                                },
                                            }}
                                        >
                                            <Drawer.Screen
                                                name="index"
                                                options={{
                                                    drawerLabel: 'Map',
                                                    drawerIcon: ({
                                                        color,
                                                        size,
                                                    }) => (
                                                        <Icon
                                                            color={color}
                                                            name="navigation"
                                                            size={size}
                                                        />
                                                    ),
                                                    title: 'Map',
                                                }}
                                            />
                                            {!isNavigator ? (
                                                <Drawer.Screen
                                                    name="scorecard"
                                                    options={{
                                                        drawerLabel:
                                                            'Scorecard',
                                                        drawerIcon: ({
                                                            color,
                                                            size,
                                                        }) => (
                                                            <Icon
                                                                color={color}
                                                                name="gauge"
                                                                size={size}
                                                            />
                                                        ),
                                                        popToTopOnBlur: true,
                                                        title: 'Scorecard',
                                                    }}
                                                />
                                            ) : (
                                                []
                                            )}
                                            {!isNavigator ? (
                                                <Drawer.Screen
                                                    name="areas"
                                                    options={{
                                                        title: 'My areas',
                                                        popToTopOnBlur: true,
                                                    }}
                                                />
                                            ) : (
                                                []
                                            )}
                                            <Drawer.Screen
                                                name="watch-settings"
                                                options={{ title: 'Watch' }}
                                            />
                                            {!isNavigator ? (
                                                <Drawer.Screen
                                                    name="hotlist"
                                                    options={{
                                                        drawerLabel: 'Hotlist',
                                                        drawerIcon: ({
                                                            color,
                                                            size,
                                                        }) => (
                                                            <Icon
                                                                color={color}
                                                                name="clock"
                                                                size={size}
                                                            />
                                                        ),
                                                        title: 'Hotlist',
                                                    }}
                                                />
                                            ) : (
                                                []
                                            )}
                                            <Drawer.Screen
                                                name="faqs"
                                                options={{
                                                    drawerLabel: 'FAQ',
                                                    drawerIcon: ({
                                                        color,
                                                        size,
                                                    }) => (
                                                        <Icon
                                                            color={color}
                                                            name="info"
                                                            size={size}
                                                        />
                                                    ),
                                                    title: 'FAQ',
                                                }}
                                            />
                                            <Drawer.Screen
                                                name="contribute-to-daf"
                                                options={{
                                                    drawerLabel: 'Support Us',
                                                    drawerIcon: ({
                                                        color,
                                                        size,
                                                    }) => (
                                                        <Icon
                                                            color={color}
                                                            name="coffee"
                                                            size={size}
                                                        />
                                                    ),
                                                    title: 'Support Us',
                                                }}
                                            />
                                            <Drawer.Screen
                                                name="privacy-policy"
                                                options={{
                                                    drawerLabel:
                                                        'Privacy Policy',
                                                    drawerIcon: ({
                                                        color,
                                                        size,
                                                    }) => (
                                                        <Icon
                                                            color={color}
                                                            name="shield-check"
                                                            size={size}
                                                        />
                                                    ),
                                                    title: 'Privacy Policy',
                                                }}
                                            />
                                            <Drawer.Screen
                                                name="terms-of-use"
                                                options={{
                                                    drawerLabel: 'Terms of Use',
                                                    drawerIcon: ({
                                                        color,
                                                        size,
                                                    }) => (
                                                        <Icon
                                                            color={color}
                                                            name="flag"
                                                            size={size}
                                                        />
                                                    ),
                                                    title: 'Terms of Use',
                                                }}
                                            />
                                            <Drawer.Screen
                                                name="about-and-legal"
                                                options={{
                                                    drawerLabel:
                                                        'About & Legal',
                                                    drawerIcon: ({
                                                        color,
                                                        size,
                                                    }) => (
                                                        <Icon
                                                            color={color}
                                                            name="info"
                                                            size={size}
                                                        />
                                                    ),
                                                    title: 'About & Legal',
                                                }}
                                            />
                                            {!isNavigator ? (
                                                <Drawer.Screen
                                                    name="contribute"
                                                    options={{
                                                        drawerItemStyle: {
                                                            display: 'none',
                                                        },
                                                        popToTopOnBlur: true,
                                                        swipeEnabled: false,
                                                        title: 'Contribute',
                                                    }}
                                                />
                                            ) : (
                                                []
                                            )}
                                            {!isNavigator ? (
                                                <Drawer.Screen
                                                    name="edits"
                                                    options={{
                                                        drawerItemStyle: {
                                                            display: 'none',
                                                        },
                                                        popToTopOnBlur: true,
                                                        swipeEnabled: false,
                                                        title: 'Your edits',
                                                    }}
                                                />
                                            ) : (
                                                []
                                            )}
                                            {!isNavigator ? (
                                                <Drawer.Screen
                                                    name="camera-marker-preview"
                                                    options={{
                                                        drawerItemStyle: {
                                                            display: 'none',
                                                        },
                                                        swipeEnabled: false,
                                                        title: 'Camera marker preview',
                                                    }}
                                                />
                                            ) : (
                                                []
                                            )}
                                        </Drawer>
                                    </PersistentMapHost>
                                    <DebugDrawer
                                        onClose={handleCloseDebugDrawer}
                                        visible={debugDrawerIsVisible}
                                    />
                                    {!isNavigator ? (
                                        <ScorecardArrivalRecap />
                                    ) : null}
                                </FirstLaunchSupportGate>
                            </DafFeatureProviders>
                        </SharedMapStateProvider>
                    </AccountProvider>
                </BottomSheetModalProvider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}

export default function RootLayout() {
    return (
        <DuoDeviceProvider>
            <RootLayoutContents />
        </DuoDeviceProvider>
    );
}
