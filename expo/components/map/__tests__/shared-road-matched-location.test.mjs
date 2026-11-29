import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');

function createHarness({
    simulationIsActive = false,
    platformOS = 'ios',
} = {}) {
    const modules = new Map();
    function load(url) {
        if (modules.has(url.href)) return modules.get(url.href).exports;
        const module = { exports: {} };
        modules.set(url.href, module);
        const { code } = transformSync(readFileSync(url, 'utf8'), {
            babelrc: false,
            configFile: false,
            plugins: [require('@babel/plugin-transform-modules-commonjs')],
        });
        new Function('require', 'module', 'exports', code)(
            (specifier) => {
                if (specifier === 'react-native')
                    return { Platform: { OS: platformOS } };
                if (specifier === '../auto-play-drive-simulation') {
                    return {
                        getAutoDriveSimulationIsActive: () =>
                            simulationIsActive,
                    };
                }
                if (specifier === './constants')
                    return { MINIMUM_DRIVING_COURSE_SPEED_MPS: 1.5 };
                return load(
                    new URL(
                        specifier.endsWith('.js')
                            ? specifier
                            : `${specifier}.js`,
                        url,
                    ),
                );
            },
            module,
            module.exports,
        );
        return module.exports;
    }
    return {
        ...load(new URL('../shared-road-matched-location.js', import.meta.url)),
        ...load(new URL('../shared-map-preferences-sync.js', import.meta.url)),
        ...load(new URL('../../auto-play-session-state.js', import.meta.url)),
        ...load(new URL('../geo.js', import.meta.url)),
        ...load(new URL('../driving-motion-state.js', import.meta.url)),
    };
}

test('raw and road-matched fixes preserve unavailable speed instead of reporting a stop', () => {
    for (const roadMatched of [false, true]) {
        for (const missing of [undefined, null, -1]) {
            const harness = createHarness();
            const fix = position(1000);
            fix.coords.speed = missing;
            if (!roadMatched) delete fix.roadMatch;

            assert.equal(harness.getLocationUpdate(fix).speed, undefined);
            harness.publishSharedRoadMatchedLocation(fix);
            assert.equal(harness.getSharedMapUserLocation().speed, undefined);
        }
    }
});

test('missing speed uses coordinate movement while genuine zero takes precedence', () => {
    const harness = createHarness();
    const previousLocation = {
        latitude: 41,
        longitude: -87,
        recordedAt: 1000,
        speed: 10,
    };
    const nextLocation = {
        latitude: 41.0001,
        longitude: -87,
        recordedAt: 2000,
    };
    const resolve = (overrides) =>
        harness.getDrivingMotionState({
            previousLocation,
            nextLocation: { ...nextLocation, ...overrides },
            fallbackCourseHeading: 0,
            locationCourseHeading: null,
        });

    const derived = resolve({ speed: undefined });
    assert.ok(derived.speed > 10 && derived.speed < 12);
    assert.equal(derived.isMoving, true);
    assert.equal(resolve({ speed: 0 }).speed, 0);
    assert.equal(resolve({ speed: 0 }).isMoving, false);
    assert.equal(resolve({ latitude: 41.000001 }).speed, null);
    assert.equal(resolve({ recordedAt: 7000 }).speed, null);
    assert.equal(resolve({ recordedAt: 1000 }).speed, null);
});

test('the retained real GPS session cannot overwrite an auto-drive simulation', () => {
    const harness = createHarness({ simulationIsActive: true });
    const simulated = { latitude: 42, longitude: -88, recordedAt: 1000 };
    harness.setSharedMapUserLocation(simulated);
    harness.publishSharedRoadMatchedLocation(position(2000));
    assert.equal(harness.getSharedMapUserLocation(), simulated);
});

function position(timestamp, speed = 10, heading = 90) {
    return {
        coords: { latitude: 41, longitude: -87, accuracy: 4, speed, heading },
        timestamp,
        roadMatch: {
            isOffRoad: false,
            roadContext: { primaryText: 'Main Street' },
            speedLimit: { speedLimitMph: 35 },
        },
    };
}

for (const [platformOS, display] of [
    ['ios', 'CarPlay'],
    ['android', 'Android Auto'],
]) {
    test(`${display} keeps the matcher heading as the phone enters and leaves Free Drive`, () => {
        const source = readFileSync(
            new URL('../shared-map-state.js', import.meta.url),
            'utf8',
        );
        const locationContext = source.match(
            /const locationValue = useMemo\([\s\S]+?^    \);/m,
        )[0];
        const harness = createHarness({ platformOS });
        const phone = new Function(
            'useMemo',
            'mapPreferences',
            'publishPhoneMapLocation',
            locationContext + '\nreturn locationValue;',
        )(
            (callback) => callback(),
            { setUserLocation: harness.setSharedMapUserLocation },
            harness.publishPhoneMapLocation,
        );
        const raw = {
            latitude: 41.0001,
            longitude: -87,
            heading: 75,
            recordedAt: 1000,
        };
        phone.setUserLocation(raw);
        assert.equal(harness.getSharedMapUserLocation(), raw);

        harness.setAutoPlaySessionConnected(true);
        harness.publishSharedRoadMatchedLocation(position(1000));
        const matched = harness.getSharedMapUserLocation();
        assert.equal(matched.courseHeading, 90);
        phone.setUserLocation({ ...matched, heading: 82, courseHeading: 82 });
        assert.equal(harness.getSharedMapUserLocation(), matched);

        harness.publishSharedRoadMatchedLocation(position(2000, 10, 95));
        const freeDriveFix = harness.getSharedMapUserLocation();
        assert.equal(freeDriveFix.courseHeading, 95);
        phone.setUserLocation(freeDriveFix);
        assert.equal(harness.getSharedMapUserLocation(), freeDriveFix);

        harness.publishSharedRoadMatchedLocation(position(3000, 10, 110));
        const nextMatch = harness.getSharedMapUserLocation();
        assert.equal(nextMatch.courseHeading, 110);
        phone.setUserLocation({ ...nextMatch, heading: 98, courseHeading: 98 });
        phone.setUserLocation({ ...raw, recordedAt: 3100 });
        assert.equal(harness.getSharedMapUserLocation(), nextMatch);

        harness.setAutoPlaySessionConnected(false);
        const afterDisconnect = { ...raw, recordedAt: 3200 };
        phone.setUserLocation(afterDisconnect);
        assert.equal(harness.getSharedMapUserLocation(), afterDisconnect);
    });
}

test('car-owned publication supplies a secondary display with position, motion, road and limit', () => {
    const harness = createHarness();
    const observed = [];
    harness.addSharedMapPreferencesStateListener(() =>
        observed.push(harness.getSharedMapUserLocation()),
    );
    harness.publishSharedRoadMatchedLocation(position(1000));
    assert.equal(observed.length, 1);
    assert.deepEqual(observed[0], {
        accuracy: 4,
        latitude: 41,
        longitude: -87,
        recordedAt: 1000,
        speed: 10,
        heading: 90,
        courseHeading: 90,
        isMoving: true,
        locationProvider: 'in-house-road-matcher',
        roadMatch: position(1000).roadMatch,
    });
    harness.publishSharedRoadMatchedLocation(position(2000, 0, 270));
    assert.equal(harness.getSharedMapUserLocation().heading, 90);
    assert.equal(harness.getSharedMapUserLocation().isMoving, false);
    harness.publishSharedRoadMatchedLocation(position(1500, 10, 180));
    assert.equal(observed.length, 2);
    assert.equal(harness.getSharedMapUserLocation().recordedAt, 2000);
});

test('same-fix road enrichment updates secondary displays and off-road fixes clear road metadata', () => {
    const harness = createHarness();
    const offRoad = {
        ...position(1000),
        roadMatch: { isOffRoad: true, roadContext: null, speedLimit: null },
    };
    harness.publishSharedRoadMatchedLocation(offRoad);
    harness.publishSharedRoadMatchedLocation(position(1000));
    assert.equal(
        harness.getSharedMapUserLocation().roadMatch.speedLimit.speedLimitMph,
        35,
    );
    harness.publishSharedRoadMatchedLocation({ ...offRoad, timestamp: 2000 });
    assert.equal(harness.getSharedMapUserLocation().roadMatch.speedLimit, null);
});
