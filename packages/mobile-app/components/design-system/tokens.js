import mobilePalette from '@shared/mobile-ui/palette';
import { Platform } from 'react-native';

export const dafColors = {
    green: {
        50: mobilePalette.green050,
        100: mobilePalette.green100,
        200: mobilePalette.green200,
        300: mobilePalette.green300,
        400: mobilePalette.green400,
        500: mobilePalette.green500,
        600: mobilePalette.green600,
        700: mobilePalette.green700,
        800: mobilePalette.green800,
        900: mobilePalette.green900,
    },
    ink: {
        950: mobilePalette.ink950,
        900: mobilePalette.ink900,
        850: mobilePalette.ink850,
        800: mobilePalette.ink800,
        700: mobilePalette.ink700,
        600: mobilePalette.ink600,
        500: mobilePalette.ink500,
        400: mobilePalette.ink400,
        300: mobilePalette.ink300,
        200: mobilePalette.ink200,
        100: mobilePalette.ink100,
        75: mobilePalette.ink075,
        50: mobilePalette.ink050,
    },
    azure: {
        100: mobilePalette.azure100,
        500: mobilePalette.azure500,
        600: mobilePalette.azure600,
    },
    alert: {
        100: mobilePalette.alert100,
        500: mobilePalette.alert500,
        600: mobilePalette.alert600,
    },
    amber: {
        100: mobilePalette.amber100,
        500: mobilePalette.amber500,
        600: mobilePalette.amber600,
    },
    violet: {
        500: mobilePalette.violet500,
        600: mobilePalette.violet600,
    },
    white: '#FFFFFF',
};

export const dafThemes = {
    light: {
        map: {
            land: mobilePalette.lightMapLand,
            landAlt: mobilePalette.lightMapLandAlt,
            park: mobilePalette.lightMapPark,
            water: mobilePalette.lightMapWater,
            road: '#FFFFFF',
            roadMinor: mobilePalette.lightMapRoadMinor,
            ink: mobilePalette.ink500,
        },
        surface: {
            page: mobilePalette.ink050,
            card: '#FFFFFF',
            cardAlt: mobilePalette.ink075,
            raised: '#FFFFFF',
            sheet: '#FFFFFF',
            glass: 'rgba(255, 255, 255, 0.80)',
            glassStrong: 'rgba(255, 255, 255, 0.92)',
            inverse: mobilePalette.ink950,
        },
        text: {
            primary: mobilePalette.ink900,
            secondary: mobilePalette.lightTextSecondary,
            tertiary: mobilePalette.lightTextTertiary,
            disabled: mobilePalette.ink300,
            inverse: mobilePalette.ink050,
            brand: mobilePalette.green700,
        },
        border: {
            default: mobilePalette.ink100,
            strong: mobilePalette.lightBorderStrong,
            glass: mobilePalette.lightGlassBorder,
        },
    },
    dark: {
        map: {
            land: mobilePalette.darkMapLand,
            landAlt: mobilePalette.darkMapLandAlt,
            park: mobilePalette.darkMapPark,
            water: mobilePalette.darkMapWater,
            road: mobilePalette.darkMapRoad,
            roadMinor: mobilePalette.darkMapRoadMinor,
            ink: mobilePalette.darkMapInk,
        },
        surface: {
            page: mobilePalette.ink950,
            card: mobilePalette.ink850,
            cardAlt: mobilePalette.ink800,
            raised: mobilePalette.ink800,
            sheet: mobilePalette.ink900,
            glass: mobilePalette.darkGlass,
            glassStrong: mobilePalette.darkGlassStrong,
            inverse: mobilePalette.ink050,
        },
        text: {
            primary: mobilePalette.ink050,
            secondary: mobilePalette.ink300,
            tertiary: mobilePalette.ink400,
            disabled: mobilePalette.ink500,
            inverse: mobilePalette.ink900,
            brand: mobilePalette.green400,
        },
        border: {
            default: mobilePalette.ink700,
            strong: mobilePalette.ink600,
            glass: 'rgba(255, 255, 255, 0.10)',
        },
    },
};

export const dafSemanticColors = {
    brand: dafColors.green[500],
    brandHover: dafColors.green[400],
    brandPress: dafColors.green[600],
    brandContrast: dafColors.ink[950],
    success: dafColors.green[500],
    warning: dafColors.amber[500],
    danger: dafColors.alert[500],
    info: dafColors.azure[500],
    routeFast: dafColors.azure[500],
    routePrivate: dafColors.green[500],
    markerAlpr: dafColors.alert[500],
    markerDestination: dafColors.violet[500],
    markerUser: dafColors.green[500],
    nodeMonitored: dafColors.amber[500],
    speedOk: dafColors.ink[500],
    speedLimitRing: dafColors.ink[400],
    speedOver: dafColors.ink[900],
};

export const navigatorRouteStyles = {
    direct: {
        color: mobilePalette.azure500,
        lineClassName: 'bg-mobile-azure500',
        borderClassName: 'border-mobile-azure500',
        badgeClassName: 'bg-mobile-azure500/15 dark:bg-mobile-azure500/20',
        textClassName: 'text-mobile-azure600 dark:text-mobile-azure100',
    },
    'alternate-1': {
        color: mobilePalette.green500,
        lineClassName: 'bg-mobile-green500',
        borderClassName: 'border-mobile-green500',
        badgeClassName: 'bg-mobile-green500/15 dark:bg-mobile-green500/20',
        textClassName: 'text-mobile-green700 dark:text-mobile-green300',
    },
    'alternate-2': {
        color: mobilePalette.amber500,
        lineClassName: 'bg-mobile-amber500',
        borderClassName: 'border-mobile-amber500',
        badgeClassName: 'bg-mobile-amber500/15 dark:bg-mobile-amber500/20',
        textClassName: 'text-mobile-amber600 dark:text-mobile-amber100',
    },
};

export function getNavigatorRouteStyle(routeKey) {
    return navigatorRouteStyles[routeKey] ?? navigatorRouteStyles.direct;
}

export const dafSpacing = {
    0: 0,
    1: 4,
    2: 8,
    3: 12,
    4: 16,
    5: 20,
    6: 24,
    7: 32,
    8: 40,
    9: 48,
    10: 64,
    11: 80,
    12: 96,
    13: 128,
    hitMin: 44,
    hitComfy: 46,
    hitLarge: 52,
    gutterScreen: 12,
    gapStack: 8,
};

export const dafRadius = {
    xs: 6,
    sm: 10,
    md: 14,
    lg: 18,
    xl: 24,
    '2xl': 32,
    pill: 999,
    sheet: 22,
};

export const dafTypography = {
    display: {
        fontFamily: undefined,
        fontFamilyName: 'Geist',
    },
    ui: {
        fontFamily: undefined,
        fontFamilyName: 'Hanken Grotesk',
    },
    mono: {
        fontFamily: Platform.select({
            ios: 'Menlo',
            android: 'monospace',
            default: 'monospace',
        }),
        fontFamilyName: 'JetBrains Mono',
    },
    sizes: {
        h1: 32,
        h2: 26,
        h3: 21,
        title: 18,
        bodyLarge: 17,
        body: 15,
        bodySmall: 13,
        caption: 12,
        label: 11,
    },
};

export const dafMotion = {
    instant: 90,
    fast: 140,
    base: 220,
    slow: 320,
    sheet: 420,
    pressScale: 0.97,
};

export function getDafTheme(colorScheme) {
    return colorScheme === 'dark' ? dafThemes.dark : dafThemes.light;
}
