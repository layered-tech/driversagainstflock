const dependencyIndex = new Map([
    ['useAnimatedProps', 1],
    ['useAnimatedReaction', 2],
    ['useAnimatedScrollHandler', 1],
    ['useAnimatedStyle', 1],
    ['useDerivedValue', 1],
]);

// These packages still pass web dependency arrays to Reanimated on native.
// Keep the worklets and any subsequent adapter arguments intact.
function nativeInterop({ types: t }) {
    return {
        visitor: {
            CallExpression(path, state) {
                const { callee, arguments: args } = path.node;
                const target = t.isSequenceExpression(callee)
                    ? callee.expressions.at(-1)
                    : callee;
                const name = t.isMemberExpression(target)
                    ? target.property.name
                    : target.name;

                // CSS interop eagerly reads RN's deprecated getter at startup.
                if (
                    name === 'remapProps' &&
                    state.filename.endsWith(
                        '/react-native-css-interop/dist/runtime/components.js',
                    ) &&
                    t.isMemberExpression(args[0]) &&
                    t.isIdentifier(args[0].property, {
                        name: 'ImageBackground',
                    })
                ) {
                    path.remove();
                    return;
                }

                const index = dependencyIndex.get(name);
                if (index !== undefined && t.isArrayExpression(args[index])) {
                    args[index] = t.identifier('undefined');
                }
            },
        },
    };
}

module.exports = function (api) {
    const native = api.caller(
        (caller) =>
            caller?.platform === 'android' || caller?.platform === 'ios',
    );

    return {
        presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }]],
        plugins: ['react-native-reanimated/plugin'],
        overrides: native
            ? [
                  {
                      test: /[/\\]node_modules[/\\](?:@gorhom[/\\]bottom-sheet|react-native-drawer-layout|react-native-css-interop)[/\\]/,
                      plugins: [nativeInterop],
                  },
              ]
            : [],
    };
};
