import { privacy } from './privacy.js';
import { terms } from './terms.js';

export const supportEmail = 'support@driversagainstflock.com';

const documents = { privacy, terms };

export function legalDocument(kind, app) {
    const name = app === 'navigator' ? 'Navigator' : 'Drivers Against Flock';
    const document = documents[kind](name);
    const sections = document.sections
        .filter((section) => !section.app || section.app === app)
        .map((section, index) => ({
            ...section,
            title:
                kind === 'terms'
                    ? `${index + 1}. ${section.title}`
                    : section.title,
        }));

    return {
        ...document,
        sections,
        sharePath: app === 'driversagainstflock' ? document.sharePath : null,
    };
}

export function legalShareContent(page, name) {
    const title = `${page.title} · ${name}`;
    if (page.sharePath) {
        const url = `https://driversagainstflock.com${page.sharePath}`;
        return { message: `${title}\n${url}`, url };
    }

    const sections = page.sections.map(({ title, blocks }) =>
        [
            title,
            ...blocks.map((block) =>
                block.type === 'list'
                    ? block.items.map((item) => '• ' + item).join('\n')
                    : block.text,
            ),
        ].join('\n\n'),
    );
    return {
        message: [
            title,
            page.badgeLabels[0],
            page.intro,
            ...sections,
            page.contactHeading,
            `${page.contactText} ${supportEmail}.`,
        ].join('\n\n'),
    };
}
