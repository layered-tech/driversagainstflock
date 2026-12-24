const daf = 'apps/driversagainstflock/mobile';
const navigator = 'apps/navigator/mobile';

export const catalog = [];

function add(path, script, options = {}) {
    catalog.push({ path, script, ...options });
}

function mobile(...path) {
    return ['DAF', 'Mobile', ...path];
}

add(mobile('Start Metro'), 'daf:start:metro', { port: 8081, project: daf });
add(mobile('Android', 'Build and launch'), 'android', {
    workspace: daf,
    withMetro: { script: 'daf:android:no-bundler', workspace: null },
});
add(mobile('iOS', 'Build and launch'), 'ios', {
    workspace: daf,
    withMetro: { script: 'daf:ios:no-bundler', workspace: null },
});

for (const environment of ['Local', 'Staging', 'Production']) {
    const profile = environment.toLowerCase();
    for (const product of ['DAF', 'Navigator']) {
        const prefix = product.toLowerCase();
        add(
            [product, 'Mobile', 'Regenerate native projects', environment],
            `${prefix}:prebuild:${profile}`,
            {
                note: 'Runs expo prebuild --clean and replaces generated native projects.',
            },
        );
        if (profile === 'local') continue;
        add(
            [product, 'Mobile', 'Android', environment, 'APK'],
            `${prefix}:build:android:${profile}-apk`,
        );
        add(
            [product, 'Mobile', 'Android', environment, 'App bundle'],
            `${prefix}:build:android:${profile}`,
        );
    }
    if (profile === 'local') continue;
    add(mobile('iOS', environment), `daf:build:ios:${profile}`);

    const track = profile === 'staging' ? 'internal' : 'production';
    const play = {
        extensions: ['.aab', '.apk'],
        note: `Google Play · ${track} track · draft.`,
    };
    add(
        mobile('Submit', 'Android', environment),
        `daf:submit:android:${profile}`,
        play,
    );
    add(mobile('Submit', 'iOS', environment), `daf:submit:ios:${profile}`, {
        extensions: ['.ipa'],
        note: 'App Store Connect · TestFlight.',
    });
    add(
        ['Navigator', 'Mobile', 'Submit', 'Android', environment],
        `navigator:submit:android:${profile}`,
        play,
    );
}

add(mobile('Tests', 'Unit tests'), 'daf:node:test');
for (const [name, script] of [
    ['All', 'daf:e2e'],
    ['Android', 'daf:e2e:android'],
    ['iOS', 'daf:e2e:ios'],
]) {
    add(mobile('Tests', 'Maestro', name), script);
}

for (const [version, suffix] of [
    ['2.0', ''],
    ['2.1', ':2.1'],
]) {
    for (const [layout, flag] of [
        ['Landscape', ''],
        ['Portrait', ':portrait'],
    ]) {
        add(
            ['DAF', 'Android Auto', 'Launch head unit', version, layout],
            `daf:android:auto${flag}${suffix}`,
        );
    }
}

for (const [name, suffix] of [
    ['All', ''],
    ['Voice search', ':voice-search'],
    ['Route choices', ':route-choices'],
    ['Navigation UI', ':ui'],
    ['ALPR', ':alpr'],
]) {
    add(
        ['DAF', 'Android Auto', 'Driving scenarios', 'Landscape', name],
        `daf:e2e:android-auto${suffix}`,
    );
    if (suffix !== ':alpr') {
        add(
            ['DAF', 'Android Auto', 'Driving scenarios', 'Portrait', name],
            `daf:e2e:android-auto${suffix}:portrait`,
        );
    }
}
add(
    ['DAF', 'Android Auto', 'Driving scenarios', 'Portrait', 'Between drives'],
    'daf:e2e:android-auto:between-drives',
);

add(['DAF', 'CarPlay', 'Replay GPS route'], 'daf:carplay:gpx');
add(['DAF', 'CarPlay', 'Clear simulated GPS'], 'daf:carplay:gps:clear');
add(['DAF', 'CarPlay', 'Capture screenshot'], 'daf:carplay:screenshot');
for (const [name, suffix] of [
    ['All', ''],
    ['Route choices', ':route-choices'],
    ['Navigation UI', ':ui'],
    ['ALPR', ':alpr'],
]) {
    add(
        ['DAF', 'CarPlay', 'End-to-end tests', name],
        `daf:e2e:carplay${suffix}`,
    );
}

for (const [label, script] of [
    ['Build and launch development', 'daf:build:wear:dev'],
    ['Build staging', 'daf:build:wear:staging'],
    ['Build production', 'daf:build:wear:production'],
    ['Install debug watch face', 'daf:build:wear:debug-face'],
    ['Run unit tests', 'daf:test:wear'],
    ['Run emulator tests', 'daf:test:wear:emulator'],
]) {
    add(['DAF', 'Wear OS', label], script);
}
add(['DAF', 'Apple Watch', 'Build development'], 'daf:build:watch:dev');
add(['DAF', 'Apple Watch', 'Build staging'], 'daf:build:watch:staging');

add(['Navigator', 'Mobile', 'Start Metro'], 'navigator:start', {
    port: 8082,
    project: navigator,
});
add(
    ['Navigator', 'Mobile', 'Android', 'Build and launch'],
    'navigator:android',
    {
        withMetro: { script: 'navigator:android:no-bundler' },
    },
);
add(['Navigator', 'Mobile', 'Tests', 'Workspace tests'], 'test', {
    workspace: navigator,
});
add(['Navigator', 'Mobile', 'Tests', 'Maestro'], 'navigator:e2e:android');
add(
    ['Navigator', 'Android Auto', 'Launch head unit'],
    'navigator:android-auto',
);
add(['Navigator', 'Android Auto', 'Run tests'], 'e2e:android-auto', {
    workspace: navigator,
});
add(['Navigator', 'Wear OS', 'Build, install and launch'], 'navigator:wear');

export function resolveAction(action, tasks) {
    const metro = tasks.find(
        (task) =>
            task.port &&
            task.product === action.path[0] &&
            task.state === 'Ready',
    );
    return metro && action.withMetro
        ? { ...action, ...action.withMetro }
        : action;
}

export function npmArgs(action) {
    const args = ['run'];
    if (action.workspace) args.push('-w', action.workspace);
    args.push(action.script);
    if (action.args?.length) args.push('--', ...action.args);
    return args;
}

export function searchCatalog(query) {
    const terms = query.toLowerCase().trim().split(/\s+/);
    return catalog.filter((action) => {
        const text = [...action.path, ...npmArgs(action)]
            .join(' ')
            .toLowerCase();
        return terms.every((term) => text.includes(term));
    });
}
