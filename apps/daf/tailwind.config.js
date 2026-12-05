const { colors, daf } = require('./components/design-system/ui-theme.cjs');
const { createUiTheme } = require('@shared/mobile-ui/theme');
const { hairlineWidth } = require('nativewind/theme');

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'media',
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
    '../../packages/mobile-ui/**/*.{js,jsx}',
    '../../packages/map-ui/**/*.{js,jsx}',
    '../../packages/automotive/**/*.{js,jsx}',
    './*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset'), createUiTheme(colors)],
  theme: {
    extend: {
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
      colors: { daf },
      fontFamily: {
        areaRegular: ['HankenGrotesk-Regular'],
        areaMedium: ['HankenGrotesk-Medium'],
        areaSemibold: ['HankenGrotesk-SemiBold'],
        areaBold: ['HankenGrotesk-Bold'],
        areaDisplay: ['Geist-Bold'],
        areaMono: ['JetBrainsMono-Regular'],
        areaMonoSemibold: ['JetBrainsMono-SemiBold'],
        areaMonoBold: ['JetBrainsMono-Bold'],
        dafDisplay: ['System'],
        dafUi: ['System'],
        dafMono: ['monospace'],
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
