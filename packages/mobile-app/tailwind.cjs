const {
    createProductTheme,
} = require('./components/design-system/ui-theme.cjs');
const { createUiTheme } = require('@shared/mobile-ui/theme');
const { hairlineWidth } = require('nativewind/theme');

module.exports = function mobileTailwind(
    palette,
    fonts = { display: ['System'], ui: ['System'], mono: ['monospace'] },
    extraColors = {},
) {
    const { colors, daf } = createProductTheme(palette);
    return {
        darkMode: 'media',
        content: [
            './app/**/*.{js,jsx,ts,tsx}',
            '../../../packages/mobile-app/{app,components}/**/*.{js,jsx,ts,tsx}',
            '../../../packages/mobile-ui/**/*.{js,jsx}',
            '../../../packages/map-ui/**/*.{js,jsx}',
            '../../../packages/automotive/**/*.{js,jsx}',
            './*.{js,jsx,ts,tsx}',
        ],
        presets: [require('nativewind/preset'), createUiTheme(colors)],
        theme: {
            extend: {
                elevation: { 4: '4' },
                boxShadow: {
                    areaCard: '0 6px 20px rgba(11, 14, 18, 0.08)',
                    areaCardDark: '0 8px 26px rgba(0, 0, 0, 0.45)',
                    areaSheet: '0 -8px 40px rgba(11, 14, 18, 0.20)',
                    areaSheetDark: '0 -10px 44px rgba(0, 0, 0, 0.55)',
                    areaControl: '0 3px 10px rgba(11, 14, 18, 0.12)',
                },
                borderWidth: {
                    hairline: hairlineWidth(),
                },
                borderRadius: {
                    dafXs: 6,
                    dafSm: 10,
                    dafMd: 14,
                    dafLg: 18,
                    dafXl: 24,
                    daf2xl: 32,
                    dafPill: 999,
                    dafSheet: 22,
                },
                colors: { daf, mobile: palette, ...extraColors },
                fontFamily: {
                    uiDisplay: fonts.display,
                    uiMono: fonts.mono,
                    areaRegular: ['HankenGrotesk-Regular'],
                    areaMedium: ['HankenGrotesk-Medium'],
                    areaSemibold: ['HankenGrotesk-SemiBold'],
                    areaBold: ['HankenGrotesk-Bold'],
                    areaDisplay: ['Geist-Bold'],
                    areaMono: ['JetBrainsMono-Regular'],
                    areaMonoSemibold: ['JetBrainsMono-SemiBold'],
                    areaMonoBold: ['JetBrainsMono-Bold'],
                    dafDisplay: fonts.display,
                    dafUi: fonts.ui,
                    dafMono: fonts.mono,
                },
                spacing: {
                    hitMin: 44,
                    hitComfy: 46,
                    hitLarge: 52,
                    gutterScreen: 12,
                    gapStack: 8,
                },
            },
        },
        plugins: [],
    };
};
