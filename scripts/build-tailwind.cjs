'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const cli = path.join(root, 'node_modules', '@tailwindcss', 'cli', 'dist', 'index.mjs');
const input = path.join(root, 'orcode-shell', 'src', 'tailwind.css');
const sourceOutput = path.join(root, 'orcode-learning', 'src', 'browser', 'orcode-chat-tailwind.css');
const libraryOutput = path.join(root, 'orcode-learning', 'lib', 'browser', 'orcode-chat-tailwind.css');

const result = spawnSync(process.execPath, [cli, '--input', input, '--output', sourceOutput, '--cwd', root, '--minify'], {
    cwd: root,
    stdio: 'inherit'
});

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

fs.mkdirSync(path.dirname(libraryOutput), { recursive: true });
fs.copyFileSync(sourceOutput, libraryOutput);
