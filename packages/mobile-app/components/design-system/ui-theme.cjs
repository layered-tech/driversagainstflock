const { defaultColors } = require('@shared/mobile-ui/theme');
const palette = require('@shared/mobile-ui/palette');

function createProductTheme(palette) {
    const colors =
        palette === require('@shared/mobile-ui/daf-palette')
            ? defaultColors
            : {
                  ...defaultColors,
                  accent: palette.green500,
                  accentIcon: palette.green700,
                  secondaryIcon: palette.ink400,
                  'accent-press': palette.green600,
                  'accent-contrast': palette.ink950,
                  danger: palette.alert500,
                  warning: palette.amber500,
                  info: palette.azure500,
                  highlight: palette.violet500,
                  neutral: palette.ink500,
                  surface: {
                      ...defaultColors.surface,
                      page: palette.ink050,
                      alt: palette.ink075,
                      inverse: palette.ink950,
                      dark: palette.ink850,
                  },
                  text: {
                      ...defaultColors.text,
                      primary: palette.ink900,
                      secondary: palette.lightTextSecondary,
                      tertiary: palette.lightTextTertiary,
                      disabled: palette.ink300,
                      inverse: palette.ink050,
                      accent: palette.green700,
                  },
                  border: {
                      ...defaultColors.border,
                      DEFAULT: palette.ink100,
                      strong: palette.lightBorderStrong,
                      dark: palette.ink700,
                      glass: palette.lightGlassBorder,
                  },
              };

    // Keep existing DAF utility names available alongside the shared theme.
    const daf = {
        brand: colors.accent,
        'brand-hover': palette.green400,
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
            inactive: palette.ink300,
        },
        marker: {
            alpr: colors.danger,
            destination: colors.highlight,
            user: colors.accent,
            monitored: colors.warning,
        },
    };

    return { colors, daf };
}

module.exports = { ...createProductTheme(palette), createProductTheme };
