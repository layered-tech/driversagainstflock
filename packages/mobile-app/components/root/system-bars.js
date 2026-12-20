import mobilePalette from '@shared/mobile-ui/palette';
import { useEffect } from 'react';
import { Platform, useColorScheme } from 'react-native';
import * as NavigationBar from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';

export const LIGHT_SYSTEM_BAR_BACKGROUND = mobilePalette.dayBar;
export const DARK_SYSTEM_BAR_BACKGROUND = mobilePalette.nightBar;

export function SystemBars() {
    const colorScheme = useColorScheme();
    const isDarkMode = colorScheme === 'dark';
    const backgroundColor = isDarkMode
        ? DARK_SYSTEM_BAR_BACKGROUND
        : LIGHT_SYSTEM_BAR_BACKGROUND;

    useEffect(() => {
        SystemUI.setBackgroundColorAsync(backgroundColor).catch(() => {});

        if (Platform.OS !== 'android') {
            return;
        }

        NavigationBar.setStyle('auto');
        NavigationBar.setVisibilityAsync('visible').catch(() => {});
    }, [backgroundColor]);

    return (
        <StatusBar
            animated
            verticalBarBehaviorIOS="automatic"
            style={isDarkMode ? 'light' : 'dark'}
        />
    );
}
