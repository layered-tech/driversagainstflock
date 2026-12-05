import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

export function resolveTestModule(specifier, parentUrl) {
    return pathToFileURL(createRequire(parentUrl).resolve(specifier));
}
