#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
    appendFileSync,
    createWriteStream,
    existsSync,
    mkdirSync,
    readFileSync,
    realpathSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import net from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
    buildEmulatorRouteReplay,
    parseEmulatorRoute,
    replayEmulatorRoute,
} from './emulator-route-replay.mjs';
import {
    androidGpsMatchesRouteFix,
    createEmulatorGpsClient,
    getAndroidGpsLocation,
} from './emulator-gps-client.mjs';

import {
    androidAutoKeyboardIsVisible,
    autoPlayStateMatches,
    findAndroidAutoInputDisplay,
    findAndroidAutoText,
    getAndroidAutoControlPoint,
    getAndroidAutoKeyboardDismissPoint,
    getAndroidAutoKeyboardPoints,
    getAndroidAutoNavigationUIFailure,
    selectAndroidAutoSuite,
} from './android-auto-navigation-suite.mjs';
import { stripVTControlCharacters } from 'node:util';

import {
    assertRouteOverview,
    captureRouteOverviewBaseline,
} from './automotive-route-overview.mjs';

import { mobileWorkspace } from './mobile-workspace.mjs';

const SCRIPT_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const EXPO_DIRECTORY = resolve(SCRIPT_DIRECTORY, '..');
const appDirectory = mobileWorkspace(process.env.ANDROID_AUTO_APP_ROOT);
const product = JSON.parse(readFileSync(join(appDirectory, 'product.json'), 'utf8'));
const DEFAULT_SUITE = join(EXPO_DIRECTORY, '.android-auto', 'suite.json');
const DEFAULT_ARTIFACTS =
    '/Volumes/PfeiferDev/DevCaches/chris/expo-builds/android-auto-e2e';
const ANDROID_AUTO_SETTINGS =
    'com.google.android.projection.gearhead/.companion.settings.DefaultSettingsActivity';
const ANDROID_AUTO_PROJECTION =
    'com.google.android.projection.gearhead:projection';
const UI_DUMP_PATH = '/sdcard/android-auto-e2e-ui.xml';
const HEAD_UNIT_PORT = 5277;
const DEVELOPMENT_CLIENT_LAUNCH_TIMEOUTS = [45000, 120000];

function withProductIdentity(suite) {
    if (!process.env.ANDROID_AUTO_APP_ROOT) return suite;
    return {
        ...suite,
        appId: product.developmentPackage,
        serviceComponent: product.developmentPackage + '/' + suite.serviceComponent.split('/')[1],
    };
}

export function loadSuite(suitePath) {
    const suite = JSON.parse(readFileSync(suitePath, 'utf8'));
    if (!suite.extends) return withProductIdentity(suite);
    const base = JSON.parse(
        readFileSync(resolve(dirname(suitePath), suite.extends), 'utf8'),
    );
    return withProductIdentity({ ...base, ...suite });
}

export function loadVoiceSearchMatrix(environment) {
    if (
        environment.ANDROID_AUTO_E2E_SUITE !== 'voice-search' ||
        environment.ANDROID_AUTO_E2E_RESTART_DURING_SEARCH === '1'
    ) {
        throw new Error(
            'The continuous matrix requires the voice-search suite with app restarts disabled.',
        );
    }
    const select = (file) =>
        selectAndroidAutoSuite(
            loadSuite(join(dirname(DEFAULT_SUITE), file)),
            environment,
        );
    const named = (suite, orientation) =>
        suite.tests.map((test) => ({
            ...test,
            name: `${orientation} ${test.name}`,
        }));
    const portrait = select('suite-portrait.json');
    return {
        ...portrait,
        name: 'Continuous Android Auto voice search',
        tests: [
            ...named(portrait, 'Portrait'),
            {
                name: 'Connect landscape DHU',
                steps: [{ type: 'connectLandscape' }],
            },
            ...named(select('suite.json'), 'Landscape'),
        ],
    };
}

function voiceSearchEvents(output) {
    const events = [];
    for (const line of stripVTControlCharacters(output).split('\n')) {
        const match = line.match(
            /\[Android Auto\] (search-autocomplete-updated|search-results-presented|search-result-selected|voice-request-received) (\{.+\})\s*$/,
        );
        if (match) events.push({ ...JSON.parse(match[2]), action: match[1] });
    }
    return events;
}
export const DEFAULT_MAP_CROP = Object.freeze({
    height: 220,
    width: 280,
    x: 430,
    y: 220,
});
export const DEFAULT_PUCK_CROP = Object.freeze({
    x: 360,
    y: 500,
    width: 340,
    height: 115,
});
export const MINIMUM_MAP_THEME_LUMINANCE_DIFFERENCE = 0.15;
export const MINIMUM_VISIBLE_MAP_CROP_LUMINANCE = 0.01;
export const MINIMUM_MAP_CROP_PIXEL_DIFFERENCE = 0.01;

export function getConfirmationCameraStabilityAssertionFailure(proof) {
    if (
        !proof ||
        !(proof.samples >= 20) ||
        !Number.isFinite(proof.maximumCenterOffsetMeters)
    ) {
        return 'Missing native confirmation camera samples.';
    }
    if (
        proof.offTargetSamples > 0 ||
        proof.maximumCenterOffsetMeters > 5 ||
        proof.maximumZoomDelta > 0.5
    ) {
        return `Confirmation camera moved away from the ALPR: ${JSON.stringify(proof)}`;
    }
    return null;
}

const delay = (milliseconds) =>
    new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));

export function normalizeOCRText(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function decodeXML(value) {
    return String(value ?? '')
        .replaceAll('&quot;', '"')
        .replaceAll('&apos;', "'")
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll('&amp;', '&');
}

export function findNodeBounds(xml, label) {
    for (const match of String(xml ?? '').matchAll(/<node\b[^>]*>/g)) {
        const attributes = Object.fromEntries(
            [...match[0].matchAll(/([\w:-]+)="([^"]*)"/g)].map(
                ([, key, value]) => [key, decodeXML(value)],
            ),
        );

        if (attributes.text !== label && attributes['content-desc'] !== label) {
            continue;
        }

        const bounds = attributes.bounds?.match(
            /^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/,
        );

        if (!bounds) {
            return null;
        }

        const [, left, top, right, bottom] = bounds.map(Number);

        return {
            bottom,
            centerX: Math.round((left + right) / 2),
            centerY: Math.round((top + bottom) / 2),
            left,
            right,
            top,
        };
    }

    return null;
}

export function getAndroidAutoMapMode(xml) {
    for (const node of String(xml).matchAll(/<node\b[^>]*>/g)) {
        if (!/checked="true"/.test(node[0])) continue;
        const label = node[0].match(/\btext="([^"]*)"/)?.[1];
        if (['Day', 'Night', 'Automatic'].includes(label)) return label;
    }
    throw new Error('Android Auto map mode selection is unavailable');
}

export function findNodeByResourceId(xml, resourceId) {
    for (const match of String(xml ?? '').matchAll(/<node\b[^>]*>/g)) {
        const attributes = Object.fromEntries(
            [...match[0].matchAll(/([\w:-]+)="([^"]*)"/g)].map(
                ([, key, value]) => [key, decodeXML(value)],
            ),
        );
        const identifiers = [
            attributes['resource-id'],
            attributes['content-desc'],
        ].filter(Boolean);

        if (
            identifiers.some(
                (identifier) =>
                    identifier === resourceId ||
                    identifier.endsWith(':id/' + resourceId),
            )
        ) {
            return attributes;
        }
    }

    return null;
}

export function childProcessIsRunning(child) {
    return Boolean(
        child && child.exitCode === null && child.signalCode === null,
    );
}

export function tcpDumpHasListeningPort(tcpDump, port) {
    const hexadecimalPort = Number(port)
        .toString(16)
        .padStart(4, '0')
        .toUpperCase();

    return String(tcpDump ?? '')
        .split('\n')
        .some((line) => {
            const fields = line.trim().split(/\s+/);
            const localAddress = fields[1]?.toUpperCase();
            const state = fields[3]?.toUpperCase();

            return (
                localAddress?.endsWith(`:${hexadecimalPort}`) && state === '0A'
            );
        });
}

export function builtInDisplayHasState(displayDump, state) {
    const expectedState = String(state ?? '').toUpperCase();

    if (!expectedState) {
        return false;
    }

    return String(displayDump ?? '')
        .split('\n')
        .some(
            (line) =>
                line.includes('DisplayDeviceInfo{') &&
                line.includes('type INTERNAL') &&
                new RegExp(`\\bstate ${expectedState}\\b`).test(line),
        );
}

export function parseAdbForwardList(value) {
    return String(value ?? '')
        .split('\n')
        .map((line) => line.trim().split(/\s+/))
        .filter((fields) => fields.length === 3)
        .map(([serial, local, remote]) => ({ local, remote, serial }));
}

export function envFileHasNonEmptyValue(contents, key) {
    for (const line of String(contents ?? '').split('\n')) {
        const match = line.match(
            /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/,
        );

        if (!match || match[1] !== key) {
            continue;
        }

        const value = match[2].trim();

        return Boolean(value && value !== "''" && value !== '""');
    }

    return false;
}

export function getOCRAssertionFailure(
    ocr,
    { contains = [], notContains = [] } = {},
) {
    const recognized = normalizeOCRText(ocr);

    for (const text of contains) {
        if (!recognized.includes(normalizeOCRText(text))) {
            return `Missing "${text}"`;
        }
    }

    for (const text of notContains) {
        if (recognized.includes(normalizeOCRText(text))) {
            return `Unexpected "${text}"`;
        }
    }

    return null;
}

export function getMapThemeContrastAssertionFailure(
    dayLuminance,
    nightLuminance,
    minimumDifference = MINIMUM_MAP_THEME_LUMINANCE_DIFFERENCE,
) {
    const difference = dayLuminance - nightLuminance;

    if (difference + Number.EPSILON >= minimumDifference) {
        return null;
    }

    return `Expected day map crop to be at least ${minimumDifference.toFixed(4)} lighter than night; received day=${dayLuminance.toFixed(4)}, night=${nightLuminance.toFixed(4)}, difference=${difference.toFixed(4)}`;
}

export function getMapSurfaceVisibilityAssertionFailure(
    luminance,
    minimumLuminance = MINIMUM_VISIBLE_MAP_CROP_LUMINANCE,
) {
    if (luminance + Number.EPSILON >= minimumLuminance) {
        return null;
    }

    return `Expected the map crop to be visible; received mean luminance=${luminance.toFixed(4)}`;
}

export function getMapCropPixelDifferenceAssertionFailure(
    difference,
    minimumDifference = MINIMUM_MAP_CROP_PIXEL_DIFFERENCE,
) {
    if (difference + Number.EPSILON >= minimumDifference) {
        return null;
    }

    return `Expected map crops to differ by at least ${minimumDifference.toFixed(4)}; received ${difference.toFixed(4)}`;
}

function commandText(command, args) {
    return [command, ...args]
        .map((value) =>
            /\s/.test(String(value))
                ? JSON.stringify(String(value))
                : String(value),
        )
        .join(' ');
}

function detectAndroidSdkRoot(environment) {
    if (environment.ANDROID_HOME) {
        return environment.ANDROID_HOME;
    }

    const whichAdb = spawnSync('which', ['adb'], { encoding: 'utf8' });

    if (whichAdb.status !== 0) {
        throw new Error('adb is not available on PATH.');
    }

    return resolve(dirname(whichAdb.stdout.trim()), '..');
}

function detectDevice(environment) {
    const result = spawnSync('adb', ['devices'], { encoding: 'utf8' });

    if (result.status !== 0) {
        throw new Error('Could not list Android devices.');
    }

    const devices = result.stdout
        .split('\n')
        .slice(1)
        .map((line) => line.trim().split(/\s+/))
        .filter(([, state]) => state === 'device')
        .map(([serial]) => serial);
    const requested =
        environment.ANDROID_AUTO_E2E_DEVICE || environment.ANDROID_SERIAL;

    if (requested) {
        if (!devices.includes(requested)) {
            throw new Error(`Android device is not connected: ${requested}`);
        }

        return requested;
    }

    const emulators = devices.filter((serial) =>
        serial.startsWith('emulator-'),
    );

    if (emulators.length !== 1) {
        throw new Error(
            `Expected one running emulator; found ${emulators.length}. Set ANDROID_AUTO_E2E_DEVICE to choose one.`,
        );
    }

    return emulators[0];
}

export class Runner {
    constructor(
        suitePath,
        environment = process.env,
        bothOrientations = false,
    ) {
        this.environment = environment;
        this.suitePath = resolve(suitePath);
        this.bothOrientations = bothOrientations;
        this.suite = bothOrientations
            ? loadVoiceSearchMatrix(environment)
            : selectAndroidAutoSuite(loadSuite(this.suitePath), environment);
        this.serial = detectDevice(environment);
        this.androidSdkRoot = detectAndroidSdkRoot(environment);
        this.dhuBinary = resolve(
            environment.ANDROID_AUTO_E2E_DHU_BINARY ||
                join(
                    this.androidSdkRoot,
                    'extras',
                    'google',
                    'auto',
                    'desktop-head-unit',
                ),
        );
        this.dhuConfig = resolve(
            environment.ANDROID_AUTO_E2E_DHU_CONFIG ||
                (this.suite.dhuConfig
                    ? join(EXPO_DIRECTORY, this.suite.dhuConfig)
                    : null) ||
                join(EXPO_DIRECTORY, 'config', 'android-auto-dhu.ini'),
        );
        this.artifactsRoot = resolve(
            environment.ANDROID_AUTO_E2E_ARTIFACTS_DIR || DEFAULT_ARTIFACTS,
        );
        const timestamp = new Date()
            .toISOString()
            .replace(/[:.]/g, '-')
            .replace('T', '_')
            .replace('Z', '');
        this.runDirectory = join(this.artifactsRoot, timestamp);
        mkdirSync(this.runDirectory, { recursive: true });
        this.harnessLog = join(this.runDirectory, 'harness.log');
        this.metroOutput = '';
        this.dhuOutput = '';
        this.metroProcess = null;
        this.dhuProcess = null;
        this.metroProcessError = null;
        this.dhuProcessError = null;
        this.startedServer = false;
        this.ownsForward = false;
        this.startedApp = false;
        this.preparedDevice = false;
        this.phoneSleeping = false;
        this.cleanupPromise = null;
        this.screenshots = new Map();
        this.screenshotNumber = 0;
        this.ocrBinary = join(this.runDirectory, 'android-auto-ocr');
        this.emulatorGpsClient = null;
        this.confirmationCameraFrames = [];
        this.carLayout = 'dashboard';
        this.results = [];
    }

    get preservesAppData() {
        return ['voice-search', 'between-drives'].includes(
            this.environment?.ANDROID_AUTO_E2E_SUITE,
        );
    }

    report(message) {
        console.log(message);
        appendFileSync(
            this.harnessLog,
            `${new Date().toISOString()} ${message}\n`,
        );
    }

    run(command, args, options = {}) {
        const result = spawnSync(command, args, {
            cwd: options.cwd || EXPO_DIRECTORY,
            encoding: 'utf8',
            env: options.env || this.environment,
            maxBuffer: 24 * 1024 * 1024,
            timeout: options.timeout ?? 30000,
        });
        const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
        appendFileSync(
            this.harnessLog,
            `$ ${commandText(command, args)}\n${options.logOutput === false ? '' : output}`,
        );

        if (!options.allowFailure && (result.error || result.status !== 0)) {
            throw new Error(
                `${commandText(command, args)} failed${output.trim() ? `: ${output.trim()}` : ''}`,
            );
        }

        return result;
    }

    adb(args, options = {}) {
        return this.run('adb', ['-s', this.serial, ...args], options);
    }

    async waitFor(predicate, description, timeout = 30000) {
        const deadline = Date.now() + timeout;
        let lastError;

        while (Date.now() < deadline) {
            try {
                if (await predicate()) {
                    return;
                }
            } catch (error) {
                lastError = error;
            }

            await delay(300);
        }

        throw new Error(
            `Timed out waiting for ${description}${lastError ? `: ${lastError.message}` : ''}`,
        );
    }

    async portIsOpen(port) {
        return new Promise((resolvePort) => {
            const socket = net.createConnection({
                host: '127.0.0.1',
                port,
            });
            const done = (open) => {
                socket.destroy();
                resolvePort(open);
            };

            socket.setTimeout(300);
            socket.once('connect', () => done(true));
            socket.once('error', () => done(false));
            socket.once('timeout', () => done(false));
        });
    }

    captureProcess(child, filename, outputKey, errorKey) {
        const stream = createWriteStream(join(this.runDirectory, filename));
        const capture = (chunk) => {
            const value = chunk.toString();
            stream.write(value);
            this[outputKey] += value;
        };

        child.stdout.on('data', capture);
        child.stderr.on('data', capture);
        child.once('error', (error) => {
            this[errorKey] = error;
            const message = `Process error: ${error.message}\n`;
            stream.write(message);
            this[outputKey] += message;
        });
        child.once('close', () => stream.end());
    }

    validate() {
        const envFile = join(appDirectory, '.env.development.local');

        for (const [label, path] of [
            ['suite', this.suitePath],
            ['development env', envFile],
            ['DHU binary', this.dhuBinary],
            ['DHU config', this.dhuConfig],
            ['OCR source', join(SCRIPT_DIRECTORY, 'android-auto-ocr.swift')],
        ]) {
            if (!existsSync(path)) {
                throw new Error(`Missing ${label}: ${path}`);
            }
        }

        if (statSync(envFile).size === 0) {
            throw new Error(`Development env is empty: ${envFile}`);
        }

        if (
            !envFileHasNonEmptyValue(
                readFileSync(envFile, 'utf8'),
                'EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN',
            )
        ) {
            throw new Error(
                `Development env does not define EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN: ${envFile}`,
            );
        }

        if (/\s/.test(this.runDirectory)) {
            throw new Error(
                `DHU screenshot paths cannot contain spaces: ${this.runDirectory}`,
            );
        }

        const resolution = readFileSync(this.dhuConfig, 'utf8').match(
            /^resolution\s*=\s*(\d+)x(\d+)/m,
        );

        if (
            Number(resolution?.[1]) !== this.suite.display.width ||
            Number(resolution?.[2]) !== this.suite.display.height
        ) {
            throw new Error(
                `Suite requires DHU ${this.suite.display.width}x${this.suite.display.height}.`,
            );
        }

        this.run('xcrun', ['--find', 'swiftc']);
        this.report(`Device: ${this.serial}`);
        this.report(`Artifacts: ${this.runDirectory}`);
        this.report(`Mapbox environment file is present: ${envFile}`);
    }

    compileOCR() {
        const moduleCache = join(this.runDirectory, 'swift-module-cache');
        mkdirSync(moduleCache, { recursive: true });
        this.run(
            'xcrun',
            [
                'swiftc',
                '-module-cache-path',
                moduleCache,
                '-O',
                join(SCRIPT_DIRECTORY, 'android-auto-ocr.swift'),
                '-o',
                this.ocrBinary,
            ],
            { timeout: 120000 },
        );
    }

    existingDhuPids() {
        const result = spawnSync('ps', ['-axo', 'pid=,command='], {
            encoding: 'utf8',
        });

        if (result.status !== 0) {
            return [];
        }

        const paths = [this.dhuBinary, realpathSync(this.dhuBinary)];

        return result.stdout
            .split('\n')
            .map((line) => line.trim().match(/^(\d+)\s+(.+)$/))
            .filter(Boolean)
            .filter(([, , command]) =>
                paths.some((path) => command.startsWith(path)),
            )
            .map(([, pid]) => Number(pid));
    }

    async stopExistingDhu() {
        const pids = this.existingDhuPids();

        if (!pids.length) {
            return;
        }

        this.report(`Stopping existing DHU: ${pids.join(', ')}`);

        for (const pid of pids) {
            try {
                process.kill(pid, 'SIGTERM');
            } catch {}
        }

        await this.waitFor(
            () => this.existingDhuPids().length === 0,
            'existing DHU to stop',
            10000,
        );
    }

    async startMetro() {
        const { port } = this.suite.metro;

        if (await this.portIsOpen(port)) {
            throw new Error(`Dedicated Metro port ${port} is already in use.`);
        }

        this.report(`Starting managed Metro on ${port}`);
        this.metroProcessError = null;
        this.metroProcess = spawn(
            'npx',
            [
                'expo',
                'start',
                '--dev-client',
                '--offline',
                '--port',
                String(port),
            ],
            {
                cwd: appDirectory,
                detached: true,
                env: {
                    ...this.environment,
                    APP_ENV: 'e2e',
                    CI: '1',
                    EXPO_PUBLIC_E2E_MAP_API_MOCKS:
                        this.suite.mapApiMocks === false ? '0' : '1',
                    FORCE_COLOR: '0',
                },
                stdio: ['ignore', 'pipe', 'pipe'],
            },
        );
        this.captureProcess(
            this.metroProcess,
            'metro.log',
            'metroOutput',
            'metroProcessError',
        );
        await this.waitFor(
            async () => {
                if (this.metroProcessError) {
                    throw this.metroProcessError;
                }

                return (
                    childProcessIsRunning(this.metroProcess) &&
                    (await this.portIsOpen(port))
                );
            },
            `Metro port ${port}`,
            60000,
        );
    }

    prepareDevice() {
        this.preparedDevice = true;
        if (this.preservesAppData) {
            this.logcatStart = this.adb([
                'shell',
                'date',
                '+%s.%N',
            ]).stdout.trim();
        } else {
            this.adb(['logcat', '-c']);
            this.adb(['shell', 'pm', 'clear', this.suite.appId]);
        }

        for (const permission of [
            'android.permission.ACCESS_COARSE_LOCATION',
            'android.permission.ACCESS_FINE_LOCATION',
            'android.permission.POST_NOTIFICATIONS',
            'android.permission.ACCESS_LOCAL_NETWORK',
            'android.permission.BLUETOOTH_CONNECT',
            'android.permission.BLUETOOTH_SCAN',
        ]) {
            this.adb(['shell', 'pm', 'grant', this.suite.appId, permission], {
                allowFailure: true,
            });
        }

        this.adb([
            'emu',
            'geo',
            'fix',
            String(this.suite.location.longitude),
            String(this.suite.location.latitude),
        ]);
        if (!this.preservesAppData)
            this.adb(['shell', 'am', 'force-stop', this.suite.appId]);
    }

    serverIsListening() {
        const result = this.adb(
            ['shell', 'cat', '/proc/net/tcp', '/proc/net/tcp6'],
            { logOutput: false },
        );

        return tcpDumpHasListeningPort(result.stdout, HEAD_UNIT_PORT);
    }

    forwardForHeadUnitPort() {
        const result = this.adb(['forward', '--list'], {
            logOutput: false,
        });

        return parseAdbForwardList(result.stdout).find(
            ({ local }) => local === `tcp:${HEAD_UNIT_PORT}`,
        );
    }

    ensureHeadUnitForward() {
        const existing = this.forwardForHeadUnitPort();

        if (existing) {
            if (
                existing.serial !== this.serial ||
                existing.remote !== `tcp:${HEAD_UNIT_PORT}`
            ) {
                throw new Error(
                    `Host TCP ${HEAD_UNIT_PORT} is already forwarded by ${existing.serial} to ${existing.remote}.`,
                );
            }

            this.report(
                `Preserving existing ADB forward for TCP ${HEAD_UNIT_PORT}`,
            );
            return;
        }

        this.adb(['forward', `tcp:${HEAD_UNIT_PORT}`, `tcp:${HEAD_UNIT_PORT}`]);
        this.ownsForward = true;
    }

    dumpUi() {
        this.adb(['shell', 'uiautomator', 'dump', UI_DUMP_PATH], {
            logOutput: false,
        });

        return this.adb(['exec-out', 'cat', UI_DUMP_PATH], {
            logOutput: false,
        }).stdout;
    }

    tapPhoneNode(xml, label) {
        const bounds = findNodeBounds(xml, label);

        if (!bounds) {
            throw new Error(`Android Auto menu item is not visible: ${label}`);
        }

        this.adb([
            'shell',
            'input',
            'tap',
            String(bounds.centerX),
            String(bounds.centerY),
        ]);
    }

    async openServerMenu() {
        this.adb([
            'shell',
            'am',
            'start',
            '--display',
            '0',
            '-W',
            '-n',
            ANDROID_AUTO_SETTINGS,
        ]);
        await delay(800);
        let xml = this.dumpUi();

        if (
            findNodeBounds(xml, 'Start head unit server') ||
            findNodeBounds(xml, 'Stop head unit server')
        ) {
            return xml;
        }

        this.tapPhoneNode(xml, 'More options');
        await delay(600);
        xml = this.dumpUi();

        if (
            !findNodeBounds(xml, 'Start head unit server') &&
            !findNodeBounds(xml, 'Stop head unit server')
        ) {
            throw new Error(
                'Head-unit server control is missing from Android Auto overflow.',
            );
        }

        return xml;
    }

    async startServer() {
        if (this.serverIsListening()) {
            this.report('Preserving existing Android Auto head-unit server');
        } else {
            const xml = await this.openServerMenu();
            this.tapPhoneNode(xml, 'Start head unit server');
            this.startedServer = true;
            await this.waitFor(
                () => this.serverIsListening(),
                'Android Auto head-unit server',
                15000,
            );
        }

        this.ensureHeadUnitForward();
    }

    async openMapModeDialog() {
        this.adb([
            'shell',
            'am',
            'start',
            '--display',
            '0',
            '-W',
            '-n',
            ANDROID_AUTO_SETTINGS,
        ]);
        await delay(600);
        let xml = this.dumpUi();
        const dimensions = xml.match(/bounds="\[0,0\]\[(\d+),(\d+)\]"/);
        if (!dimensions)
            throw new Error(
                'Android Auto phone settings bounds are unavailable',
            );
        const width = Number(dimensions[1]),
            height = Number(dimensions[2]);
        const swipe = (up) =>
            this.adb([
                'shell',
                'input',
                'swipe',
                String(Math.round(width / 2)),
                String(Math.round(height * (up ? 0.3 : 0.8))),
                String(Math.round(width / 2)),
                String(Math.round(height * (up ? 0.8 : 0.3))),
                '400',
            ]);
        for (let attempt = 0; attempt < 2; attempt++) swipe(true);
        for (let attempt = 0; attempt < 8; attempt++) {
            xml = this.dumpUi();
            if (findNodeBounds(xml, 'Day/Night mode for maps')) {
                this.tapPhoneNode(xml, 'Day/Night mode for maps');
                await delay(400);
                return this.dumpUi();
            }
            swipe(false);
        }
        throw new Error(
            'Android Auto Day/Night mode for maps setting is unavailable',
        );
    }

    async prepareMapMode() {
        if (
            !this.suite.tests.some(({ steps }) =>
                steps.some(({ command }) => ['day', 'night'].includes(command)),
            )
        )
            return;
        const xml = await this.openMapModeDialog();
        const mode = getAndroidAutoMapMode(xml);
        if (mode === 'Automatic') {
            this.adb(['shell', 'input', 'keyevent', 'KEYCODE_BACK']);
            return;
        }
        this.previousMapMode = mode;
        this.tapPhoneNode(xml, 'Automatic');
        this.report(
            `Temporarily set Android Auto maps to Automatic (was ${mode}) so DHU controls day/night`,
        );
    }

    async restoreMapMode() {
        if (!this.previousMapMode) return;
        const xml = await this.openMapModeDialog();
        if (getAndroidAutoMapMode(xml) === 'Automatic') {
            this.tapPhoneNode(xml, this.previousMapMode);
            this.report(
                `Restored Android Auto map mode: ${this.previousMapMode}`,
            );
        } else {
            this.adb(['shell', 'input', 'keyevent', 'KEYCODE_BACK']);
            this.report(
                'Preserving Android Auto map mode changed during the run',
            );
        }
        this.previousMapMode = null;
    }

    displayDump() {
        return this.adb(['shell', 'dumpsys', 'display'], {
            logOutput: false,
        }).stdout;
    }

    serviceRunning() {
        const result = this.adb(
            [
                'shell',
                'dumpsys',
                'activity',
                'service',
                this.suite.serviceComponent,
            ],
            { logOutput: false },
        );

        return result.stdout.includes(`SERVICE ${this.suite.serviceComponent}`);
    }

    async startDhu() {
        this.report(`Starting managed DHU with ${this.dhuConfig}`);
        const outputStart = this.dhuOutput.length;
        this.dhuProcessError = null;
        this.dhuProcess = spawn(this.dhuBinary, ['-c', this.dhuConfig], {
            cwd: EXPO_DIRECTORY,
            env: this.environment,
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        this.captureProcess(
            this.dhuProcess,
            'dhu.log',
            'dhuOutput',
            'dhuProcessError',
        );
        this.dhuProcess.stdin.once('error', (error) => {
            this.dhuProcessError = error;
        });
        await this.waitFor(
            () => {
                if (this.dhuProcessError) {
                    throw this.dhuProcessError;
                }

                return (
                    childProcessIsRunning(this.dhuProcess) &&
                    this.dhuOutput
                        .slice(outputStart)
                        .includes('SSL negotiation finished successfully')
                );
            },
            'DHU connection to Android Auto',
            45000,
        );
    }

    openDevelopmentClient(attempt, restart = !this.preservesAppData) {
        const { host, port } = this.suite.metro;
        const url = `exp+${product.slug}://expo-development-client/?url=http%3A%2F%2F${host}%3A${port}`;
        this.report(
            `Launching development client (attempt ${attempt}/${DEVELOPMENT_CLIENT_LAUNCH_TIMEOUTS.length})`,
        );
        if (restart) this.adb(['shell', 'am', 'force-stop', this.suite.appId]);
        const outputStart = this.metroOutput.length;
        this.adb([
            'shell',
            'am',
            'start',
            '-W',
            '-a',
            'android.intent.action.VIEW',
            '-d',
            url,
            this.suite.appId,
        ]);
        this.startedApp = true;

        return outputStart;
    }

    async waitForDevelopmentClient(outputStart, bundleTimeout) {
        await this.waitForMetroMarker(
            'Android Bundled',
            outputStart,
            bundleTimeout,
        );
        await this.waitForMetroMarker(
            '[E2E] phone-root-mounted',
            outputStart,
            60000,
        );
    }

    async waitForCarAppReady(outputStart) {
        await this.waitFor(
            () => {
                if (this.dhuProcessError) {
                    throw this.dhuProcessError;
                }

                if (!childProcessIsRunning(this.dhuProcess)) {
                    throw new Error('Managed DHU stopped unexpectedly.');
                }

                return this.serviceRunning();
            },
            'Android Auto service after DHU connects',
            45000,
        );
        await this.waitForMetroMarker(
            'Running "AutoPlayRoot"',
            outputStart,
            60000,
        );
        await this.waitForMetroMarker(
            '[Android Auto] map-loaded',
            outputStart,
            60000,
        );
        for (const marker of this.suite.requiredMetroMarkers ?? []) {
            await this.waitForMetroMarker(marker, outputStart, 60000);
        }
    }

    async launchApp({ restart } = {}) {
        const errors = [];

        for (
            let index = 0;
            index < DEVELOPMENT_CLIENT_LAUNCH_TIMEOUTS.length;
            index += 1
        ) {
            const attempt = index + 1;
            const outputStart = this.openDevelopmentClient(attempt, restart);

            try {
                await this.waitForDevelopmentClient(
                    outputStart,
                    DEVELOPMENT_CLIENT_LAUNCH_TIMEOUTS[index],
                );
                return outputStart;
            } catch (error) {
                errors.push(error);

                if (
                    this.metroProcessError ||
                    !childProcessIsRunning(this.metroProcess) ||
                    this.dhuProcessError ||
                    (this.dhuProcess && !childProcessIsRunning(this.dhuProcess))
                ) {
                    throw error;
                }

                if (attempt < DEVELOPMENT_CLIENT_LAUNCH_TIMEOUTS.length) {
                    this.report(
                        `Development-client launch attempt ${attempt} failed; retrying: ${error.message}`,
                    );
                }
            }
        }

        throw new AggregateError(
            errors,
            `Development client did not become ready after ${DEVELOPMENT_CLIENT_LAUNCH_TIMEOUTS.length} attempts: ${errors.map((error) => error.message).join('; ')}`,
        );
    }

    async waitForMetroMarker(marker, outputStart, timeout = 30000) {
        await this.waitFor(
            () => {
                if (this.metroProcessError) {
                    throw this.metroProcessError;
                }

                if (!childProcessIsRunning(this.metroProcess)) {
                    throw new Error('Managed Metro stopped unexpectedly.');
                }

                return this.metroOutput.slice(outputStart).includes(marker);
            },
            `Metro marker ${marker}`,
            timeout,
        );
    }

    sendDhu(command) {
        if (
            !childProcessIsRunning(this.dhuProcess) ||
            this.dhuProcessError ||
            this.dhuProcess.stdin.destroyed ||
            this.dhuProcess.stdin.writableEnded
        ) {
            throw new Error(`DHU is not running: ${command}`);
        }

        appendFileSync(this.harnessLog, `DHU> ${command}\n`);
        this.dhuProcess.stdin.write(`${command}\n`);
    }

    tapDhu({ x, y }) {
        const offset = this.suite?.touchOffset ?? { x: 0, y: 0 };
        this.sendDhu(
            `tap ${Math.round(x - offset.x)} ${Math.round(y - offset.y)}`,
        );
    }

    currentMapCrop() {
        return (
            this.suite?.layouts?.[this.carLayout]?.mapCrop ??
            this.suite?.mapCrop ??
            DEFAULT_MAP_CROP
        );
    }

    async captureScreenshot(
        name,
        {
            recognizeText = true,
            verifyLayout = true,
            recognizeKeyboard = false,
        } = {},
    ) {
        this.screenshotNumber += 1;
        const prefix = String(this.screenshotNumber).padStart(2, '0');
        const imagePath = join(this.runDirectory, `${prefix}-${name}.png`);
        this.sendDhu(`screenshot ${imagePath}`);
        let previousSize = -1;
        let stableSizeSamples = 0;
        await this.waitFor(
            () => {
                if (!existsSync(imagePath)) {
                    return false;
                }

                const currentSize = statSync(imagePath).size;

                if (currentSize <= 1000) {
                    previousSize = currentSize;
                    stableSizeSamples = 0;
                    return false;
                }

                stableSizeSamples =
                    currentSize === previousSize ? stableSizeSamples + 1 : 0;
                previousSize = currentSize;

                return stableSizeSamples >= 2;
            },
            `screenshot ${name}`,
            20000,
        );
        let ocrResult;
        if (recognizeText)
            await this.waitFor(
                () => {
                    const result = this.run(
                        this.ocrBinary,
                        ['--observations', imagePath],
                        {
                            allowFailure: true,
                            timeout: 90000,
                            env: {
                                ...this.environment,
                                DAF_E2E_OCR_KEYBOARD: recognizeKeyboard
                                    ? '1'
                                    : '0',
                            },
                        },
                    );

                    if (result.error || result.status !== 0) {
                        return false;
                    }

                    ocrResult = result;
                    return true;
                },
                `decodable screenshot ${name}`,
                120000,
            );
        const textBounds = ocrResult ? JSON.parse(ocrResult.stdout) : [];
        const ocr = textBounds
            .map((observation) => observation.text)
            .join('\n');
        if (recognizeText)
            writeFileSync(
                join(this.runDirectory, `${prefix}-${name}.ocr.txt`),
                `${ocr}\n`,
            );
        const screenshot = {
            textBounds,
            hash: createHash('sha256')
                .update(readFileSync(imagePath))
                .digest('hex'),
            imagePath,
            ocr,
            width: this.suite.display.width,
            height: this.suite.display.height,
            capturedAt: Date.now(),
            verifyLayout,
        };
        if (this.suite.layouts) {
            const crop = this.suite.hostLayoutCrop;
            screenshot.layoutProof = JSON.parse(
                this.run(this.ocrBinary, [
                    '--host-layout',
                    imagePath,
                    ...(crop
                        ? [crop.x, crop.y, crop.width, crop.height].map(String)
                        : []),
                ]).stdout,
            );
            writeFileSync(
                imagePath.replace(/\.png$/, '.layout.json'),
                JSON.stringify(screenshot.layoutProof) + '\n',
            );
        }
        this.screenshots.set(name, screenshot);

        if (verifyLayout && this.suite.layouts) {
            this.assertScreenshotCarLayout(name);
        }

        return screenshot;
    }

    assertScreenshotCarLayout(name) {
        const screenshot = this.screenshots.get(name);
        if (screenshot?.layoutProof?.layout !== this.carLayout)
            throw new Error(
                `Expected ${this.carLayout} layout in ${name}: ${JSON.stringify(screenshot?.layoutProof ?? null)}`,
            );
    }

    async dispatchDeepLink(requestType, query, expectedMarker) {
        const outputStart = this.metroOutput.length;
        const url = `${product.scheme}://e2e-mocks?autoPlayRequestType=${encodeURIComponent(requestType)}&query=${encodeURIComponent(query)}`;
        const remote = `am start -a android.intent.action.VIEW -d "${url}" ${this.suite.appId}`;
        this.adb(['shell', remote]);
        const marker =
            expectedMarker ??
            (requestType === 'presence'
                ? query === 'reset'
                    ? '[E2E] presence-limits-reset'
                    : '[E2E] presence-drive-started'
                : requestType === 'search'
                  ? '[Android Auto] place-search-completed'
                  : requestType === 'directions'
                    ? '[Android Auto] route-choices-presented'
                    : '[Android Auto] navigation-start-requested');
        await this.waitForMetroMarker(marker, outputStart, 60000);

        if (requestType === 'directions') {
            await this.waitFor(
                () =>
                    /["']?routeChoiceCount["']?\s*:\s*2\b/.test(
                        this.metroOutput.slice(outputStart),
                    ),
                'two Android Auto route choices',
                10000,
            );
        }
    }

    setEmulatorLocation({ latitude, longitude, velocityKnots }) {
        const args = ['emu', 'geo', 'fix', String(longitude), String(latitude)];
        if (Number.isFinite(velocityKnots) && velocityKnots >= 0) {
            args.push('0', '8', String(velocityKnots));
        }
        this.adb(args);
    }

    async replaySavedRoute(step) {
        const routePath = resolve(dirname(this.suitePath), step.file);
        const source = readFileSync(routePath, 'utf8');
        const route = parseEmulatorRoute(JSON.parse(source));
        const fixes = buildEmulatorRouteReplay(route, step);
        this.report(
            `Replaying ${route.name}: ${fixes[0].atMs}-${fixes.at(-1).atMs} ms through emulator GPS`,
        );
        writeFileSync(join(this.runDirectory, 'replayed-route.json'), source);
        if (!this.emulatorGpsClient) {
            this.emulatorGpsClient = await createEmulatorGpsClient({
                serial: this.serial,
                androidSdkRoot: this.androidSdkRoot,
                discoveryDirectory:
                    this.environment.ANDROID_AUTO_E2E_EMULATOR_DISCOVERY_DIR,
            });
        }
        await replayEmulatorRoute(fixes, {
            sendFix: async (fix) => {
                await this.setEmulatorRouteLocation(fix);
                const capture = step.cameraStability;
                if (
                    capture &&
                    fix.atMs >= capture.fromMs &&
                    fix.atMs <= capture.toMs &&
                    (fix.atMs - capture.fromMs) % capture.intervalMs === 0
                ) {
                    const name = `confirmation-frame-${fix.atMs}`;
                    await this.captureScreenshot(name, {
                        recognizeText: false,
                    });
                    this.confirmationCameraFrames.push(name);
                }
            },
            wait: delay,
        });
        const finalFix = fixes.at(-1);
        await this.waitFor(
            () =>
                androidGpsMatchesRouteFix(
                    getAndroidGpsLocation(
                        this.adb(['shell', 'dumpsys', 'location'], {
                            logOutput: false,
                        }).stdout,
                    ),
                    finalFix,
                ),
            'Android GPS position, speed and bearing to match the replay endpoint',
            10000,
        );
        this.report(`Verified Android GPS at route time ${finalFix.atMs} ms`);
    }

    async resetLiveGpsDrive() {
        this.confirmationCameraFrames = [];
        this.confirmationCameraOutputStart = this.metroOutput.length;
        const outputStart = this.metroOutput.length;
        this.adb([
            'shell',
            'am',
            'start',
            '-a',
            'android.intent.action.VIEW',
            '-d',
            `${product.scheme}://e2e-mocks?liveGpsDrive=reset`,
            this.suite.appId,
        ]);
        await this.waitForMetroMarker(
            '[E2E] live-gps-drive-reset',
            outputStart,
            15000,
        );
    }

    setEmulatorRouteLocation(fix) {
        return this.emulatorGpsClient.setLocation(fix);
    }

    async assertPhoneScorecardCrossings(expectedCount) {
        await this.wakePhone();
        this.adb([
            'shell',
            'am',
            'start',
            '-W',
            '-a',
            'android.intent.action.VIEW',
            '-d',
            `${product.scheme}://scorecard`,
            this.suite.appId,
        ]);
        let observedCount = 'not visible';
        try {
            await this.waitFor(
                () => {
                    const crossingNode = findNodeByResourceId(
                        this.dumpUi(),
                        'scorecard-stat-crossings',
                    );
                    observedCount = crossingNode?.text ?? 'not visible';

                    return observedCount === String(expectedCount);
                },
                'phone Scorecard crossing count ' + expectedCount,
                30000,
            );
        } catch (error) {
            throw new Error(`${error.message}; observed ${observedCount}`);
        }
        this.report(
            'Phone Scorecard shows ' + expectedCount + ' route-free crossing',
        );
    }

    async assertOcr(
        name,
        {
            contains = [],
            notContains = [],
            timeout = 20000,
            retryDelayMilliseconds = 1000,
        } = {},
    ) {
        let screenshot = this.screenshots.get(name);

        if (!screenshot) {
            throw new Error(`Screenshot was not captured: ${name}`);
        }

        const deadline = Date.now() + timeout;
        let failure;

        while (true) {
            failure = getOCRAssertionFailure(screenshot.ocr, {
                contains,
                notContains,
            });

            if (!failure) {
                return;
            }

            if (Date.now() >= deadline) {
                throw new Error(
                    `${failure} in ${screenshot.imagePath}. OCR:\n${screenshot.ocr}`,
                );
            }

            await delay(retryDelayMilliseconds);
            screenshot = await this.captureScreenshot(name, {
                verifyLayout: screenshot.verifyLayout !== false,
            });
        }
    }

    mapCropMeanLuminance(name) {
        const screenshot = this.screenshots.get(name);

        if (!screenshot) {
            throw new Error(`Screenshot was not captured: ${name}`);
        }

        const { height, width, x, y } = this.currentMapCrop();
        const result = this.run(this.ocrBinary, [
            '--mean-luminance',
            screenshot.imagePath,
            String(x),
            String(y),
            String(width),
            String(height),
        ]);
        const luminance = Number(result.stdout.trim());

        if (!Number.isFinite(luminance) || luminance < 0 || luminance > 1) {
            throw new Error(
                `Invalid map crop luminance for ${name}: ${result.stdout.trim()}`,
            );
        }

        return luminance;
    }

    mapCropPixelDifference(firstName, secondName) {
        const first = this.screenshots.get(firstName);
        const second = this.screenshots.get(secondName);

        if (!first || !second) {
            throw new Error(
                `Screenshots were not captured: ${firstName}, ${secondName}`,
            );
        }

        const { height, width, x, y } = this.currentMapCrop();
        const result = this.run(this.ocrBinary, [
            '--mean-pixel-difference',
            first.imagePath,
            second.imagePath,
            String(x),
            String(y),
            String(width),
            String(height),
        ]);
        const difference = Number(result.stdout.trim());

        if (!Number.isFinite(difference) || difference < 0 || difference > 1) {
            throw new Error(
                `Invalid map crop pixel difference for ${firstName}, ${secondName}: ${result.stdout.trim()}`,
            );
        }

        return difference;
    }

    assertMapCropsDiffer(firstName, secondName) {
        const difference = this.mapCropPixelDifference(firstName, secondName);
        this.report(
            `Map crop pixel difference ${firstName}, ${secondName}=${difference.toFixed(4)}`,
        );
        const failure = getMapCropPixelDifferenceAssertionFailure(difference);

        if (failure) {
            throw new Error(failure);
        }
    }

    async assertPuckIsVisible(name) {
        await this.waitFor(
            async () => {
                const proof = this.puckVisibilityProof(name);
                if (proof.visible === true) {
                    this.report(
                        `Verified visible user puck in ${name} (${proof.bodyPixels ?? proof.bluePixels} body pixels, ${proof.outlinePixels} outline pixels)`,
                    );
                    return true;
                }
                await this.captureScreenshot(name);
                return false;
            },
            `visible user puck in ${name}`,
            20000,
        );
    }

    assertConfirmationCameraStable() {
        const marker = '[E2E] presence-camera-released ';
        const line = this.metroOutput
            .slice(this.confirmationCameraOutputStart ?? 0)
            .split('\n')
            .find((line) => line.includes(marker));
        const proof = line
            ? JSON.parse(line.slice(line.indexOf(marker) + marker.length))
            : null;
        const failure = getConfirmationCameraStabilityAssertionFailure(proof);
        if (failure) throw new Error(failure);
        if (this.confirmationCameraFrames.length < 6)
            throw new Error('Missing continuous DHU confirmation frames.');
        let maximumDifference = 0;
        const baseline = this.confirmationCameraFrames[0];
        for (const frame of this.confirmationCameraFrames) {
            maximumDifference = Math.max(
                maximumDifference,
                this.mapCropPixelDifference(baseline, frame),
            );
        }
        if (maximumDifference > 0.01)
            throw new Error(
                `Confirmation map moved between DHU frames: ${maximumDifference.toFixed(4)}`,
            );
        this.report(
            `Verified confirmation camera held the ALPR (${proof.samples} native movement samples, ${this.confirmationCameraFrames.length} DHU frames, maximum pixel difference ${maximumDifference.toFixed(4)})`,
        );
    }

    puckVisibilityProof(name) {
        const screenshot = this.screenshots.get(name);
        if (!screenshot)
            throw new Error(`Screenshot was not captured: ${name}`);
        const { x, y, width, height } =
            this.suite.layouts?.[this.carLayout]?.puckCrop ??
            this.suite.puckCrop ??
            DEFAULT_PUCK_CROP;
        const result = this.run(this.ocrBinary, [
            product.slug === 'navigator' ? '--sage-puck-pixels' : '--puck-pixels',
            screenshot.imagePath,
            String(x),
            String(y),
            String(width),
            String(height),
        ]);
        const proof = JSON.parse(result.stdout);
        return proof;
    }

    async setCarLayout(layout) {
        if (!['dashboard', 'fullscreen'].includes(layout))
            throw new Error(`Unknown car layout: ${layout}`);
        const name = `layout-${layout}`;
        const screenshot = await this.captureScreenshot(name, {
            verifyLayout: false,
        });
        if (
            !['dashboard', 'fullscreen'].includes(
                screenshot.layoutProof?.layout,
            )
        )
            throw new Error(
                `Unrecognized Android Auto host layout: ${JSON.stringify(screenshot.layoutProof)}`,
            );
        if (screenshot.layoutProof.layout !== layout) {
            this.tapDhu(
                this.suite?.layouts?.[layout]?.activateTap ??
                    (layout === 'fullscreen'
                        ? { x: 40, y: 260 }
                        : { x: 40, y: 675 }),
            );
            await delay(1500);
            await this.captureScreenshot(name, { verifyLayout: false });
        }
        this.carLayout = layout;
        this.assertScreenshotCarLayout(name);
        await this.ensureMapCropIsVisible(name);
        await this.assertPuckIsVisible(name);
        this.report(`Verified ${layout} map layout`);
    }

    async tapOcrAction(step) {
        let screenshot = this.screenshots.get(step.screenshot);
        if (!screenshot)
            throw new Error(`Screenshot was not captured: ${step.screenshot}`);
        if (
            (step.exact || step.match) &&
            Date.now() - screenshot.capturedAt > 1500
        ) {
            screenshot = await this.captureScreenshot(step.screenshot, {
                verifyLayout: screenshot.verifyLayout !== false,
            });
        }
        const target =
            step.exact || step.match
                ? findAndroidAutoText(screenshot, step)
                : screenshot.textBounds?.find((observation) =>
                      observation.text
                          .toLowerCase()
                          .includes(step.text.toLowerCase()),
                  );
        if (!target) {
            throw new Error(`Text was not found in screenshot: ${step.text}`);
        }
        const outputStart = this.metroOutput.length;
        this.tapDhu(target);
        if (step.waitForMetro)
            await this.waitForMetroMarker(
                step.waitForMetro,
                outputStart,
                step.timeout ?? 2000,
            );
        if (step.waitForPresentation)
            await this.waitForMetroMarker(
                step.waitForPresentation,
                outputStart,
                10000,
            );
    }

    assertPresenceReports(step) {
        const marker = '[E2E] presence-report-queued ';
        const reports = this.metroOutput
            .split('\n')
            .filter((line) => line.includes(marker))
            .map((line) =>
                JSON.parse(line.slice(line.indexOf(marker) + marker.length)),
            );
        if (
            reports.length !== step.count ||
            reports.some(
                (report, index) =>
                    report.count !== index + 1 ||
                    report.osmNodeId !== step.osmNodeId ||
                    report.response !== 'not_there' ||
                    report.platform !== 'android_auto',
            )
        ) {
            throw new Error(
                `Unexpected queued presence reports: ${JSON.stringify(reports)}`,
            );
        }
        this.report(
            `Verified ${step.count} queued reports for mapped ALPR ${step.osmNodeId}`,
        );
    }

    async ensureMapCropIsVisible(
        name,
        { retryDelayMilliseconds = 1000, timeout = 20000 } = {},
    ) {
        const deadline = Date.now() + timeout;

        while (true) {
            const luminance = this.mapCropMeanLuminance(name);
            const failure = getMapSurfaceVisibilityAssertionFailure(luminance);
            this.report(`Map crop visibility ${name}=${luminance.toFixed(4)}`);

            if (!failure) {
                return luminance;
            }

            if (Date.now() >= deadline) {
                throw new Error(failure);
            }

            await delay(retryDelayMilliseconds);
            await this.captureScreenshot(name);
        }
    }

    async assertMapThemeContrast(
        dayName,
        nightName,
        { recapture, retryDelayMilliseconds = 1000, timeout = 20000 } = {},
    ) {
        const deadline = Date.now() + timeout;

        while (true) {
            const dayLuminance = this.mapCropMeanLuminance(dayName);
            const nightLuminance = this.mapCropMeanLuminance(nightName);
            const invisibleCrop = [
                [dayName, dayLuminance],
                [nightName, nightLuminance],
            ].find(([, luminance]) =>
                getMapSurfaceVisibilityAssertionFailure(luminance),
            );

            if (invisibleCrop) {
                const [name, luminance] = invisibleCrop;
                const failure =
                    getMapSurfaceVisibilityAssertionFailure(luminance);

                if (recapture !== name || Date.now() >= deadline) {
                    throw new Error(failure);
                }

                await this.ensureMapCropIsVisible(name, {
                    retryDelayMilliseconds,
                    timeout: Math.max(0, deadline - Date.now()),
                });
                continue;
            }

            const difference = dayLuminance - nightLuminance;
            this.report(
                `Map theme contrast ${dayName}=${dayLuminance.toFixed(4)} ${nightName}=${nightLuminance.toFixed(4)} difference=${difference.toFixed(4)}`,
            );
            const failure = getMapThemeContrastAssertionFailure(
                dayLuminance,
                nightLuminance,
            );

            if (!failure) {
                return;
            }

            if (!recapture || Date.now() >= deadline) {
                throw new Error(failure);
            }

            await delay(retryDelayMilliseconds);
            await this.captureScreenshot(recapture);
        }
    }

    async wakePhone() {
        this.adb(['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP']);
        this.adb(['shell', 'wm', 'dismiss-keyguard'], { allowFailure: true });
        await this.waitFor(
            () => builtInDisplayHasState(this.displayDump(), 'ON'),
            'built-in phone display to turn on',
            10000,
        );
        this.phoneSleeping = false;
    }

    async autoPlayCommand(command, parameters = {}) {
        const offset = this.metroOutput.length;
        const query = new URLSearchParams({ command, ...parameters });
        const url = `${product.scheme}://e2e-android-auto?${query}`;
        this.adb([
            'shell',
            `am start -a android.intent.action.VIEW -d "${url}" ${this.suite.appId}`,
        ]);
        const markers = {
            seed: 'seeded',
            reset: 'ui-reset',
            locations: 'locations-set ',
            state: 'state ',
            'route-render': 'route-render ',
        };
        const marker =
            command === 'search'
                ? '[Android Auto] search-results-presented'
                : `[E2E] android-auto-${markers[command]}`;
        await this.waitForMetroMarker(marker, offset, 60000);
        if (['state', 'route-render'].includes(command)) {
            const line = stripVTControlCharacters(
                this.metroOutput.slice(offset),
            )
                .split('\n')
                .findLast((line) => line.includes(marker));
            const snapshot = JSON.parse(
                line.slice(line.indexOf(marker) + marker.length),
            );
            if (command === 'state') this.autoPlayState = snapshot;
            return snapshot;
        }
    }

    async assertAutoPlayState(expected) {
        let actual;
        await this.waitFor(
            async () => {
                actual = await this.autoPlayCommand('state');
                if (actual.errorText)
                    throw new Error(`Android Auto: ${actual.errorText}`);
                return autoPlayStateMatches(actual, expected);
            },
            `Android Auto state ${JSON.stringify(expected)}`,
            45000,
        );
        return actual;
    }

    async dictateSearch({ query, outcome }) {
        const recordings = { Walmart: 'walmart', 'Taco Bell': 'taco-bell' };
        const recording = outcome === 'silence' ? 'silence' : recordings[query];
        if (query && !recording)
            throw new Error(`Missing voice recording for ${query}`);
        const since = this.adb(['shell', 'date', '+%s.%N']).stdout.trim();
        const recognitionLog = () =>
            this.adb(
                [
                    'logcat',
                    '-d',
                    '-T',
                    since,
                    '-e',
                    'RecognitionService#on|Sent microphone (open|close) request|Session Cancel Trigger:|no speech - erroring|Remote call ON_SEARCH_.* failed|ANR API: ON_SEARCH_',
                    'adbd:S',
                    '*:I',
                ],
                { logOutput: false },
            ).stdout;
        this.voiceSearchOffset = this.metroOutput.length;
        const bounds = this.currentAppBounds();
        this.tapDhu(
            bounds.controls?.searchMicrophone ?? {
                x: bounds.x + bounds.width - 130,
                y: bounds.y + 40,
            },
        );
        const microphoneIsOpen = () => {
            const log = recognitionLog();
            return (
                log.lastIndexOf('RecognitionService#onMicrophoneOpened') >
                    log.lastIndexOf(
                        'RecognitionService#onMicrophoneCloseRequested',
                    ) &&
                log.lastIndexOf('Sent microphone open request') >
                    log.lastIndexOf('Sent microphone close request')
            );
        };
        await this.waitFor(
            microphoneIsOpen,
            'Android Auto search-field microphone to begin listening',
            12000,
        );
        // Both signals originate on the phone. The DHU still has to receive
        // the open request before mic play can feed this recording session.
        if (outcome === 'cancel') {
            await this.waitFor(
                async () => {
                    const { layoutProof } = await this.captureScreenshot(
                        'voice-listening',
                        {
                            verifyLayout: false,
                            recognizeText: false,
                        },
                    );
                    return (
                        layoutProof.gridDots === 0 &&
                        layoutProof.dashboardButtons === 0
                    );
                },
                'the listening overlay to cover the Android Auto launcher control',
                5000,
            );
            if (!microphoneIsOpen())
                throw new Error(
                    'The recognizer closed before the DHU could deliver the voice input.',
                );
            this.tapDhu({ x: bounds.x + 24, y: bounds.y + bounds.height / 2 });
        } else if (recording) {
            await delay(500);
            if (!microphoneIsOpen())
                throw new Error(
                    'The car microphone closed before fixture playback.',
                );
            this.sendDhu(`mic play .android-auto/voice/${recording}.wav`);
        }
        let framesReceived;
        await this.waitFor(
            () => {
                const log = recognitionLog();
                framesReceived = log.match(
                    /Sent microphone close request, frames received (\d+)/,
                )?.[1];
                return (
                    log.includes(
                        'RecognitionService#onMicrophoneCloseRequested',
                    ) && framesReceived !== undefined
                );
            },
            'Android Auto to close its microphone',
            30000,
        );
        const log = recognitionLog();
        if (log.includes('Session Cancel Trigger: HARDWARE_BUTTON_CLICKED')) {
            throw new Error(
                'The DHU microphone playback command canceled the transcription session.',
            );
        }
        if (recording && Number(framesReceived) === 0) {
            throw new Error(
                `Android Auto received no microphone audio frames for ${recording}.wav. Check the DHU audio input.`,
            );
        }
        const noSpeech = log.includes('no speech - erroring');
        const dismissedByTap = log.includes(
            'Session Cancel Trigger: SCRIM_CLICKED',
        );
        if (outcome === 'cancel' && !dismissedByTap) {
            throw new Error(
                'Android Auto did not acknowledge the tap as a voice cancellation.',
            );
        }
        if (outcome === 'silence' && (!noSpeech || dismissedByTap)) {
            throw new Error(
                'Recognition ended without confirming the no-speech outcome.',
            );
        }
        const betweenDrives =
            this.environment?.ANDROID_AUTO_E2E_SUITE === 'between-drives';
        // The two-drive test audits host errors after checking both visible previews.
        if (!betweenDrives) {
            this.assertSearchCallbacksHealthy(log);
        }
        if (!query) {
            // The fading scrim can still show saved places from before dictation.
            await this.waitFor(
                async () => {
                    const { layoutProof } = await this.captureScreenshot(
                        'voice-overlay-dismissed',
                        { verifyLayout: false, recognizeText: false },
                    );
                    return layoutProof.layout === this.carLayout;
                },
                `the ${this.carLayout} layout to return after dictation`,
                10000,
            );
        } else if (betweenDrives) {
            const appPid = this.processId(this.suite.appId);
            await this.waitFor(() => {
                const output = this.adb(
                    [
                        'logcat',
                        '-d',
                        '-T',
                        since,
                        '--pid',
                        appPid,
                        '-v',
                        'raw',
                        'ReactNativeJS:I',
                        '*:S',
                    ],
                    { logOutput: false },
                ).stdout;
                const submissions = [
                    ...output.matchAll(
                        /\[Android Auto\] search-results-presented['"]?,?\s+\{\s*['"]?query['"]?:\s*['"]([^'"]+)['"],\s*['"]?resultCount['"]?:\s*(\d+)/g,
                    ),
                ];
                const last = submissions.at(-1);
                return (
                    last?.[1].toLowerCase() === query.toLowerCase() &&
                    Number(last[2]) > 0
                );
            }, `submitted matches for "${query}" from app process ${appPid}`);
        } else {
            await this.waitFor(
                () => {
                    const events = voiceSearchEvents(
                        this.metroOutput.slice(this.voiceSearchOffset),
                    );
                    const final = events.findLast(
                        ({ action }) => action === 'search-results-presented',
                    );
                    if (
                        final?.query?.toLowerCase() === query.toLowerCase() &&
                        final.resultCount > 0
                    )
                        return true;
                    const last = events.at(-1);
                    if (last)
                        throw new Error(
                            `Last app callback was ${last.action} for "${last.query}" (${last.resultCount} results)`,
                        );
                    return false;
                },
                `fresh submitted results for the spoken query "${query}"`,
                30000,
            );
        }
    }

    currentAppBounds() {
        const bounds = this.suite.layouts?.[this.carLayout]?.appBounds;
        if (!bounds)
            throw new Error(
                `Missing Android Auto app bounds for ${this.carLayout}`,
            );
        return bounds;
    }

    async parkedSearchPoint(bounds) {
        const icon = join(
            EXPO_DIRECTORY,
            '.android-auto/voice/search-control.png',
        );
        let selected;
        await this.waitFor(
            async () => {
                const header = await this.captureScreenshot(
                    'parked-search-header',
                    { verifyLayout: false },
                );
                selected = JSON.parse(
                    this.run(
                        this.ocrBinary,
                        [
                            '--find-icon',
                            header.imagePath,
                            icon,
                            ...[bounds.x, bounds.y, bounds.width, 96].map(
                                String,
                            ),
                        ],
                        { logOutput: false },
                    ).stdout,
                );
                if (selected) return true;
                const dismiss = header.textBounds.find(
                    (item) => item.text.trim().toLowerCase() === 'ok',
                );
                if (dismiss) this.tapDhu(dismiss);
                await this.runStep({ type: 'tapMap' });
                return false;
            },
            'the visible magnifier on the parked map',
            20000,
        );
        return selected;
    }

    async dragDisplay(from, to) {
        const bounds = this.currentAppBounds();
        const display = findAndroidAutoInputDisplay(this.displayDump());
        const coordinates = [from, to].flatMap(([x, y]) => [
            Math.round(bounds.width * x),
            Math.round(bounds.height * y),
        ]);
        if (
            !coordinates.every(
                (value, index) =>
                    Number.isFinite(value) &&
                    value >= 0 &&
                    value < (index % 2 === 0 ? display.width : display.height),
            )
        ) {
            throw new Error('Drag is outside the Android Auto input display');
        }
        this.report(
            `Direct Android Auto touch: display=${display.id}, ${coordinates.join(',')}`,
        );
        this.adb([
            'shell',
            'input',
            'touchscreen',
            '-d',
            String(display.id),
            'swipe',
            ...coordinates.map(String),
            '600',
        ]);
    }

    async assertMapAppearanceChanged(step) {
        await this.waitFor(
            async () => {
                await this.captureScreenshot(step.after);
                return (
                    this.mapCropPixelDifference(step.before, step.after) >=
                    MINIMUM_MAP_CROP_PIXEL_DIFFERENCE
                );
            },
            `visible map appearance change: ${step.before} to ${step.after}`,
            20000,
        );
    }

    async assertNavigationUI(name) {
        const actual = await this.assertAutoPlayState({
            isNavigating: true,
            maneuverText: { nonempty: true },
        });
        await this.waitFor(
            async () => {
                const shot = await this.captureScreenshot(name);
                return (
                    getAndroidAutoNavigationUIFailure(
                        shot,
                        actual,
                        this.currentAppBounds(),
                    ) === null
                );
            },
            'visible Android Auto maneuver, arrival, remaining time and distance',
            20000,
        );
    }

    async runStep(step) {
        if (
            this.suite.mapApiMocks === false &&
            ['deepLink', 'scorecardDriveScenario', 'autoDrive'].includes(
                step.type,
            )
        ) {
            throw new Error(
                'Live GPS replay cannot enable mocked routes or internal auto-drive.',
            );
        }
        switch (step.type) {
            case 'connectLandscape':
                this.suitePath = DEFAULT_SUITE;
                this.suite = {
                    ...loadSuite(DEFAULT_SUITE),
                    name: this.suite.name,
                    tests: this.suite.tests,
                };
                this.dhuConfig = join(
                    EXPO_DIRECTORY,
                    'config',
                    'android-auto-dhu.ini',
                );
                await this.startDhu();
                await this.focusCarMap();
                await this.waitFor(
                    () => this.serviceRunning(),
                    'landscape car service',
                    45000,
                );
                await this.assertAutoPlayState({ isNavigating: false });
                break;
            case 'dhu': {
                const outputStart = this.metroOutput.length;
                this.sendDhu(step.command);

                if (step.waitForMetro) {
                    await this.waitForMetroMarker(
                        step.waitForMetro,
                        outputStart,
                        step.timeout,
                    );
                }
                break;
            }
            case 'captureRouteOverviewBaseline':
                this.routeOverviewBaseline = await captureRouteOverviewBaseline(
                    () => this.autoPlayCommand('route-render'),
                );
                return;
            case 'assertRouteOverview':
                return assertRouteOverview({
                    name: step.name,
                    evidenceName: `${this.carLayout}-${step.name}`,
                    baseline: this.routeOverviewBaseline,
                    sample: () => this.autoPlayCommand('route-render'),
                    capture: (name) =>
                        this.captureScreenshot(name, { verifyLayout: false }),
                    // Mapbox retains the full canvas behind Dashboard widgets;
                    // host insets describe the exposed map slot.
                    appBounds: () => this.suite.layouts.fullscreen.appBounds,
                    routeColors: product.slug === 'navigator' ? { ideal: [111, 156, 131], direct: [92, 132, 174] } : undefined,
                    directory: this.runDirectory,
                    report: (message) => this.report(message),
                    runPixelProbe: (shot, probe) => {
                        const file = join(
                            this.runDirectory,
                            `${this.carLayout}-${step.name}-pixel-probe.json`,
                        );
                        writeFileSync(file, JSON.stringify(probe));
                        return JSON.parse(
                            this.run(this.ocrBinary, [
                                '--route-pixels',
                                shot.imagePath,
                                file,
                            ]).stdout,
                        );
                    },
                });
            case 'assertAutoPlayState':
                await this.assertAutoPlayState(step.expected);
                break;
            case 'setPrimaryLocations':
                await this.autoPlayCommand('locations', {
                    locations: step.locations,
                });
                break;
            case 'resetUI':
                await this.autoPlayCommand('reset');
                break;
            case 'recognizedSearch':
                await this.autoPlayCommand('search', { query: step.query });
                break;
            case 'dictateSearch':
                await this.dictateSearch(step);
                break;
            case 'reconnectAfterAppExit':
                await this.reconnectAfterAppExit();
                break;
            case 'recordFirstDriveProcesses': {
                const host = this.processId(ANDROID_AUTO_PROJECTION);
                const firstApp = this.processId(this.suite.appId);
                if (!host || !firstApp)
                    throw new Error(
                        'Both Android Auto and the navigation app must be running on the first drive',
                    );
                this.driveProcesses = {
                    host,
                    firstApp,
                    since: this.adb(['shell', 'date', '+%s.%N']).stdout.trim(),
                };
                break;
            }
            case 'verifyDriveProcesses':
                this.verifyDriveProcesses();
                this.assertSearchCallbacksHealthy(
                    this.adb(
                        [
                            'logcat',
                            '-d',
                            '-T',
                            this.driveProcesses.since,
                            'CarApp.H.Tem:E',
                            '*:S',
                        ],
                        { logOutput: false },
                    ).stdout,
                );
                break;
            case 'restartAppWhileSearching': {
                const pid = (name) =>
                    this.adb(['shell', 'pidof', name], {
                        logOutput: false,
                    }).stdout.trim();
                const projection =
                    'com.google.android.projection.gearhead:projection';
                const hostPid = pid(projection);
                const appPid = pid(this.suite.appId);
                const outputStart = await this.launchApp({ restart: true });
                // Open the restarted app as a driver would from the launcher. Keep
                // the DHU connection alive across the entire restart and dictation.
                this.sendDhu('keycode navigation');
                await this.waitForCarAppReady(outputStart);
                if (
                    !appPid ||
                    pid(this.suite.appId) === appPid ||
                    !hostPid ||
                    pid(projection) !== hostPid
                ) {
                    throw new Error(
                        'Expected only the phone app process to restart',
                    );
                }
                await this.setCarLayout(this.carLayout);
                break;
            }
            case 'assertVoiceSearchRow':
                await this.waitFor(
                    async () => {
                        const shot = await this.captureScreenshot(
                            'voice-results',
                            { verifyLayout: false },
                        );
                        if (
                            getOCRAssertionFailure(shot.ocr, {
                                notContains: [
                                    'Searching',
                                    ...(step.previousQuery
                                        ? [step.previousQuery]
                                        : []),
                                ],
                            })
                        )
                            return false;
                        return findAndroidAutoText(shot, {
                            match: 'result',
                            text: step.query,
                        });
                    },
                    `a selectable result row for "${step.query}"`,
                    20000,
                );
                break;
            case 'assertNoVoiceSearchResults': {
                const events = voiceSearchEvents(
                    this.metroOutput.slice(this.voiceSearchOffset),
                );
                if (events.length)
                    throw new Error(
                        `Unexpected search after empty voice input: ${JSON.stringify(events)}`,
                    );
                break;
            }
            case 'waitForMetro':
                await this.waitForMetroMarker(
                    step.marker,
                    this.scenarioOffset ?? 0,
                    step.timeout ?? 30000,
                );
                break;
            case 'hostBack':
                this.tapDhu({
                    x: this.currentAppBounds().x + 44,
                    y: this.currentAppBounds().y + 40,
                });
                await delay(500);
                break;
            case 'tapControl': {
                if (step.expectText) {
                    let attempts = 0;
                    await this.waitFor(
                        async () => {
                            const shot = await this.captureScreenshot(
                                `opened-${step.name}`,
                                { verifyLayout: false },
                            );
                            if (
                                !getOCRAssertionFailure(shot.ocr, {
                                    contains: step.expectText,
                                })
                            )
                                return true;
                            if (attempts >= 3) return false;
                            attempts++;
                            await this.runStep({
                                ...step,
                                expectText: null,
                                rootMapVisible:
                                    attempts === 1 &&
                                    !getOCRAssertionFailure(shot.ocr, {
                                        contains: ['SPEED', 'LIMIT'],
                                    }),
                            });
                            return false;
                        },
                        `native ${step.name} panel (alerts can intercept a tap)`,
                        20000,
                    );
                    return;
                }
                const actual = step.useParkedControls
                    ? this.autoPlayState
                    : await this.autoPlayCommand('state');
                if (
                    step.name === 'search' &&
                    actual.statusLabel === 'Search' &&
                    !step.rootMapVisible
                ) {
                    return;
                }
                if (step.name !== 'searchMap')
                    await this.runStep({ type: 'tapMap' });
                const shot = await this.captureScreenshot(
                    `before-${step.name}`,
                    {
                        verifyLayout: false,
                    },
                );
                if (
                    /\balpr\b/i.test(shot?.ocr || '') &&
                    /\bahead\b/i.test(shot.ocr)
                ) {
                    const dismiss = shot.textBounds?.find(
                        ({ text }) => text.trim().toLowerCase() === 'ok',
                    );
                    if (dismiss) {
                        this.tapDhu(dismiss);
                        await delay(400);
                        await this.runStep({ type: 'tapMap' });
                        await delay(300);
                    }
                }
                if (actual.isNavigating) {
                    // Native controls can auto-hide while OCR processes the
                    // captured frame. Reveal them immediately before input.
                    await this.runStep({ type: 'tapMap' });
                    await delay(150);
                }
                const bounds = this.currentAppBounds();
                const offset = this.metroOutput.length;
                const point =
                    bounds.controls?.[step.name] ??
                    (step.useParkedControls
                        ? await this.parkedSearchPoint(bounds)
                        : getAndroidAutoControlPoint(
                              bounds,
                              step.name,
                              actual,
                          ));
                this.tapDhu(point);
                if (step.waitForMetro)
                    await this.waitForMetroMarker(
                        step.waitForMetro,
                        offset,
                        10000,
                    );
                break;
            }
            case 'dragMap':
                await this.dragDisplay(step.from, step.to);
                break;
            case 'scrollList':
                await this.dragDisplay(
                    step.from || [0.5, 0.8],
                    step.to || [0.5, 0.25],
                );
                break;
            case 'dismissSearchKeyboard':
                if (androidAutoKeyboardIsVisible(this.displayDump())) {
                    let hide;
                    await this.waitFor(
                        async () => {
                            if (
                                !androidAutoKeyboardIsVisible(
                                    this.displayDump(),
                                )
                            )
                                return true;
                            const keyboard = await this.captureScreenshot(
                                'saved-list-keyboard',
                                {
                                    verifyLayout: false,
                                    recognizeKeyboard: true,
                                },
                            );
                            hide = getAndroidAutoKeyboardDismissPoint(keyboard);
                            return true;
                        },
                        'visible Android Auto keyboard hide button',
                        10000,
                    );
                    if (hide) this.tapDhu(hide);
                    await this.waitFor(
                        () => !androidAutoKeyboardIsVisible(this.displayDump()),
                        'Android Auto search keyboard to close',
                        10000,
                    );
                    this.report(
                        'Dismissed native Android Auto search keyboard',
                    );
                }
                break;
            case 'enterSearchText': {
                const shot = await this.captureScreenshot('keyboard-field', {
                    verifyLayout: false,
                    recognizeKeyboard: true,
                });
                const target = findAndroidAutoText(shot, {
                    text: 'Where to?',
                    exact: true,
                });
                this.tapDhu(target);
                let points;
                await this.waitFor(
                    async () => {
                        const keyboard = await this.captureScreenshot(
                            'keyboard-visible',
                            { verifyLayout: false, recognizeKeyboard: true },
                        );
                        try {
                            points = getAndroidAutoKeyboardPoints(
                                keyboard,
                                step.text,
                            );
                            return true;
                        } catch {
                            return false;
                        }
                    },
                    'native Android Auto keyboard keys',
                    20000,
                );
                for (const point of points) {
                    this.tapDhu(point);
                    await delay(120);
                }
                break;
            }
            case 'assertMapAppearanceChanged':
                await this.assertMapAppearanceChanged(step);
                break;
            case 'assertNavigationUI':
                await this.assertNavigationUI(step.name);
                break;
            case 'sleep':
                await delay(step.milliseconds);
                break;
            case 'tapMap': {
                const { x, y, width, height } = this.currentMapCrop();
                this.tapDhu({ x: x + width / 2, y: y + height / 2 });
                break;
            }
            case 'screenshot':
                await this.captureScreenshot(step.name, {
                    verifyLayout: step.verifyLayout !== false,
                });

                if (step.requireVisibleMapCrop) {
                    await this.ensureMapCropIsVisible(step.name, step);
                }
                break;
            case 'assertOcr':
                await this.assertOcr(step.screenshot, step);
                break;
            case 'assertImagesDiffer': {
                const first = this.screenshots.get(step.first);
                const second = this.screenshots.get(step.second);

                if (!first || !second || first.hash === second.hash) {
                    throw new Error(
                        `Expected screenshots to differ: ${step.first}, ${step.second}`,
                    );
                }
                break;
            }
            case 'assertMapCropsDiffer':
                this.assertMapCropsDiffer(step.first, step.second);
                break;
            case 'assertMapThemeContrast':
                await this.assertMapThemeContrast(step.day, step.night, step);
                break;
            case 'assertService':
                await this.waitFor(
                    () => this.serviceRunning() === step.running,
                    `Android Auto service running=${step.running}`,
                    15000,
                );
                break;
            case 'deepLink':
                await this.dispatchDeepLink(
                    step.requestType,
                    step.query,
                    step.waitForMetro,
                );
                break;
            case 'geoFix':
                this.setEmulatorLocation(step);
                break;
            case 'replayRoute':
                await this.replaySavedRoute(step);
                break;
            case 'resetLiveGpsDrive':
                await this.resetLiveGpsDrive();
                break;
            case 'assertPuckVisible':
                await this.assertPuckIsVisible(step.screenshot);
                break;
            case 'assertConfirmationCameraStable':
                this.assertConfirmationCameraStable();
                break;
            case 'carLayout':
                await this.setCarLayout(step.layout);
                break;
            case 'tapOcr':
                await this.tapOcrAction(step);
                break;
            case 'assertPresenceReports':
                this.assertPresenceReports(step);
                break;
            case 'assertPhoneScorecardCrossings':
                await this.assertPhoneScorecardCrossings(step.count);
                break;

            case 'autoDrive': {
                const outputStart = this.metroOutput.length;
                this.adb([
                    'shell',
                    'dumpsys',
                    'activity',
                    'service',
                    this.suite.serviceComponent,
                    'AUTO_DRIVE',
                ]);

                if (step.waitForMetro) {
                    await this.waitForMetroMarker(
                        step.waitForMetro,
                        outputStart,
                        step.timeout,
                    );
                }
                break;
            }
            case 'phoneSleep':
                this.adb(['shell', 'input', 'keyevent', 'KEYCODE_SLEEP']);
                this.phoneSleeping = true;
                await this.waitFor(
                    () => builtInDisplayHasState(this.displayDump(), 'OFF'),
                    'built-in phone display to turn off',
                    10000,
                );
                break;
            case 'phoneWake':
                await this.wakePhone();
                break;
            case 'disconnect':
                await this.stopDhu();
                break;
            default:
                throw new Error(`Unknown Android Auto E2E step: ${step.type}`);
        }
    }

    async focusCarMap() {
        this.sendDhu(
            'keycode back; sleep 1; keycode navigation; sleep 2; dpad click; sleep 3',
        );
        await delay(7000);
        if (this.serviceRunning()) {
            return;
        }

        this.tapDhu(
            this.suite?.layouts?.dashboard?.activateTap ?? { x: 40, y: 675 },
        );
        await delay(1000);
        const launcher = await this.captureScreenshot('startup-launcher', {
            verifyLayout: false,
        });
        const launcherLabel = product.slug === 'navigator' ? /navigator/i : /drivers|flock|dev\s*[|il]?\s*dri/i;
        const app = launcher.textBounds.find(item => launcherLabel.test(item.text));
        if (!app) {
            throw new Error(
                `${product.name} is missing from the Android Auto launcher: ${launcher.ocr}`,
            );
        }
        this.tapDhu({ x: app.x, y: app.y });
    }

    processId(name) {
        const result = this.adb(['shell', 'pidof', name], {
            allowFailure: true,
            logOutput: false,
        });
        if (
            result.status === 1 &&
            !result.stdout.trim() &&
            !result.stderr.trim()
        )
            return '';
        if (result.status !== 0 || !/^\d+$/.test(result.stdout.trim()))
            throw new Error(
                `Cannot identify ${name}: ${result.stderr || result.stdout}`,
            );
        return result.stdout.trim();
    }

    verifyDriveProcesses() {
        const { host, firstApp, secondApp } = this.driveProcesses;
        const currentHost = this.processId(ANDROID_AUTO_PROJECTION);
        const currentApp = this.processId(this.suite.appId);
        if (
            currentHost !== host ||
            !currentApp ||
            currentApp === firstApp ||
            (secondApp && currentApp !== secondApp)
        )
            throw new Error(
                `Unexpected process after reconnect: Android Auto ${host} → ${currentHost}, app ${firstApp} → ${currentApp}`,
            );
        this.driveProcesses.secondApp = currentApp;
        this.report(
            `Between drives: Android Auto ${host}, app ${firstApp} → ${currentApp}`,
        );
    }

    async reconnectAfterAppExit() {
        const { host, firstApp } = this.driveProcesses;
        if (
            this.processId(ANDROID_AUTO_PROJECTION) !== host ||
            this.processId(this.suite.appId) !== firstApp
        )
            throw new Error('A process changed during the first drive');
        this.report(
            `First drive: Android Auto ${host}, app ${firstApp}. Disconnecting DHU.`,
        );
        await this.stopDhu();
        await this.waitFor(
            () => !this.serviceRunning(),
            'car service to unbind after disconnect',
        );
        this.adb(['shell', 'input', 'keyevent', 'KEYCODE_HOME']);
        this.adb([
            'shell',
            'am',
            'kill',
            '--user',
            'current',
            this.suite.appId,
        ]);
        // A location service can keep the disconnected development app above
        // am kill's cached-process threshold. Simulate reclamation under its UID.
        if (this.processId(this.suite.appId) === firstApp) {
            const killed = this.adb(
                ['shell', 'run-as', this.suite.appId, 'kill', '-9', firstApp],
                { allowFailure: true },
            );
            if (
                killed.status !== 0 &&
                this.processId(this.suite.appId) === firstApp
            )
                throw new Error(
                    `Could not end the disconnected app: ${killed.stderr || killed.stdout}`,
                );
        }
        await this.waitFor(
            () => !this.processId(this.suite.appId),
            'the disconnected navigation app process to exit',
        );
        if (this.processId(ANDROID_AUTO_PROJECTION) !== host)
            throw new Error('Android Auto exited between drives');
        this.report(
            'Confirmed the app process ended while Android Auto stayed alive',
        );
        await this.startDhu();
        await this.focusCarMap();
        await this.waitFor(
            () => this.serviceRunning(),
            'navigation service to start from the car',
        );
        this.verifyDriveProcesses();
        await this.setCarLayout(this.carLayout);
    }

    async connectCarApp() {
        const outputStart = await this.launchApp();
        await this.startDhu();
        await this.focusCarMap();
        await this.waitForCarAppReady(outputStart);
    }

    async prepareStationaryScenario(test) {
        this.setEmulatorLocation({
            ...(test.startAtRouteOrigin
                ? this.suite.location
                : this.suite.stationaryLocation || this.suite.location),
            velocityKnots: 0,
        });
        this.sendDhu('restrict none');
        await this.autoPlayCommand('reset');
        this.screenshots.clear();
        if (!this.preservesAppData) await this.autoPlayCommand('seed');
        const initialState = await this.assertAutoPlayState({
            ...(this.preservesAppData ? {} : { home: true, work: true }),
            isNavigating: false,
        });
        await this.setCarLayout(test.layout);
        if (
            initialState?.trackingState &&
            initialState.trackingState !== 'active'
        ) {
            await this.runStep({
                type: 'tapControl',
                name: 'recenter',
            });
            await this.assertAutoPlayState({
                trackingState: 'active',
            });
        }
    }

    async runSuite() {
        const voiceFailures = [];
        for (const [index, test] of this.suite.tests.entries()) {
            this.report(
                `[${index + 1}/${this.suite.tests.length}] ${test.name}`,
            );
            try {
                if (this.bothOrientations) this.verifyAppProcess(test.name);
                if (test.stationary) {
                    await this.prepareStationaryScenario(test);
                }
                this.scenarioOffset = this.metroOutput.length;
                for (const step of test.steps) await this.runStep(step);
                if (this.bothOrientations) this.verifyAppProcess(test.name);
                this.results.push({ name: test.name, passed: true });
                this.report(`PASS ${test.name}`);
            } catch (error) {
                this.report(`FAIL ${test.name}: ${error.message}`);
                this.results.push({
                    name: test.name,
                    passed: false,
                    error: error.message,
                });
                try {
                    await this.captureScreenshot('failure', {
                        verifyLayout: false,
                    });
                } catch {}
                // Finish the focused microphone matrix so a flaky first attempt
                // cannot prevent either retry order from being exercised.
                if (
                    test.group !== 'voice-search' ||
                    this.environment?.ANDROID_AUTO_E2E_SUITE !== 'voice-search'
                )
                    throw error;
                voiceFailures.push(test.name);
            } finally {
                writeFileSync(
                    join(this.runDirectory, 'results.json'),
                    JSON.stringify(this.results, null, 2),
                );
            }
        }
        if (voiceFailures.length)
            throw new Error(
                `Voice-search scenarios failed: ${voiceFailures.join(', ')}`,
            );
    }

    verifyAppProcess(testName) {
        const result = this.adb(['shell', 'pidof', this.suite.appId], {
            allowFailure: true,
            logOutput: false,
        });
        const pid = result.stdout.trim();
        if (!pid || (this.matrixPid && pid !== this.matrixPid)) {
            throw new Error(
                `App process changed during ${testName}: expected ${this.matrixPid}, found ${pid || 'no process'}`,
            );
        }
        this.matrixPid = pid;
        this.report(`App process ${pid} for ${testName}`);
    }

    captureLogcat({ allowFailure = false } = {}) {
        const result = this.adb(
            [
                'logcat',
                '-d',
                '-v',
                'threadtime',
                ...(this.logcatStart ? ['-T', this.logcatStart] : []),
            ],
            {
                allowFailure,
            },
        );
        const logcat = result.stdout ?? '';
        const failure =
            result.error || result.status !== 0
                ? `\n[logcat capture failed: ${result.error?.message || result.stderr?.trim() || `exit ${result.status}`}]\n`
                : '';
        writeFileSync(
            join(this.runDirectory, 'android-logcat.txt'),
            `${logcat}${failure}`,
        );

        return logcat;
    }

    assertSearchCallbacksHealthy(logcat) {
        const failure = logcat
            .split('\n')
            .find((line) =>
                /CarApp\.H\.Tem.*(?:Remote call ON_SEARCH_\w+ failed|ANR API: ON_SEARCH_\w+)/.test(
                    line,
                ),
            );
        if (failure)
            throw new Error(`Android Auto host callback: ${failure.trim()}`);
    }

    assertNoFatalCrash() {
        const runtimeError = this.metroOutput.match(/^\s*ERROR\s+(.+)$/m)?.[1];
        if (runtimeError)
            throw new Error(`React Native runtime error: ${runtimeError}`);
        const logcat = this.captureLogcat();
        if (this.preservesAppData) this.assertSearchCallbacksHealthy(logcat);
        const escaped = this.suite.appId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const appOrService = `(?:${escaped}|AndroidAutoService)`;
        const crashPatterns = [
            new RegExp(`FATAL EXCEPTION[\\s\\S]{0,3000}${appOrService}`),
            new RegExp(`Fatal signal[^\\n]*${appOrService}`),
            new RegExp(`Fatal signal[\\s\\S]{0,5000}Cmdline:\\s*${escaped}`),
            new RegExp(`ANR in\\s+${escaped}`),
        ];

        if (crashPatterns.some((pattern) => pattern.test(logcat))) {
            throw new Error(
                'Fatal app or Android Auto service crash/ANR in logcat.',
            );
        }
    }

    async waitForChildExit(child, description, timeout = 5000) {
        await this.waitFor(
            () => !childProcessIsRunning(child),
            description,
            timeout,
        );
    }

    async stopDhu() {
        const child = this.dhuProcess;

        if (!child) {
            return;
        }

        if (childProcessIsRunning(child)) {
            try {
                child.stdin.write('exit\n');
            } catch {}

            try {
                await this.waitForChildExit(child, 'DHU to exit cleanly');
            } catch {
                child.kill('SIGTERM');
            }
        }

        if (childProcessIsRunning(child)) {
            try {
                await this.waitForChildExit(child, 'DHU to terminate');
            } catch {
                child.kill('SIGKILL');
                await this.waitForChildExit(child, 'DHU to be killed');
            }
        }

        this.dhuProcess = null;
    }

    signalMetroProcessGroup(child, signal) {
        try {
            process.kill(-child.pid, signal);
        } catch {
            if (childProcessIsRunning(child)) {
                child.kill(signal);
            }
        }
    }

    async waitForMetroExit(child, timeout = 5000) {
        const { port } = this.suite.metro;

        await this.waitFor(
            async () =>
                !childProcessIsRunning(child) && !(await this.portIsOpen(port)),
            `Metro process and port ${port} to stop`,
            timeout,
        );
    }

    async stopMetro() {
        const child = this.metroProcess;

        if (!child) {
            return;
        }

        this.signalMetroProcessGroup(child, 'SIGINT');

        try {
            await this.waitForMetroExit(child);
        } catch {
            this.signalMetroProcessGroup(child, 'SIGTERM');
        }

        try {
            await this.waitForMetroExit(child);
        } catch {
            this.signalMetroProcessGroup(child, 'SIGKILL');
            await this.waitForMetroExit(child);
        }

        this.metroProcess = null;
    }

    async stopServer() {
        if (!this.startedServer) {
            return;
        }

        if (!this.serverIsListening()) {
            this.startedServer = false;
            return;
        }

        await this.wakePhone();
        const xml = await this.openServerMenu();
        const bounds = findNodeBounds(xml, 'Stop head unit server');

        if (!bounds) {
            throw new Error(
                'Owned Android Auto head-unit server cannot be stopped from the overflow menu.',
            );
        }

        this.adb([
            'shell',
            'input',
            'tap',
            String(bounds.centerX),
            String(bounds.centerY),
        ]);
        await this.waitFor(
            () => !this.serverIsListening(),
            'owned Android Auto head-unit server to stop',
            15000,
        );
        this.startedServer = false;
    }

    async removeOwnedForward() {
        if (!this.ownsForward) {
            return;
        }

        const current = this.forwardForHeadUnitPort();

        if (!current) {
            this.ownsForward = false;
            return;
        }

        if (
            current.serial !== this.serial ||
            current.remote !== `tcp:${HEAD_UNIT_PORT}`
        ) {
            throw new Error(
                `Refusing to remove changed TCP ${HEAD_UNIT_PORT} forward owned by ${current.serial}.`,
            );
        }

        this.adb(['forward', '--remove', `tcp:${HEAD_UNIT_PORT}`]);
        await this.waitFor(
            () => !this.forwardForHeadUnitPort(),
            `owned ADB forward for TCP ${HEAD_UNIT_PORT} to be removed`,
            5000,
        );
        this.ownsForward = false;
    }

    cleanup() {
        if (this.cleanupPromise) {
            return this.cleanupPromise;
        }

        this.cleanupPromise = (async () => {
            const errors = [];
            const attempt = async (label, callback) => {
                try {
                    await callback();
                } catch (error) {
                    errors.push(new Error(`${label}: ${error.message}`));
                    this.report(`Cleanup error (${label}): ${error.message}`);
                }
            };

            if (
                this.preparedDevice ||
                this.phoneSleeping ||
                this.startedServer
            ) {
                await attempt('wake phone', () => this.wakePhone());
            }
            await attempt('stop DHU', () => this.stopDhu());
            await attempt('restore map mode', () => this.restoreMapMode());
            await attempt('stop head-unit server', () => this.stopServer());
            await attempt('remove ADB forward', () =>
                this.removeOwnedForward(),
            );

            if (this.preparedDevice || this.startedApp) {
                if (!this.preservesAppData) {
                    await attempt('force-stop app', () => {
                        this.adb([
                            'shell',
                            'am',
                            'force-stop',
                            this.suite.appId,
                        ]);
                        this.startedApp = false;
                    });
                }
                if (
                    this.preparedDevice &&
                    !this.preservesAppData &&
                    this.metroOutput.includes('[E2E] presence-report-queued ')
                ) {
                    await attempt('clear isolated test reports', () => {
                        this.adb(['shell', 'pm', 'clear', this.suite.appId]);
                        this.report('Cleared isolated E2E report data');
                    });
                }
                await attempt('verify car session stopped', () =>
                    this.waitFor(
                        () => !this.serviceRunning(),
                        'Android Auto service to stop',
                        15000,
                    ),
                );
            }

            await attempt('stop Metro', () => this.stopMetro());
            if (this.emulatorGpsClient) {
                await attempt('restore emulator GPS control', () =>
                    this.emulatorGpsClient.restore(),
                );
                this.emulatorGpsClient.close();
                this.emulatorGpsClient = null;
            }
            if (this.preparedDevice) {
                await attempt('reset emulator location', () => {
                    this.run(
                        join(SCRIPT_DIRECTORY, 'reset-android-location.sh'),
                        [],
                        {
                            env: {
                                ...this.environment,
                                ANDROID_SERIAL: this.serial,
                            },
                        },
                    );
                    this.preparedDevice = false;
                });
            }

            if (errors.length) {
                throw new AggregateError(
                    errors,
                    `Android Auto E2E cleanup failed: ${errors.map((error) => error.message).join('; ')}`,
                );
            }
        })();

        return this.cleanupPromise;
    }

    async execute() {
        try {
            this.validate();
            this.compileOCR();
            await this.stopExistingDhu();
            await this.startMetro();
            this.prepareDevice();
            await this.wakePhone();
            await this.prepareMapMode();
            await this.startServer();
            await this.connectCarApp();
            await this.runSuite();
            this.assertNoFatalCrash();
        } catch (error) {
            try {
                this.captureLogcat({ allowFailure: true });
            } catch (captureError) {
                this.report(
                    `Could not capture failure logcat: ${captureError.message}`,
                );
            }

            throw error;
        }
    }
}

async function main() {
    const bothOrientations = process.argv.includes('--both-orientations');
    const suitePath =
        process.argv.slice(2).find((arg) => !arg.startsWith('--')) ||
        DEFAULT_SUITE;
    if (process.argv.includes('--help')) {
        console.log(
            'Android Auto E2E: [suite.json] [--list] [--both-orientations]. ANDROID_AUTO_E2E_SUITE=all|alpr|navigation|route-choices|voice-search|between-drives; ANDROID_AUTO_E2E_SCENARIO filters by name. The voice-search suite drives the search-field microphone with DHU audio. Requires an installed development app and DHU; gestures use Android display input without desktop cursor control.',
        );
        return;
    }
    if (process.argv.includes('--list')) {
        const suite = bothOrientations
            ? loadVoiceSearchMatrix(process.env)
            : selectAndroidAutoSuite(loadSuite(suitePath), process.env);
        for (const test of suite.tests) console.log(test.name);
        return;
    }
    const runner = new Runner(suitePath, process.env, bothOrientations);

    for (const [signal, code] of [
        ['SIGINT', 130],
        ['SIGTERM', 143],
    ]) {
        process.once(signal, () => {
            runner
                .cleanup()
                .catch((error) => {
                    console.error(error.message);
                })
                .finally(() => process.exit(code));
        });
    }

    let executionError;
    let cleanupError;

    try {
        await runner.execute();
    } catch (error) {
        executionError = error;
    }

    try {
        await runner.cleanup();
    } catch (error) {
        cleanupError = error;
    }

    if (executionError && cleanupError) {
        throw new AggregateError(
            [executionError, cleanupError],
            `${executionError.message}; ${cleanupError.message}`,
        );
    }

    if (executionError) {
        throw executionError;
    }

    if (cleanupError) {
        try {
            runner.captureLogcat({ allowFailure: true });
        } catch {}

        throw cleanupError;
    }

    runner.report(
        `PASS ${runner.suite.name} (${runner.suite.tests.length} tests)`,
    );
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
    main().catch((error) => {
        console.error(`Android Auto E2E failed: ${error.message}`);
        process.exitCode = 1;
    });
}
