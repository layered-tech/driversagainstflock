const defaultColors = {
    accent: '#1FBF6B',
    accentIcon: '#167C47',
    secondaryIcon: '#828D9B',
    'accent-press': '#149E57',
    'accent-contrast': '#0B0E12',
    danger: '#FF4D4F',
    warning: '#FFB02E',
    warningText: '#b45309',
    info: '#2E8BFF',
    highlight: '#7A5CFF',
    neutral: '#5A6573',
    card: '#FFFFFF',
    onDark: '#ffffff',
    mutedLight: '#e5e5e5',
    muted: '#d4d4d4',
    subtle: '#a3a3a3',
    surface: {
        page: '#F5F7F9',
        card: '#FFFFFF',
        alt: '#EFF2F5',
        raised: '#FFFFFF',
        sheet: '#FFFFFF',
        inverse: '#0B0E12',
        dark: '#161B22',
    },
    text: {
        primary: '#11151B',
        secondary: '#4A5562',
        tertiary: '#828D9B',
        disabled: '#A9B2BD',
        inverse: '#F5F7F9',
        accent: '#0F7D45',
    },
    border: {
        DEFAULT: '#E7EAEE',
        strong: '#D4D9DF',
        dark: '#262E37',
        glass: 'rgba(11, 14, 18, 0.10)',
        'glass-dark': 'rgba(255, 255, 255, 0.10)',
    },
};

function createUiTheme(colors = defaultColors) {
    return {
        theme: {
            extend: {
                colors: { ui: colors },
                borderRadius: { uiPill: 999, uiXs: 6, uiSm: 10, uiMd: 14, uiLg: 18 },
                fontFamily: { uiDisplay: ['System'], uiMono: ['monospace'] },
                spacing: { hitComfy: 46, hitLarge: 52 },
            },
        },
    };
}

module.exports = { createUiTheme, defaultColors };
