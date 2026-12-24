import product from '@shared/mobile-app/product';
const pricingQuestion = {
    question: `Is ${product.name} really free?`,
    answer: 'Yes — completely. No subscription, no paywall, no account to create, and no ads anywhere. The map and routing stay free for everyone. Running it does cost money, so if you want to chip in there’s a Buy Me a Coffee on our Contribute page, but it’s never required.',
};

const trackingQuestion = {
    question: 'Do you track me or store my trips?',
    answer: 'Your trip history stays on your phone. Our servers process searches and routes to give you directions. A random token lets us recognize requests from the same app installation so we can limit usage and investigate errors. You can use the map without giving us your name or email address.',
};

const questions = [
    pricingQuestion,
    {
        question: 'Where does the camera data come from?',
        answer: 'Every reader location is sourced from OpenStreetMap, the open, community-maintained map of the world. Contributors tag license-plate readers and roadside cameras they spot, and we sync those tags around the clock. It’s all public data — nothing scraped, nothing private.',
    },
    trackingQuestion,
    {
        question: 'What kinds of cameras does it show?',
        answer: 'Primarily automated license-plate readers (ALPRs) — the pole- and trailer-mounted units that photograph every passing plate — plus other fixed roadside surveillance cameras tagged in OpenStreetMap. We focus on the devices that quietly build a record of your movements.',
    },
    {
        question: 'Is it legal to use?',
        answer: `Yes. You’re looking at public information about devices on public roads and choosing your own route, which you’re free to do. ${product.name} doesn’t hide your plate or interfere with any camera — it just shows you where they are so you can decide how to drive.`,
    },
    {
        question: 'A camera is missing or in the wrong spot — how do I fix it?',
        answer: 'You can add, correct, or remove a camera from the mobile app. On the map, tap “Edit the map,” sign in with OpenStreetMap, and choose “Start editing.” Add a missing camera or tap an existing one to move it, update its details, or remove it. Review and publish your changes to OpenStreetMap. You can also edit the map directly on OpenStreetMap.',
    },
];

export const faqItems =
    product.slug === 'navigator'
        ? [pricingQuestion, trackingQuestion]
        : questions;

export const contributePage = {
    badgeLabels: ['Community-run', 'No ads, ever', 'Open data'],
    donationUrl: 'https://buymeacoffee.com/driversagainstflock',
    intro: `${product.name} is community-run, ad-free, and stubbornly free to use. The bills are real, though — here’s how you can keep the map running.`,
    label: 'Pitch in',
    summary: [
        {
            icon: 'layers',
            title: 'Servers & map tiles',
            body: 'Every map you pan loads tiles we pay for. Coffees keep them loading fast.',
        },
        product.slug === 'navigator'
            ? {
                  icon: 'navigation',
                  title: 'Directions',
                  body: 'We run GraphHopper to calculate routes and alternatives.',
              }
            : {
                  icon: 'map-pin',
                  title: 'Fresh camera data',
                  body: 'We sync new ALPR locations from OpenStreetMap around the clock.',
              },
        {
            icon: 'shield-check',
            title: 'No ads, no trackers',
            body: "We'll never sell your trips or run ads. Donations are what keep that promise.",
        },
    ],
    title:
        product.slug === 'navigator'
            ? 'Help keep Navigator running'
            : 'Help keep the creepy boxes on the map',
};
