export const terms = (name) => ({
    badgeLabels: [
        'Effective December 23, 2026',
        'Ages 13+',
        'Drive safely & legally',
    ],
    contactHeading: 'Questions about these Terms?',
    contactText: 'If anything here is unclear, reach us at',
    intro: `These Terms are an agreement between you and LayeredTech, LLC. They cover ${name}. By using the service, you agree to these Terms.`,
    label: 'Legal',
    safetyNotice:
        'Drive safely and legally. Use your own judgment even when following directions.',
    sharePath: '/terms-of-use',
    showIntro: false,
    showSummary: false,
    tableOfContentsInitiallyOpen: true,
    sections: [
        {
            id: 'about',
            title: 'About the Services',
            blocks: [
                {
                    type: 'paragraph',
                    text: `These Terms of Use govern your access to ${name}, including its mobile app, website, maps, place search, routing tools, APIs and related services (the “Services”). LayeredTech, LLC (“we” or “us”) operates the Services. By using a Service you agree to these Terms. If you disagree, do not use the Services.`,
                },
                {
                    type: 'paragraph',
                    text: `We share mapping and routing infrastructure across our apps. These Terms apply to your use of ${name}.`,
                },
            ],
        },
        {
            id: 'eligibility',
            title: 'Eligibility',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'You must be at least 13 years old to use the app.',
                },
                {
                    type: 'paragraph',
                    text: 'By using the app, you confirm that you are old enough to use it and that your use of the app is legal in your location.',
                },
            ],
        },
        {
            id: 'safe-legal',
            title: 'Safe and legal use',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'You are responsible for using the app safely and legally. Do not use the app in a way that distracts you while driving. Always obey traffic laws, road signs, posted speed limits, law enforcement instructions, and real-world road conditions.',
                },
                {
                    type: 'paragraph',
                    text: 'The app is not a substitute for your own judgment. Routes, alerts, map markers, directions, and other information may be incomplete, outdated, inaccurate, or unavailable.',
                },
                {
                    type: 'paragraph',
                    text: 'You agree not to use the app to:',
                },
                {
                    type: 'list',
                    items: [
                        'Violate any law or regulation',
                        'Interfere with public safety or emergency services',
                        'Harass, threaten, stalk, or harm any person',
                        'Damage, tamper with, or interfere with property or infrastructure',
                        'Scrape, copy, or misuse app data without permission',
                        'Reverse engineer, exploit, overload, or disrupt the app or related services',
                        'Use the app for unlawful surveillance, evasion, or other illegal activity',
                    ],
                },
            ],
        },
        {
            id: 'navigation',
            title: 'Navigation and routing disclaimer',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'The app may provide directions, routing options, estimated travel times, and route comparisons.',
                },
                {
                    type: 'paragraph',
                    text: 'Routes may be incorrect, unsafe, unavailable, or unsuitable for your vehicle or situation. Roads may be closed, restricted, private, dangerous, or otherwise inappropriate. You are solely responsible for deciding whether to follow any route or instruction.',
                },
                {
                    type: 'paragraph',
                    text: 'The app does not guarantee that any route is safe, legal, private, accurate, or suitable for your needs.',
                },
            ],
        },
        {
            id: 'marker-data',
            title: 'Drivers Against Flock — Surveillance device and marker data',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'Drivers Against Flock may display known or reported ALPR cameras, surveillance devices, or similar markers.',
                },
                {
                    type: 'paragraph',
                    text: 'This data may be incomplete, inaccurate, outdated, duplicated, or based on third-party or community-sourced information. A missing marker does not mean a location is free from surveillance. A displayed marker does not guarantee that a device is active, operational, lawful, or accurately classified.',
                },
                {
                    type: 'paragraph',
                    text: 'Drivers Against Flock does not guarantee the accuracy, completeness, or availability of any marker data.',
                },
                {
                    type: 'paragraph',
                    text: 'Camera avoidance and Scorecard use available map data and estimates. No route is guaranteed to be free of surveillance. A score cannot tell you whether anyone recorded your vehicle.',
                },
            ],
            app: 'driversagainstflock',
        },
        {
            app: 'navigator',
            id: 'navigator-routing',
            title: 'Navigator — route selection',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'Navigator compares driving routes using estimates such as distance and travel time. A suggested route may change during your trip. Check signs, restrictions and road conditions before following it.',
                },
            ],
        },
        {
            id: 'location',
            title: 'Location features',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'The app may request access to your device location to support features such as map positioning, nearby search, routing, and navigation.',
                },
                {
                    type: 'paragraph',
                    text: 'Location access is optional. The app can still be used without granting location access, though some features may be less convenient or may require manual input.',
                },
                {
                    type: 'paragraph',
                    text: 'Use of location-related features is also governed by our Privacy Policy.',
                },
            ],
        },
        {
            id: 'osm-login',
            title: 'Drivers Against Flock — OpenStreetMap login',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'Drivers Against Flock may allow you to sign in using OpenStreetMap.org through OAuth.',
                },
                {
                    type: 'paragraph',
                    text: "If you choose to sign in, you are responsible for maintaining access to your OpenStreetMap account and complying with OpenStreetMap's own terms and policies.",
                },
                {
                    type: 'paragraph',
                    text: 'Drivers Against Flock is not responsible for OpenStreetMap, its availability, its account system, or any changes to its service.',
                },
            ],
            app: 'driversagainstflock',
        },
        {
            id: 'third-party',
            title: 'Third-party services',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'The app may rely on third-party services for maps, routing, directions, place search, authentication, hosting, infrastructure, or other app functionality.',
                },
                {
                    type: 'paragraph',
                    text: 'These services may have their own terms, privacy policies, rate limits, restrictions, data practices, and availability. LayeredTech, LLC is not responsible for third-party services, data, outages, errors, or changes.',
                },
            ],
        },
        {
            id: 'contributions',
            title: 'Drivers Against Flock — User contributions and reports',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'Drivers Against Flock may allow users to submit, edit, report, or suggest map data, marker locations, corrections, or other content.',
                },
                {
                    type: 'paragraph',
                    text: 'If you submit content, you represent that you have the right to submit it and that it is accurate to the best of your knowledge.',
                },
                {
                    type: 'paragraph',
                    text: 'You retain your rights in your submissions. You grant LayeredTech, LLC a non-exclusive, worldwide, royalty-free license to use, reproduce, modify, display, distribute and incorporate your submissions to operate and improve the Services, including shared map data used by our other apps. This license is subject to our Privacy Policy and applicable third-party licenses. Private reports remain for moderation and map review. Edits published to OpenStreetMap are governed by its contributor terms.',
                },
                {
                    type: 'paragraph',
                    text: 'Do not submit content that is unlawful, misleading, defamatory, invasive of privacy, threatening, abusive, spam, or otherwise harmful. We may review, edit, reject, or remove submitted content at our discretion.',
                },
            ],
            app: 'driversagainstflock',
        },
        {
            id: 'availability',
            title: 'App availability',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'The app may change, suspend, discontinue, limit, or remove any feature at any time.',
                },
                {
                    type: 'paragraph',
                    text: 'We do not guarantee that the app will always be available, uninterrupted, secure, accurate, or error-free.',
                },
            ],
        },
        {
            id: 'ip',
            title: 'Intellectual property',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'The app, including its name, branding, design, software, interface, features, and original content, is owned by LayeredTech, LLC or its licensors.',
                },
                {
                    type: 'paragraph',
                    text: 'You may not copy, modify, distribute, sell, lease, reverse engineer, or create derivative works from the app except as allowed by law or with written permission.',
                },
                {
                    type: 'paragraph',
                    text: 'Third-party map data, routing data, place data, and other third-party content may be subject to separate rights and licenses.',
                },
            ],
        },
        {
            id: 'feedback',
            title: 'Feedback',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'If you send us feedback, ideas, suggestions, bug reports, or feature requests, you allow us to use them without restriction or compensation to you.',
                },
            ],
        },
        {
            id: 'no-warranties',
            title: 'No warranties',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'The app is provided "as is" and "as available."',
                },
                {
                    type: 'paragraph',
                    text: 'To the fullest extent permitted by law, we disclaim all warranties, whether express, implied, or statutory, including warranties of accuracy, reliability, availability, merchantability, fitness for a particular purpose, non-infringement, and safety.',
                },
                {
                    type: 'paragraph',
                    text: 'We do not warrant that the app will meet your needs, operate without interruption, be error-free, or provide accurate routes, marker data, map data, place data, or navigation information.',
                },
            ],
        },
        {
            id: 'liability',
            title: 'Limitation of liability',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'To the fullest extent permitted by law, LayeredTech, LLC and its owners, developers, contributors, affiliates, service providers, and licensors will not be liable for any indirect, incidental, special, consequential, exemplary, or punitive damages, or for any loss of profits, data, goodwill, use, or other intangible losses. This includes damages resulting from:',
                },
                {
                    type: 'list',
                    items: [
                        'Your use of or inability to use the app',
                        'Navigation decisions or driving behavior',
                        'Inaccurate, missing, or outdated map, route, place, or marker data',
                        'Third-party services or outages',
                        'Unauthorized access, bugs, errors, or interruptions',
                        'Any conduct or content of other users or third parties',
                    ],
                },
                {
                    type: 'paragraph',
                    text: 'To the fullest extent permitted by law, our total liability for any claim related to the app will not exceed the greater of $100 or the amount you paid to use the app in the 12 months before the claim.',
                },
            ],
        },
        {
            id: 'indemnification',
            title: 'Indemnification',
            blocks: [
                {
                    type: 'paragraph',
                    text: "You agree to defend, indemnify, and hold harmless LayeredTech, LLC and its owners, developers, contributors, affiliates, service providers, and licensors from any claims, damages, losses, liabilities, costs, and expenses, including reasonable attorneys' fees, arising from:",
                },
                {
                    type: 'list',
                    items: [
                        'Your use of the app',
                        'Your violation of these Terms',
                        'Your violation of any law or regulation',
                        'Your submitted content',
                        'Your misuse of app data or third-party services',
                    ],
                },
            ],
        },
        {
            id: 'termination',
            title: 'Termination',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'We may suspend or terminate your access to the app at any time if we believe you violated these Terms, created risk, caused harm, or misused the app. You may stop using the app at any time.',
                },
                {
                    type: 'paragraph',
                    text: 'Sections that by their nature should survive termination will continue to apply, including intellectual property, disclaimers, limitation of liability, indemnification, and dispute provisions.',
                },
            ],
        },
        {
            id: 'changes',
            title: 'Changes to these Terms',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'We may update these Terms from time to time. If we make changes, we will update the effective date above. Continued use of the app after the updated Terms become effective means you accept the updated Terms.',
                },
            ],
        },
        {
            id: 'governing-law',
            title: 'Governing law',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'These Terms are governed by the laws of the State of Delaware, without regard to conflict of law principles.',
                },
                {
                    type: 'paragraph',
                    text: 'Any disputes related to these Terms or the app will be handled in the courts located in Delaware, unless applicable law requires otherwise.',
                },
            ],
        },
    ],
    summary: [
        {
            title: 'Drive safely and legally',
            body: 'Follow signs, traffic laws and actual road conditions. You decide whether to follow a route.',
        },
        {
            title: 'Routes are estimates',
            body: 'Maps and directions can be incomplete, inaccurate or out of date.',
        },
        {
            title: 'Location is optional',
            body: 'Enter locations manually if you prefer to keep location access off.',
        },
    ],
    title: 'Terms of Use',
});
