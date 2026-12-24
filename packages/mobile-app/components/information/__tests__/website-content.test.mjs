import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import * as legal from '../../../../legal/documents.js';
import { loadTourModule } from '../../map/__tests__/tour-test-helpers.mjs';
import { contributePage, faqItems } from '../community-content.js';
import { privacyPage } from '../privacy-content.js';
import { termsPage } from '../terms-content.js';

function getWebsiteArray(fileName, variableName) {
    const source = readFileSync(
        new URL(
            `../../../../../resources/js/Pages/${fileName}`,
            import.meta.url,
        ),
        'utf8',
    );
    const match = source.match(
        new RegExp(`const ${variableName} = (\\[[\\s\\S]*?\\n\\]);`),
    );

    assert.ok(match, `Could not find ${variableName} in ${fileName}`);

    return Function(`return ${match[1]};`)();
}

describe('website information screens', () => {
    for (const [kind, mobilePage] of [
        ['terms', termsPage],
        ['privacy', privacyPage],
    ]) {
        test(`${kind} shares one document across the website and both app identities`, () => {
            const navigator = loadTourModule(
                new URL(`../${kind}-content.js`, import.meta.url),
                {
                    '@shared/mobile-app/product': { slug: 'navigator' },
                    '../../../legal/documents.js': legal,
                },
            )[`${kind}Page`];
            assert.match(mobilePage.intro, /LayeredTech, LLC/);
            assert.match(mobilePage.intro, /Drivers Against Flock/);
            assert.doesNotMatch(JSON.stringify(mobilePage), /Navigator/);
            const shared = legal.legalShareContent(navigator, 'Navigator');
            assert.equal(shared.url, undefined);
            assert.match(shared.message, /Navigator —/);
            assert.ok(shared.message.includes(navigator.badgeLabels[0]));
            assert.ok(shared.message.includes(legal.supportEmail));
            assert.equal(
                legal.legalShareContent(mobilePage, 'Drivers Against Flock')
                    .url,
                'https://driversagainstflock.com/' +
                    (kind === 'privacy' ? 'privacy-policy' : 'terms-of-use'),
            );
            assert.match(JSON.stringify(mobilePage), /Scorecard/);
            assert.doesNotMatch(JSON.stringify(mobilePage), /Navigator —/);
            assert.match(JSON.stringify(navigator), /Navigator —/);
            assert.doesNotMatch(
                JSON.stringify(navigator),
                /ALPR|Scorecard|My Areas|OAuth|Not there|camera avoidance|OpenStreetMap login/i,
            );
            for (const [app, page] of [
                ['driversagainstflock', mobilePage],
                ['navigator', navigator],
            ]) {
                assert.deepEqual(page, legal.legalDocument(kind, app));
                assert.equal(
                    new Set(page.sections.map((s) => s.id)).size,
                    page.sections.length,
                );
                if (kind === 'terms')
                    page.sections.forEach((s, i) =>
                        assert.ok(s.title.startsWith(i + 1 + '. ')),
                    );
            }
        });
    }

    test('keeps the contribution license and privacy disclosures', () => {
        assert.match(JSON.stringify(termsPage), /grant LayeredTech, LLC/);
        const privacyCopy = JSON.stringify(privacyPage);

        assert.match(privacyCopy, /encrypted storage on your phone/);
        assert.match(privacyCopy, /Laravel Nightwatch/);
        assert.match(privacyCopy, /daily request and error counts/);
        assert.match(privacyCopy, /90 days of inactivity/);
        assert.match(privacyCopy, /guided navigation/);
        assert.match(privacyCopy, /phone-started free drive/);
        assert.match(privacyCopy, /Android Auto or CarPlay/);
        assert.match(privacyCopy, /retains “Not there” reports indefinitely/);
        assert.match(
            privacyCopy,
            /no account ID or persistent reporter identifier/,
        );
        assert.match(
            privacyCopy,
            /Parked-only automotive connections are not saved/,
        );
        assert.doesNotMatch(
            privacyCopy,
            /explicit DAF drives only|explicit guided or user-started free drive/,
        );

        assert.match(privacyCopy, /GraphHopper/);
        assert.match(privacyCopy, /encrypted push token/);
        assert.match(privacyCopy, /separate device record/);
    });

    test('copy the landing-page FAQs and support details exactly', () => {
        assert.deepEqual(faqItems, getWebsiteArray('Landing.vue', 'faqItems'));
        assert.match(
            faqItems.find((item) => item.question.includes('store my trips'))
                .answer,
            /same app installation/,
        );
        assert.deepEqual(
            contributePage.summary,
            getWebsiteArray('Help.vue', 'fundingUses'),
        );
        assert.equal(
            contributePage.donationUrl,
            'https://buymeacoffee.com/driversagainstflock',
        );
    });

    test('registers a dedicated native route for every website page', () => {
        const rootLayoutSource = readFileSync(
            new URL('../../../app/_layout.js', import.meta.url),
            'utf8',
        );

        ['faqs', 'contribute-to-daf', 'privacy-policy', 'terms-of-use'].forEach(
            (routeName) => {
                assert.match(
                    rootLayoutSource,
                    new RegExp(`name="${routeName}"`),
                );
            },
        );
    });
});
