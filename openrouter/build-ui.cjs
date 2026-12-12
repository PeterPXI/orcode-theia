'use strict';

const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const cli = path.join(root, 'node_modules', '@tailwindcss', 'cli', 'dist', 'index.mjs');
const input = path.join(__dirname, 'tailwind.input.css');
const output = path.join(__dirname, 'styles.css');

const result = spawnSync(process.execPath, [cli, '--input', input, '--output', output, '--cwd', root, '--minify'], {
    cwd: root,
    stdio: 'inherit'
});

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
