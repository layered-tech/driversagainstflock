const { withDangerousMod } = require('expo/config-plugins');
const { readFile, writeFile, mkdir } = require('node:fs/promises');
const path = require('node:path');
const palette = require('./palette.cjs');

// Retain the native puck geometry, scale and white outline. glTF material factors use linear RGB.
function linearRgb(hex) {
    return hex.slice(1).match(/../g).map(channel => {
        const srgb = parseInt(channel, 16) / 255;
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    });
}

function navigatorPuck(source) {
    const jsonEnd = 20 + source.readUInt32LE(12);
    const model = JSON.parse(source.toString('utf8', 20, jsonEnd));
    const face = model.materials.find(material => material.name === 'Blue gradient face');
    const edge = model.materials.find(material => material.name === 'Blue thickness');
    if (!face || !edge) throw new Error('The shared navigation puck materials have changed.');
    delete face.emissiveTexture;
    delete face.pbrMetallicRoughness.baseColorTexture;
    face.emissiveFactor = linearRgb(palette.green500);
    edge.pbrMetallicRoughness.baseColorFactor = [...linearRgb(palette.green700), 1];
    const json = Buffer.from(JSON.stringify(model));
    const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20);
    json.copy(padded);
    const result = Buffer.concat([source.subarray(0, 20), padded, source.subarray(jsonEnd)]);
    result.writeUInt32LE(result.length, 8);
    result.writeUInt32LE(padded.length, 12);
    return result;
}

module.exports = config => withDangerousMod(config, ['android', async mod => {
    const source = require.resolve('@shared/mobile-app/modules/map-location-puck/android/src/main/assets/navigation_puck.glb');
    const directory = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/assets');
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, 'navigation_puck.glb'), navigatorPuck(await readFile(source)));
    return mod;
}]);
module.exports.navigatorPuck = navigatorPuck;
