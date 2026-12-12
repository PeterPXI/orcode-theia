'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const appNames = ['browser-app', 'electron-app'];
const apps = appNames.map(name => {
  const directory = path.join(root, name);
  return {
    name,
    directory,
    manifest: JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'))
  };
});
const [browser, electron] = apps;

if (browser.manifest.theiaPluginsDir !== electron.manifest.theiaPluginsDir ||
    JSON.stringify(browser.manifest.theiaPlugins) !== JSON.stringify(electron.manifest.theiaPlugins)) {
  throw new Error('Browser and Electron plugin declarations must match before downloading.');
}

const pluginsDirectory = path.resolve(browser.directory, browser.manifest.theiaPluginsDir);
const relativePluginsDirectory = path.relative(root, pluginsDirectory);
if (!relativePluginsDirectory || relativePluginsDirectory.startsWith('..') || path.isAbsolute(relativePluginsDirectory)) {
  throw new Error('The configured plugins directory must stay inside the ORCODE Theia project.');
}

const theiaCli = path.join(root, 'node_modules', '@theia', 'cli', 'bin', 'theia.js');
if (!fs.existsSync(theiaCli)) {
  throw new Error('The Theia CLI is missing. Run npm ci from the project root first.');
}

const result = spawnSync(process.execPath, [theiaCli, 'download:plugins'], {
  cwd: browser.directory,
  stdio: 'inherit'
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
if (!fs.existsSync(pluginsDirectory) || fs.readdirSync(pluginsDirectory).length === 0) {
  throw new Error('The plugin download completed without creating the configured plugins directory.');
}
console.log(`Plugins are installed locally in ${pluginsDirectory}`);
