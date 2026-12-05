import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { loadTourModule } from '../../map/__tests__/tour-test-helpers.mjs';

const require = createRequire(import.meta.url);
const postcss = require('postcss');
const tailwind = require('tailwindcss');
const {
    cssToReactNativeRuntime,
} = require('react-native-css-interop/css-to-rn');
const config = require('../../../../../apps/driversagainstflock/mobile/tailwind.config.js');
const {
    createUiTheme,
    defaultColors,
} = require('@shared/mobile-ui/theme');

test('shared route preview utilities compile to the original DAF native styles', async () => {
    const pairs = [
        ['dark:bg-ui-surface-dark/95', 'dark:bg-daf-surface-dark/95'],
        ['bg-ui-card/90', 'bg-white/90'],
        ['bg-ui-accent/15', 'bg-daf-brand/15'],
        ['border-ui-info', 'border-daf-azure'],
        ['dark:text-ui-muted', 'dark:text-neutral-300'],
        ['text-ui-accent-contrast', 'text-daf-brand-contrast'],
        ['rounded-uiMd', 'rounded-dafMd'],
        ['rounded-uiPill', 'rounded-dafPill'],
        ['font-uiDisplay', 'font-dafDisplay'],
        ['font-uiMono', 'font-dafMono'],
    ];
    const css = await postcss([
        tailwind({
            ...config,
            content: [{ raw: pairs.flat().join(' ') }],
        }),
    ]).process('@tailwind utilities;', { from: undefined });
    const { rules } = cssToReactNativeRuntime(css.css, { inlineRem: 14 });
    for (const [shared, original] of pairs) {
        assert.ok(rules[shared]?.n[0]?.d, shared);
        assert.deepEqual(rules[shared].n[0].d, rules[original].n[0].d, shared);
    }
});

test('an app can override the shared accent for styles and icon props', () => {
    const colors = { ...defaultColors, accent: '#334455' };
    const theme = createUiTheme(colors);
    assert.equal(theme.theme.extend.colors.ui.accent, '#334455');
    const { createPrimitives } = loadTourModule(
        new URL('../../../../../packages/mobile-ui/primitives.js', import.meta.url),
        { 'react-native': { View: 'View' } },
    );
    const { Badge } = createPrimitives({
        colors,
        Text: 'Text',
        Icon: 'CustomIcon',
    });
    const [icon] = Badge({ tone: 'brand', icon: 'pin' }).props.children;
    assert.equal(icon.type, 'CustomIcon');
    assert.equal(icon.props.color, '#334455');
    assert.equal(defaultColors.accent, '#1FBF6B');
});
