import { createInertiaApp } from '@inertiajs/vue3';
import { renderToString } from '@vue/server-renderer';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test from 'node:test';
import { URL } from 'node:url';
import { createSSRApp, h } from 'vue';
import { legalDocument } from '../../../packages/legal/documents.js';

const assets = new URL('../../../bootstrap/ssr/assets/', import.meta.url);
const files = await readdir(assets);

for (const component of ['Terms', 'Privacy']) {
    const kind = component.toLowerCase();
    const file = files.find(
        (name) => name.startsWith(component + '-') && name.endsWith('.js'),
    );
    const page = await import(new URL(file, assets));

    for (const app of [null, 'driversagainstflock', 'navigator']) {
        test(`${component} shows only DAF for app=${app}`, async () => {
            const document = legalDocument(kind, 'driversagainstflock');
            const { body } = await createInertiaApp({
                page: {
                    component,
                    props: {},
                    url: document.sharePath + (app ? '?app=' + app : ''),
                    version: 'test',
                },
                resolve: () => page,
                render: renderToString,
                setup({ App, props, plugin }) {
                    return createSSRApp({ render: () => h(App, props) }).use(
                        plugin,
                    );
                },
            });
            assert.ok(body.includes(document.title));
            assert.ok(body.includes(document.badgeLabels[0]));
            assert.match(body, /Scorecard/);
            assert.doesNotMatch(
                body.slice(body.indexOf('<main>'), body.indexOf('</main>')),
                /Navigator|Choose application|Both apps|[?]app=/,
            );
            for (const section of document.sections) {
                assert.ok(body.includes(`id="${section.id}"`));
                assert.ok(body.includes(`href="#${section.id}"`));
            }
            const footer = body.slice(body.indexOf('<footer'));
            for (const target of ['terms', 'privacy']) {
                assert.ok(
                    footer.includes(
                        `href="${legalDocument(target, 'driversagainstflock').sharePath}"`,
                    ),
                );
            }
        });
    }
}
