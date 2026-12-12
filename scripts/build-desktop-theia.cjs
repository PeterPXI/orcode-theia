'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const browserApp = path.join(root, 'browser-app');
const electronApp = path.join(root, 'electron-app');
const theiaCli = path.join(root, 'node_modules', '@theia', 'cli', 'bin', 'theia.js');

async function buildDesktopTheia() {
    const electronBackend = path.join(electronApp, 'lib', 'backend', 'main.js');
    if (!(await fs.stat(electronBackend).catch(() => undefined))) {
        throw new Error('The Theia desktop backend is missing. Build it once with `npm run build:electron`, then run `npm run build:desktop`.');
    }

    const result = spawnSync(process.execPath, [theiaCli, 'build', '--mode', 'development'], {
        cwd: browserApp,
        stdio: 'inherit'
    });
    if (result.status !== 0) process.exit(result.status ?? 1);

    await fs.cp(path.join(browserApp, 'lib', 'frontend'), path.join(electronApp, 'lib', 'frontend'), {
        recursive: true,
        force: true
    });
}

buildDesktopTheia().catch(error => {
    process.stderr.write((error && error.stack) || String(error));
    process.exitCode = 1;
});
