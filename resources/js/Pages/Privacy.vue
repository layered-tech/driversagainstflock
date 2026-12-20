<template>
    <div
        class="flex min-h-full flex-col bg-daf-surface-page text-daf-text-primary"
    >
        <DafSiteHead />

        <DafSiteHeader
            :links="headerLinks"
            cta-href="/map"
            cta-label="Open Full Map"
            home-href="/"
        />

        <main>
            <section class="border-b border-daf-border">
                <div
                    class="mx-auto max-w-[var(--width-wide)] px-6 py-14 lg:py-[72px]"
                >
                    <Link
                        class="mb-6 inline-flex items-center gap-2 text-daf-body-sm font-semibold text-daf-text-secondary no-underline hover:text-daf-text-primary"
                        href="/"
                    >
                        <DafIcon name="chevron-left" size="16" stroke="2.2" />
                        Back to home
                    </Link>

                    <div
                        class="mb-4 font-mono text-daf-label font-bold uppercase tracking-[var(--ls-label)] text-daf-text-brand"
                    >
                        Legal
                    </div>
                    <h1
                        class="m-0 text-balance font-display text-daf-display-lg font-bold tracking-[var(--ls-display)] text-daf-text-primary"
                    >
                        Privacy Policy
                    </h1>
                    <p
                        class="mb-0 mt-[18px] max-w-[60ch] text-daf-body-lg text-daf-text-secondary"
                    >
                        We built Drivers Against Flock because tracking drivers
                        is wrong. It would be hypocritical to turn around and
                        track you. This page explains, in plain language,
                        exactly what that means.
                    </p>
                    <div class="mt-5 flex flex-wrap gap-2">
                        <DafBadge tone="ghost">
                            Last updated {{ lastUpdated }}
                        </DafBadge>
                        <DafBadge tone="ghost">Location optional</DafBadge>
                        <DafBadge tone="ghost">No ads, ever</DafBadge>
                    </div>
                </div>
            </section>

            <section class="border-b border-daf-border">
                <div class="mx-auto max-w-[var(--width-wide)] px-6 py-14">
                    <div
                        class="mb-5 font-mono text-daf-label font-bold uppercase tracking-[var(--ls-label)] text-daf-text-tertiary"
                    >
                        The short version
                    </div>
                    <div class="grid gap-5 md:grid-cols-3">
                        <DafCard
                            v-for="item in tldr"
                            :key="item.title"
                            :padded="false"
                            class="p-6"
                        >
                            <span
                                class="mb-3.5 flex size-[42px] items-center justify-center rounded-dafMd bg-[var(--brand-soft)] text-daf-text-brand"
                            >
                                <DafIcon name="check" size="20" stroke="2.4" />
                            </span>
                            <h2
                                class="m-0 mb-1.5 font-display text-daf-h3 font-semibold tracking-[var(--ls-heading)] text-daf-text-primary"
                            >
                                {{ item.title }}
                            </h2>
                            <p
                                class="m-0 text-daf-body text-daf-text-secondary"
                            >
                                {{ item.body }}
                            </p>
                        </DafCard>
                    </div>
                </div>
            </section>

            <section>
                <div
                    class="mx-auto grid max-w-[var(--width-wide)] gap-12 px-6 py-16 lg:grid-cols-[240px_1fr] lg:gap-14 lg:py-[88px]"
                >
                    <nav
                        class="hidden flex-col gap-0.5 self-start lg:sticky lg:top-24 lg:flex"
                        aria-label="Privacy policy sections"
                    >
                        <div
                            class="mb-3 font-mono text-daf-label font-bold uppercase tracking-[var(--ls-label)] text-daf-text-tertiary"
                        >
                            On this page
                        </div>
                        <a
                            v-for="section in privacySections"
                            :key="section.id"
                            class="py-1.5 text-daf-body-sm leading-[1.4] text-daf-text-secondary no-underline hover:text-daf-text-primary"
                            :href="`#${section.id}`"
                        >
                            {{ section.title }}
                        </a>
                    </nav>

                    <div class="min-w-0">
                        <section
                            v-for="section in privacySections"
                            :id="section.id"
                            :key="section.id"
                            class="mb-11 scroll-mt-24 border-b border-daf-border pb-11"
                        >
                            <h2
                                class="m-0 mb-[18px] font-display text-daf-h2 font-bold tracking-[var(--ls-heading)] text-daf-text-primary"
                            >
                                {{ section.title }}
                            </h2>

                            <template
                                v-for="(block, index) in section.blocks"
                                :key="`${section.id}-${index}`"
                            >
                                <h3
                                    v-if="block.type === 'heading'"
                                    class="mb-2.5 mt-5 font-display text-daf-h3 font-semibold tracking-[var(--ls-heading)] text-daf-text-primary"
                                >
                                    {{ block.text }}
                                </h3>
                                <p
                                    v-else-if="block.type === 'paragraph'"
                                    class="mb-3.5 mt-0 text-daf-body text-daf-text-secondary"
                                >
                                    {{ block.text }}
                                </p>
                                <ul
                                    v-else-if="block.type === 'list'"
                                    class="mb-3.5 mt-0 flex list-disc flex-col gap-2 pl-6 text-daf-body text-daf-text-secondary"
                                >
                                    <li v-for="item in block.items" :key="item">
                                        {{ item }}
                                    </li>
                                </ul>
                            </template>
                        </section>

                        <DafCard
                            id="contact"
                            :padded="false"
                            class="scroll-mt-24 p-6 sm:p-8"
                        >
                            <h2
                                class="m-0 mb-2.5 font-display text-daf-h3 font-bold tracking-[var(--ls-heading)] text-daf-text-primary"
                            >
                                Questions?
                            </h2>
                            <p
                                class="mb-2 mt-0 text-daf-body text-daf-text-secondary"
                            >
                                If anything here is unclear, or you want to
                                request deletion of account information, reach
                                us at
                                <a
                                    class="text-daf-text-brand no-underline hover:underline"
                                    href="mailto:support@driversagainstflock.com"
                                >
                                    support@driversagainstflock.com</a
                                >.
                            </p>
                            <p
                                class="m-0 text-daf-body-sm text-daf-text-tertiary"
                            >
                                Drivers Against Flock is operated by
                                LayeredTech, LLC.
                            </p>
                        </DafCard>
                    </div>
                </div>
            </section>
        </main>

        <DafSiteFooter :links="footerLinks" />
    </div>
</template>

<script setup>
import DafBadge from '@/Components/Daf/DafBadge.vue';
import DafCard from '@/Components/Daf/DafCard.vue';
import DafIcon from '@/Components/Daf/DafIcon.vue';
import DafSiteFooter from '@/Components/Daf/DafSiteFooter.vue';
import DafSiteHead from '@/Components/Daf/DafSiteHead.vue';
import DafSiteHeader from '@/Components/Daf/DafSiteHeader.vue';
import { Link } from '@inertiajs/vue3';

defineProps({
    canLogin: Boolean,
    canRegister: Boolean,
    user: {
        type: Object,
        default: () => null,
    },
});

const lastUpdated = 'December 2026';

const headerLinks = [
    { label: 'John Doe', href: '/#johndoe' },
    { label: 'How it works', href: '/#how' },
    { label: 'Android Auto', href: '/#android-auto' },
    { label: 'Apps', href: '/#apps' },
    { label: 'FAQ', href: '/#faq' },
    { label: 'Hotlist', href: '/hotlist' },
    { label: 'Contribute', href: '/help' },
];

const footerLinks = [
    { label: 'How it works', href: '/#how' },
    { label: 'Full map', href: '/map' },
    { label: 'Apps', href: '/#apps' },
    { label: 'FAQ', href: '/#faq' },
    { label: 'Help', href: '/help' },
];

const tldr = [
    {
        title: 'Location is optional',
        body: 'The app works with or without it. Exposure tracking runs during guided navigation, a phone-started free drive, and while Android Auto or CarPlay is connected and the vehicle is moving. Scorecard history stays on your device. If you tap “Not there” after an ALPR confirmation, that report is sent to DAF.',
    },
    {
        title: 'We don’t sell or advertise',
        body: 'No selling personal data, no advertisers, no advertising profiles. Ever.',
    },
    {
        title: 'Sign-in is optional',
        body: 'Use OpenStreetMap OAuth if you want — we never see your password, only the basics you allow.',
    },
];

const privacySections = [
    {
        id: 'overview',
        title: 'Overview',
        blocks: [
            {
                type: 'paragraph',
                text: 'Drivers Against Flock ("DAF," "we," "us") is a privacy-focused navigation app operated by LayeredTech, LLC. It is designed to collect only the information needed to provide app features.',
            },
            {
                type: 'paragraph',
                text: 'The app helps you search for places, view maps, get directions, and choose routes with privacy in mind. DAF works with or without location access — granting it can improve features like showing your current position, searching nearby, and routing from where you are, but the app stays usable if you deny it.',
            },
            {
                type: 'paragraph',
                text: 'We do not sell personal information. We do not use it for advertising. We do not build advertising profiles about users.',
            },
        ],
    },
    {
        id: 'info-we-collect',
        title: 'Information we collect and use',
        blocks: [
            { type: 'heading', text: 'Location information' },
            {
                type: 'paragraph',
                text: 'DAF may request access to your device’s location. If you grant it, your location may be used to provide app features such as:',
            },
            {
                type: 'list',
                items: [
                    'Showing your current location on the map',
                    'Searching for nearby places',
                    'Calculating routes and directions',
                    'Supporting navigation features',
                ],
            },
            {
                type: 'paragraph',
                text: 'DAF does not store a raw GPS trail, trip origin or destination, or route geometry in the Scorecard. During guided navigation, a phone-started free drive, or route-free driving while Android Auto or CarPlay is connected, the optional Scorecard records only sparse camera-crossing events, avoided public camera nodes, and trip totals. Parked-only automotive connections are not saved. Scorecard details are encrypted on your device, expire after 30 days, and are never sent to DAF, analytics, diagnostics, or a scorecard sync service. A separately submitted “Not there” report is described below. When location is needed for another feature you request, it may be sent to the service required to complete that request — for example, search information may go to Google Places, map requests may go to Mapbox, locality lookups may go to OpenStreetMap services, police-alert lookups may go to OpenWebNinja, and origin, destination, or route information may go to OpenRouteService.',
            },
            {
                type: 'paragraph',
                text: 'You can deny location access and still use the app, and you can revoke it at any time through your device settings.',
            },
            { type: 'heading', text: 'ALPR confirmations and reports' },
            {
                type: 'paragraph',
                text: 'While Android Auto or CarPlay is connected, the mobile app may ask whether an ALPR camera you just passed is still there. Dismissing the prompt sends no report. If you choose “Not there,” the app sends DAF the OpenStreetMap camera node ID, the platform, when the camera was passed and reported, and any available camera version, coordinates, and street label. A random key lets the app retry the same report without creating duplicates. Reports contain no account ID or persistent reporter identifier. The request IP address is used for rate limiting but is not stored as a report field.',
            },
            {
                type: 'paragraph',
                text: 'DAF retains “Not there” reports indefinitely for private moderation and map-data review. Reports are unverified and do not automatically change the public map. If you are offline, a report may remain encrypted on your device while the app retries delivery.',
            },
            { type: 'heading', text: 'On-device Scorecard' },
            {
                type: 'paragraph',
                text: 'Scorecard recording is on by default during guided navigation, a phone-started free drive, and route-free driving while Android Auto or CarPlay is connected and the vehicle is moving. Parked-only automotive connections are not saved. Camera crossings are matched on your phone against public camera coordinates. Every locally detected crossing reduces the privacy score; direction metadata changes only whether the timeline labels it confirmed or possible. Scores, levels, badges, trip history, and exposure events are not associated with an account and have no leaderboard or cloud sync.',
            },
            {
                type: 'paragraph',
                text: 'The app keeps non-geographic lifetime totals, XP, and badge unlocks until you delete them. You can pause Scorecard recording or delete all encrypted Scorecard data at any time from the Scorecard screen.',
            },
            { type: 'heading', text: 'Search and routing information' },
            {
                type: 'paragraph',
                text: 'When you search for a place, enter a destination, or request directions, the app may process that information to provide the feature. This can include search terms, manually entered locations, your current location (if enabled), route start and end points, and routing preferences.',
            },
            { type: 'heading', text: 'Mobile app installation' },
            {
                type: 'paragraph',
                text: 'On first launch, the app creates a random token and saves it in encrypted storage on your phone. Our server stores a hash of the token and creates a user record for this installation. The record includes a generated ID and name, the app, the platform (iOS or Android), and the last time the token was used. You do not need to provide a name, email address, or password.',
            },
            {
                type: 'paragraph',
                text: 'We use this ID to recognize requests from the same installation, apply usage limits, and troubleshoot services such as search and directions. We keep it separate from your OpenStreetMap account, My Areas, and “Not there” reports. We keep daily request and error counts for each installation and service for up to 90 days. These counts exclude IP addresses, locations, search terms, and routes. We delete the installation record and its token hash after 90 days of inactivity.',
            },
            { type: 'heading', text: 'OpenStreetMap account information' },
            {
                type: 'paragraph',
                text: 'DAF lets you sign in using the OpenStreetMap.org OAuth provider. If you choose to, we may receive limited account information from OpenStreetMap — your display name, email address, and OpenStreetMap user ID — which we use to identify your account and support connected features. DAF never receives or stores your OpenStreetMap password.',
            },
        ],
    },
    {
        id: 'third-party',
        title: 'Third-party services',
        blocks: [
            {
                type: 'paragraph',
                text: 'DAF uses the following third-party services to provide app features, depending on the feature you use and the app configuration:',
            },
            {
                type: 'list',
                items: [
                    'Google Places API (Google Maps Platform) — for autocomplete, text search, and place details. Search input, optional location bias or origin, and place identifiers may be sent with these requests. Autocomplete and its matching place-details request use a random client-generated session token for billing; DAF does not derive that token from your IP address or account ID.',
                    'Mapbox — for map rendering, map styles, map tiles, and optional traffic layers.',
                    'HEIGIT OpenRouteService — for directions and route calculation. Route origins, destinations, and route options may be sent with these requests.',
                    'OpenStreetMap Nominatim — for locality and ZIP-code geocoding and boundary lookups.',
                    'OpenStreetMap Overpass API — for nearby road, place, and speed-limit data used by map features.',
                    'OpenStreetMap.org API and OAuth — for optional account sign-in, authorized map edits, and OpenStreetMap data access.',
                    'OpenWebNinja Waze API — for nearby police-alert and traffic-incident data when that feature is enabled.',
                    'Laravel Nightwatch — for service monitoring. Sampled requests can be linked by installation ID and generated name. We redact IP addresses and authorization headers and omit request bodies and query strings from these records.',
                    'Firebase Analytics — for mobile-app usage analytics when enabled. The current app reports usage across all screens, including Scorecard, with sanitized event metadata and a signed-in account identifier. Search terms, place identifiers, precise coordinate fields, and local Scorecard records are redacted from app-provided event data.',
                    'Firebase Crashlytics — for crash, error, and network monitoring when configured and enabled. Diagnostics cover all app screens. App-provided reports redact credentials, email addresses, precise coordinate fields, and private Scorecard route identifiers; local Scorecard records are not attached to reports.',
                ],
            },
            {
                type: 'paragraph',
                text: 'When you use a feature that depends on one of these services, the information needed to complete your request may be sent to the relevant service. Those providers may process information under their own privacy policies and terms.',
            },
        ],
    },
    {
        id: 'no-sell',
        title: 'Not sold, not for advertising',
        blocks: [
            {
                type: 'list',
                items: [
                    'DAF does not sell personal information.',
                    'DAF does not share personal information with advertisers.',
                    'DAF does not use your location, search, routing, or account information to build advertising profiles.',
                ],
            },
        ],
    },
    {
        id: 'how-we-use',
        title: 'How we use information',
        blocks: [
            {
                type: 'paragraph',
                text: 'We use information only to provide, maintain, and improve app functionality, including:',
            },
            {
                type: 'list',
                items: [
                    'Displaying maps and searching for places',
                    'Providing directions and supporting navigation',
                    'Showing route options',
                    'Authenticating users who choose to sign in with OpenStreetMap',
                    'Understanding app usage through Firebase Analytics when enabled',
                    'Maintaining app security and reliability',
                ],
            },
        ],
    },
    {
        id: 'sharing',
        title: 'How information is shared',
        blocks: [
            {
                type: 'paragraph',
                text: 'DAF shares information with the third-party services listed above only as needed for the feature you request or for configured analytics, crash, and network monitoring. For example, place searches may use Google Places, maps may use Mapbox, directions may use HEIGIT OpenRouteService, locality and road lookups may use OpenStreetMap services, police-alert lookups may use OpenWebNinja, analytics may use Firebase, and diagnostics may use Firebase Crashlytics and Laravel Nightwatch.',
            },
            {
                type: 'paragraph',
                text: 'We may also disclose information if required by law or legal process, or to protect the rights, safety, and security of DAF, LayeredTech, LLC, our users, or others.',
            },
        ],
    },
    {
        id: 'retention',
        title: 'Data retention',
        blocks: [
            {
                type: 'paragraph',
                text: 'DAF does not store your Scorecard history on its servers. The native mobile app may retain recent destinations, favorites, Home and Work locations, place details, and the current route on your device to support app features. Native mobile cache entries are stored through the operating system secure-storage facility; recent places are limited, place details expire after seven days, and the active route snapshot expires after twelve hours. Favorites and Home or Work locations remain until you remove them or clear app data.',
            },
            {
                type: 'paragraph',
                text: 'On native iOS and Android, Scorecard details are encrypted through the operating system secure-storage facility and limited to 30 days. They include timestamps and public camera coordinates for confirmed or possible crossings and avoided cameras, plus trip duration, distance, detour fuel estimates, and the trip-starting state used for the price calculation. Raw GPS samples, origins, destinations, driven route geometry, and plate or vehicle data are not stored in the Scorecard. Lifetime non-geographic totals, XP, and badge unlocks remain until you delete Scorecard history. The web app does not use a plaintext Scorecard fallback.',
            },
            {
                type: 'paragraph',
                text: 'Backend requests and diagnostic events may also be processed by DAF and the configured providers above for operating, securing, and troubleshooting the service. If you sign in with OpenStreetMap, we may retain your display name, email address, and OpenStreetMap user ID for as long as needed to support your account or app features.',
            },
            {
                type: 'paragraph',
                text: 'If you want your account information deleted, contact us at support@driversagainstflock.com.',
            },
        ],
    },
    {
        id: 'your-choices',
        title: 'Your choices',
        blocks: [
            {
                type: 'paragraph',
                text: 'You control whether DAF can access your location. You can:',
            },
            {
                type: 'list',
                items: [
                    'Deny location access when prompted',
                    'Use the app without location access',
                    'Enter locations manually instead of using your current location',
                    'Revoke location access through your device settings',
                    'Pause on-device Scorecard recording',
                    'Delete encrypted Scorecard history, lifetime XP, and badges from the Scorecard screen',
                    'Choose whether to sign in with OpenStreetMap',
                    'Request deletion of account information associated with your OpenStreetMap login',
                ],
            },
        ],
    },
    {
        id: 'osm-signin',
        title: 'OpenStreetMap sign-in',
        blocks: [
            {
                type: 'paragraph',
                text: 'DAF uses OpenStreetMap OAuth for optional account sign-in. OAuth lets you sign in with your OpenStreetMap account without giving DAF your OpenStreetMap password.',
            },
            {
                type: 'paragraph',
                text: 'If you use OpenStreetMap sign-in, OpenStreetMap may provide us with your display name, email address, and OpenStreetMap user ID.',
            },
        ],
    },
    {
        id: 'security',
        title: 'Security',
        blocks: [
            {
                type: 'paragraph',
                text: 'We use reasonable technical and organizational measures to protect the information we process. No system can be guaranteed completely secure, but DAF is designed to limit collection. Scorecard data is minimized, encrypted on the native device, excluded from telemetry and server sync, and automatically stripped of geographic detail after 30 days.',
            },
        ],
    },
    {
        id: 'children',
        title: 'Children’s privacy',
        blocks: [
            {
                type: 'paragraph',
                text: 'DAF is not intended for children under 13. We do not knowingly collect personal information from children under 13. If you believe a child has provided us personal information, contact us and we will take appropriate steps to delete it.',
            },
        ],
    },
    {
        id: 'changes',
        title: 'Changes to this policy',
        blocks: [
            {
                type: 'paragraph',
                text: 'We may update this Privacy Policy from time to time. If we make material changes, we will update the "Last updated" date above and may provide additional notice in the app or on our website.',
            },
        ],
    },
];
</script>
