import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function mobileWorkspace(directory) {
    if (directory) return directory;
    if (existsSync(join(process.cwd(), 'product.json'))) return process.cwd();
    return dirname(
        fileURLToPath(import.meta.resolve('driversagainstflock/package.json')),
    );
}
