const mobileMetro = require('@shared/mobile-app/metro.cjs');

module.exports = mobileMetro(__dirname, {
    '@shared/mobile-ui/palette': './palette.cjs',
    '@shared/mobile-app/product': './product.json',
    '@shared/mobile-app/icon': './icon.js',
});
