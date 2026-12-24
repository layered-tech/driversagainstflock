export const privacy = (name) => ({
    badgeLabels: [
        'Last updated December 23, 2026',
        'Location optional',
        'No ads, ever',
    ],
    contactHeading: 'Questions?',
    contactText:
        'For privacy questions or to request deletion of installation or account information, contact',
    intro: `LayeredTech, LLC operates ${name}. This policy explains what the app keeps on your device, what reaches our servers and when we use other providers.`,
    label: 'Legal',
    sharePath: '/privacy-policy',
    sections: [
        {
            id: 'overview',
            title: 'Overview',
            blocks: [
                {
                    type: 'paragraph',
                    text: `This policy covers ${name}, its website and related services. “We” means LayeredTech, LLC.`,
                },
                {
                    type: 'paragraph',
                    text: 'We do not sell personal information, use it for ads or build advertising profiles.',
                },
            ],
        },
        {
            id: 'shared-infrastructure',
            title: 'Shared infrastructure and separate installations',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'The app shares servers with our other apps for search, maps, routing, usage limits, security and troubleshooting. We can compare service activity and error counts across apps. Installing another LayeredTech app does not automatically combine your saved places or navigation history.',
                },
                {
                    type: 'paragraph',
                    text: 'On first launch, the app creates a random token and saves it in encrypted storage on your phone. Our server stores a hash of the token and creates a user record for this installation. The record includes a generated ID and name, the app, the platform (iOS or Android), and the last time the token was used. You do not need to provide a name, email address, or password.',
                },
                {
                    type: 'paragraph',
                    text: 'The app uses its own installation ID to recognize requests, enforce limits and diagnose problems. We keep daily request and error counts per installation and service for up to 90 days. These counts exclude IP addresses, locations, search terms and routes. We delete the installation record and token hash after 90 days of inactivity.',
                },
            ],
        },
        {
            id: 'info-we-collect',
            title: 'Information we collect and use',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'If you allow location access, the app uses your location to show your position, search nearby, calculate routes and provide guidance. During active navigation or connected driving with Android Auto or CarPlay, location updates may continue in the background while the phone screen is off.',
                },
                {
                    type: 'paragraph',
                    text: 'When you search for a place, enter a destination, or request directions, the app may process that information to provide the feature. This can include search terms, manually entered locations, your current location (if enabled), route start and end points, and routing preferences.',
                },
                {
                    type: 'paragraph',
                    text: 'Our servers process route points and preferences using GraphHopper. If that service fails, we may send the route request to HeiGIT’s OpenRouteService. Map, search and optional alert requests may also send locations to the providers listed below.',
                },
            ],
        },
        {
            id: 'navigator-routing',
            app: 'navigator',
            title: 'Navigator — route comparisons',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'Navigator uses the start, stops, destination and routing preferences you provide to compare driving options and recalculate directions. You can use it without signing in.',
                },
            ],
        },
        {
            id: 'daf-features',
            app: 'driversagainstflock',
            title: 'Drivers Against Flock (DAF) — driving and reports',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'DAF keeps the installation ID separate from your OpenStreetMap login, My Areas and “Not there” reports.',
                },
                {
                    type: 'heading',
                    text: 'ALPR confirmations and reports',
                },
                {
                    type: 'paragraph',
                    text: 'While Android Auto or CarPlay is connected, the mobile app may ask whether an ALPR camera you just passed is still there. Dismissing the prompt sends no report. If you choose “Not there,” the app sends DAF the OpenStreetMap camera node ID, the platform, when the camera was passed and reported, and any available camera version, coordinates, and street label. A random key lets the app retry the same report without creating duplicates. Reports contain no account ID or persistent reporter identifier. The request IP address is used for rate limiting but is not stored as a report field.',
                },
                {
                    type: 'paragraph',
                    text: 'DAF retains “Not there” reports indefinitely for private moderation and map-data review. Reports are unverified and do not automatically change the public map. If you are offline, a report may remain encrypted on your device while the app retries delivery.',
                },
                {
                    type: 'heading',
                    text: 'On-device Scorecard',
                },
                {
                    type: 'paragraph',
                    text: 'Scorecard recording is on by default during guided navigation, a phone-started free drive, and route-free driving while Android Auto or CarPlay is connected and the vehicle is moving. Parked-only automotive connections are not saved. Camera crossings are matched on your phone against public camera coordinates. Every locally detected crossing reduces the privacy score; direction metadata changes only whether the timeline labels it confirmed or possible. Scores, levels, badges, trip history, and exposure events are not associated with an account and have no leaderboard or cloud sync.',
                },
                {
                    type: 'paragraph',
                    text: 'The app keeps non-geographic lifetime totals, XP, and badge unlocks until you delete them. You can pause Scorecard recording or delete all encrypted Scorecard data at any time from the Scorecard screen.',
                },
                {
                    type: 'paragraph',
                    text: 'On native iOS and Android, Scorecard details are encrypted through the operating system secure-storage facility and limited to 30 days. They include timestamps and public camera coordinates for confirmed or possible crossings and avoided cameras, plus trip duration, distance, detour fuel estimates, and the trip-starting state used for the price calculation. Raw GPS samples, origins, destinations, driven route geometry, and plate or vehicle data are not stored in the Scorecard. Lifetime non-geographic totals, XP, and badge unlocks remain until you delete Scorecard history. The web app does not use a plaintext Scorecard fallback.',
                },
                {
                    type: 'paragraph',
                    text: 'When enabled, Firebase Analytics can receive screen events from Scorecard and a signed-in account identifier. Local Scorecard records are excluded from analytics and crash reports. We redact private Scorecard route identifiers from diagnostics.',
                },
                {
                    type: 'paragraph',
                    text: 'Scorecard history stays on your device. We do not send it to our servers or sync it between apps.',
                },
            ],
        },
        {
            id: 'areas',
            app: 'driversagainstflock',
            title: 'Drivers Against Flock — My Areas',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'When you save an area, we store its boundary and alert settings on our servers under a separate device record so we can check for map changes. We store a hash of the device token, last activity and time zone. For push alerts we store an encrypted push token and use Expo to deliver notifications.',
                },
                {
                    type: 'paragraph',
                    text: 'Delete an area in My Areas to remove its subscription. Turning off notifications alone leaves the area saved. We remove inactive area device records and their subscriptions after 90 days, and alert delivery records after 30 days without updates.',
                },
            ],
        },
        {
            id: 'third-party',
            title: 'Third-party services',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'Depending on the feature and configuration, the app uses these providers:',
                },
                {
                    type: 'list',
                    items: [
                        'Google Places API (Google Maps Platform) — for autocomplete, text search, and place details. Search input, optional location bias or origin, and place identifiers may be sent with these requests. Autocomplete and its matching place-details request use a random client-generated session token for billing; the app does not derive that token from your IP address or account ID.',
                        'Mapbox — for map rendering, map styles, map tiles, and optional traffic layers.',
                        'HEIGIT OpenRouteService — for directions and route calculation. Route origins, destinations, and route options may be sent with these requests.',
                        'OpenStreetMap Nominatim — for locality and ZIP-code geocoding and boundary lookups.',
                        'OpenStreetMap Overpass API — for nearby road, place, and speed-limit data used by map features.',
                        'OpenWebNinja Waze API — for nearby police-alert and traffic-incident data when you enable that feature.',
                        'Laravel Nightwatch — for service monitoring. Sampled requests can be linked by installation ID and generated name. We redact IP addresses and authorization headers and omit request bodies and query strings from these records.',
                        'Firebase Analytics — when enabled, receives screen and usage events. We remove search terms, place identifiers and precise coordinate fields from the event data we provide.',
                        'Firebase Crashlytics — when enabled, receives crash, error and network diagnostics. We redact credentials, email addresses and precise coordinate fields from app-provided reports.',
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
                    type: 'paragraph',
                    text: 'We do not sell personal information, share it with advertisers or use location, search, route or account information to build advertising profiles.',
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
                    text: 'We send providers the information needed to deliver the relevant feature or to perform configured analytics and monitoring. We may also disclose information when legally required or to protect the rights, safety and security of our users, LayeredTech, LLC or others.',
                },
            ],
        },
        {
            id: 'retention',
            title: 'Data retention',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'The native mobile app may retain recent destinations, favorites, Home and Work locations, place details, and the current route on your device to support app features. Native mobile cache entries are stored through the operating system secure-storage facility; recent places are limited, place details expire after seven days, and the active route snapshot expires after twelve hours. Favorites and Home or Work locations remain until you remove them or clear app data.',
                },
                {
                    type: 'paragraph',
                    text: 'For deletion help, email us using the contact below and identify the app and platform. You can request help without an account. Never send us a password or installation token. Removing the app does not immediately delete server records.',
                },
            ],
        },
        {
            id: 'your-choices',
            title: 'Your choices',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'You can use the app without location access.',
                },
                {
                    type: 'list',
                    items: [
                        'Deny location access when prompted',
                        'Use the app without location access',
                        'Enter locations manually instead of using your current location',
                        'Revoke location access through your device settings',
                    ],
                },
            ],
        },
        {
            id: 'osm-signin',
            title: 'Drivers Against Flock — OpenStreetMap sign-in and edits',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'DAF uses OpenStreetMap OAuth for optional account sign-in. OAuth lets you sign in with your OpenStreetMap account without giving DAF your OpenStreetMap password.',
                },
                {
                    type: 'paragraph',
                    text: 'We may receive and retain your display name, email address and OpenStreetMap user ID for as long as needed to support your account. You can request deletion of this account information. Changes you authorize through the OpenStreetMap API are public and subject to OpenStreetMap’s own policies.',
                },
            ],
            app: 'driversagainstflock',
        },
        {
            id: 'security',
            title: 'Security',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'We use technical and organizational safeguards, including encrypted storage for mobile installation tokens and server-side token hashing. No system is completely secure.',
                },
            ],
        },
        {
            id: 'children',
            title: 'Children’s privacy',
            blocks: [
                {
                    type: 'paragraph',
                    text: 'Our Services are not intended for children under 13. We do not knowingly collect personal information from children under 13. If you believe a child has provided us personal information, contact us and we will take appropriate steps to delete it.',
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
    ],
    summary: [
        {
            title: 'Location is optional',
            body: 'You can search and plan routes by entering places manually.',
        },
        {
            title: 'Separate installations',
            body: 'The app creates its own random token. Installing another LayeredTech app does not create a joint account.',
        },
        {
            title: 'No advertising',
            body: 'We do not sell personal information, use it for ads or build advertising profiles.',
        },
    ],
    title: 'Privacy Policy',
});
