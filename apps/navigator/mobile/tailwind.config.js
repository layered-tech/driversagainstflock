const mobileTailwind = require('@shared/mobile-app/tailwind.cjs');
const palette = require('./palette.cjs');
module.exports = mobileTailwind(
    palette,
    {
        display: ['Geist-Bold'],
        ui: ['HankenGrotesk-Regular'],
        mono: ['JetBrainsMono-Regular'],
    },
    {
        neutral: {
            50: palette.ink050,
            100: palette.ink100,
            200: palette.ink200,
            300: palette.ink300,
            400: palette.ink400,
            500: palette.ink500,
            600: palette.ink600,
            700: palette.ink700,
            800: palette.ink800,
            900: palette.ink900,
            950: palette.ink950,
        },
    },
);
