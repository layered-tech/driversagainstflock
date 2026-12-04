const { defaultColors: colors } = require('../../packages/mobile-ui/theme.cjs');

// Keep existing DAF utility names available alongside the shared theme.
const daf = {
    brand: colors.accent,
    'brand-hover': '#2FC177',
    'brand-press': colors['accent-press'],
    'brand-contrast': colors['accent-contrast'],
    success: colors.accent,
    warning: colors.warning,
    danger: colors.danger,
    info: colors.info,
    azure: colors.info,
    alert: colors.danger,
    amber: colors.warning,
    violet: colors.highlight,
    surface: colors.surface,
    text: { ...colors.text, brand: colors.text.accent },
    border: colors.border,
    route: {
        fast: colors.info,
        private: colors.accent,
        inactive: '#A9B2BD',
    },
    marker: {
        alpr: colors.danger,
        destination: colors.highlight,
        user: colors.accent,
        monitored: colors.warning,
    },
};

module.exports = { colors, daf };
