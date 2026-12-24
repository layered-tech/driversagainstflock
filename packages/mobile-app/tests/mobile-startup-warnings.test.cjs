const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const babel = require('@babel/core');
const React = require('react');

const navigatorRoot = path.dirname(require.resolve('navigator/package.json'));

test('the drawer only passes screen elements to Expo Router in both products', () => {
    const layout = readFileSync(
        path.join(__dirname, '../app/_layout.js'),
        'utf8',
    );
    const children = layout.slice(
        layout.indexOf('<Drawer.Screen'),
        layout.indexOf('</Drawer>'),
    );
    const { code } = babel.transformSync(
        `return <Drawer>${children}</Drawer>`,
        {
            configFile: false,
            babelrc: false,
            parserOpts: { allowReturnOutsideFunction: true },
            plugins: [
                ['@babel/plugin-transform-react-jsx', { runtime: 'classic' }],
            ],
        },
    );
    const render = new Function('React', 'Drawer', 'isNavigator', code);
    const Drawer = Object.assign(() => null, { Screen: () => null });
    for (const isNavigator of [true, false]) {
        const names = [];
        React.Children.forEach(
            render(React, Drawer, isNavigator).props.children,
            (child) => {
                assert.equal(child?.type, Drawer.Screen);
                names.push(child.props.name);
            },
        );
        assert.equal(names.length, isNavigator ? 7 : 13);
        assert.equal(names.includes('scorecard'), !isNavigator);
    }
});

function transform(file, platform) {
    return babel.transformFileSync(
        path.resolve(navigatorRoot, '../../../node_modules', file),
        {
            cwd: navigatorRoot,
            caller: { name: 'metro', platform, isDev: true },
            ast: true,
        },
    );
}

test('native CSS interop skips the deprecated ImageBackground getter', () => {
    const file = 'react-native-css-interop/dist/runtime/components.js';
    const { code } = transform(file, 'android');
    assert.doesNotMatch(code, /\.ImageBackground\b/);
    assert.match(code, /\.Image\b/);
    assert.match(transform(file, 'web').code, /\.ImageBackground\b/);
});

test('native Reanimated worklets omit web dependencies in startup modules', () => {
    for (const file of [
        'react-native-css-interop/dist/runtime/native/render-component.js',
        'react-native-drawer-layout/lib/module/views/Overlay.native.js',
        '@gorhom/bottom-sheet/src/hooks/useAnimatedLayout.ts',
    ]) {
        let calls = 0;
        babel.traverse(transform(file, 'android').ast, {
            CallExpression({ node }) {
                const target = node.callee.expressions?.at(-1) ?? node.callee;
                const name = target.property?.name ?? target.name;
                if (
                    ![
                        'useAnimatedStyle',
                        'useAnimatedProps',
                        'useAnimatedReaction',
                    ].includes(name)
                )
                    return;
                calls++;
                const deps =
                    node.arguments[name === 'useAnimatedReaction' ? 2 : 1];
                assert.ok(!deps || deps.name === 'undefined', file);
            },
        });
        assert.ok(calls > 0, file);
    }
});

test('Navigator config matches the Android Kotlin plugin and elevation utilities', () => {
    const config = require(path.join(navigatorRoot, 'app.config.js'));
    const [, properties] = config.plugins.find(
        (plugin) =>
            Array.isArray(plugin) && plugin[0] === 'expo-build-properties',
    );
    assert.equal(properties.android.kotlinVersion, '2.2.10');
    const tailwind = require(path.join(navigatorRoot, 'tailwind.config.js'));
    assert.equal(tailwind.theme.extend.elevation[4], '4');
    for (const file of [
        'camera-debug-overlay',
        'location-debug-overlay',
        'network-debug-overlay',
        'constants',
    ]) {
        const source = readFileSync(
            path.join(__dirname, '../components/map', file + '.js'),
            'utf8',
        );
        assert.doesNotMatch(source, /elevation-\[/);
    }
});
