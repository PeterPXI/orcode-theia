const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

const target = process.argv[2];
if (!['browser', 'electron'].includes(target)) {
    console.error('Choose a Theia target: browser or electron.');
    process.exit(1);
}

const root = path.resolve(__dirname, '..');
const appDirectory = path.join(root, `${target}-app`);
const cli = path.join(root, 'node_modules', '@theia', 'cli', 'bin', 'theia.js');
const extraArgs = process.argv.slice(3);
const pluginArgs = extraArgs.some(argument => argument === '--plugins' || argument.startsWith('--plugins='))
    ? []
    : ['--plugins', `local-dir:${path.join(root, 'plugins')}`];
const env = { ...process.env };

// Windows ConPTY needs an absolute executable path; a bare "cmd.exe" can
// resolve to an empty shell path in the generated Theia terminal profile.
if (process.platform === 'win32' && !env.THEIA_SHELL) {
    env.THEIA_SHELL = env.ComSpec || env.COMSPEC || path.join(env.WINDIR || 'C:\\Windows', 'System32', 'cmd.exe');
}

// XAMPP PHP is not always on PATH even when it is installed. Make the
// built-in PHP validator able to find it for this process without changing
// the user's machine-wide environment.
if (process.platform === 'win32') {
    const pathKey = Object.keys(env).find(key => key.toLowerCase() === 'path') || 'PATH';
    const phpDirectories = [
        env.XAMPP_HOME && path.join(env.XAMPP_HOME, 'php'),
        'C:\\xampp\\php'
    ].filter(Boolean);
    const phpDirectory = phpDirectories.find(directory => fs.existsSync(path.join(directory, 'php.exe')));
    const currentPath = env[pathKey] || '';
    if (phpDirectory && !currentPath.split(path.delimiter).some(entry =>
        path.resolve(entry).toLowerCase() === path.resolve(phpDirectory).toLowerCase()
    )) {
        env[pathKey] = `${phpDirectory}${currentPath ? path.delimiter + currentPath : ''}`;
    }
}

function runCli(args) {
    return new Promise(resolve => {
        const child = spawn(process.execPath, [cli, ...args], {
            cwd: appDirectory,
            env,
            stdio: 'inherit'
        });

        child.on('error', error => {
            console.error(`Could not start the Theia ${target} app: ${error.message}`);
            resolve(1);
        });
        child.on('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0)));
    });
}

async function main() {
    const rebuildCommand = target === 'electron' ? 'rebuild:electron' : 'rebuild:browser';
    const rebuildExitCode = await runCli([rebuildCommand, '--cacheRoot', '..']);
    if (rebuildExitCode !== 0) {
        process.exitCode = rebuildExitCode;
        return;
    }
    process.exitCode = await runCli(['start', ...pluginArgs, ...extraArgs]);
}

main().catch(error => {
    console.error(`Could not prepare the Theia ${target} app: ${error.message}`);
    process.exitCode = 1;
});
