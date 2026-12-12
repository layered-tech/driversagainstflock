const { execFileSync } = require('node:child_process');
const { dirname, join } = require('node:path');

const manifest =
    require.resolve('@iternio/react-native-auto-play/package.json');
const packageRoot = dirname(manifest);
const { version } = require(manifest);
const patch = join(__dirname, 'react-native-auto-play-' + version + '.patch');

// Run outside the enclosing checkout so Git applies paths inside the installed package.
const options = {
    cwd: packageRoot,
    env: { ...process.env, GIT_CEILING_DIRECTORIES: dirname(packageRoot) },
};

try {
    execFileSync('git', ['apply', '--reverse', '--check', patch], {
        ...options,
        stdio: 'ignore',
    });
} catch {
    execFileSync('git', ['apply', '--whitespace=nowarn', patch], {
        ...options,
        stdio: 'inherit',
    });
}
