'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const shell = path.join(root, 'orcode-shell');
const output = path.join(shell, 'dist');
const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');

async function build() {
    const types = spawnSync(process.execPath, [tsc, '--project', path.join(shell, 'tsconfig.json')], { cwd: root, stdio: 'inherit' });
    if (types.status !== 0) process.exit(types.status ?? 1);
    await fs.mkdir(output, { recursive: true });
    await esbuild.build({
        entryPoints: [path.join(shell, 'src', 'renderer.tsx')],
        bundle: true,
        platform: 'browser',
        format: 'iife',
        target: ['chrome136'],
        jsx: 'automatic',
        outfile: path.join(output, 'renderer.js'),
        sourcemap: true,
        legalComments: 'none'
    });
    await fs.copyFile(path.join(shell, 'index.html'), path.join(output, 'index.html'));
    const brand = path.join(output, 'brand');
    await fs.mkdir(brand, { recursive: true });
    const workbenchBrand = path.join(root, 'orcode-learning', 'src', 'browser', 'workbench');
    await Promise.all(['orcode-mark.png', 'orcode-wordmark.png'].map(name =>
        fs.copyFile(path.join(workbenchBrand, name), path.join(brand, name))
    ));
}

build().catch(error => {
    process.stderr.write((error && error.stack) || String(error));
    process.exitCode = 1;
});
