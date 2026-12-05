import { readFileSync } from 'node:fs';

export function readMapCanvasSource() {
    return [
        '../map-canvas.js',
        '../../../../../packages/map-ui/map-canvas.js',
        '../../../../../packages/map-ui/route-layers.js',
        '../../../../../packages/map-ui/location-puck.js',
    ]
        .map((path) => readFileSync(new URL(path, import.meta.url), 'utf8'))
        .join('\n');
}

export function readAutomotiveMapSurfaceSource() {
    return [
        '../../auto-play-map-surface-content.js',
        '../../../../../packages/automotive/use-route-camera.js',
        '../../../../../packages/automotive/map-view.js',
    ]
        .map((path) => readFileSync(new URL(path, import.meta.url), 'utf8'))
        .join('\n');
}
