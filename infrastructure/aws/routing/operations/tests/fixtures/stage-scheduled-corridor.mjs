import { copyFileSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const corridorAssetManifest = new URL(
    '../../corridor/v1.4.0/assets.json',
    import.meta.url,
);

export function corridorAssetSource(key) {
    return new URL(`../../../${key}`, import.meta.url);
}

export function stageScheduledCorridor(directory) {
    const assets = JSON.parse(readFileSync(corridorAssetManifest));
    for (const { name, key } of assets) {
        copyFileSync(corridorAssetSource(key), path.join(directory, name));
    }
}
