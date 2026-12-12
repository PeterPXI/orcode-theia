'use strict';

const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const TASK_RUNTIMES = Object.freeze({
    '.js': { id: 'node', label: 'JavaScript · Node.js', executable: 'node', arguments: entry => [entry] },
    '.cjs': { id: 'node', label: 'JavaScript · Node.js', executable: 'node', arguments: entry => [entry] },
    '.mjs': { id: 'node', label: 'JavaScript · Node.js', executable: 'node', arguments: entry => [entry] },
    '.py': { id: 'python', label: 'Python', executable: 'python', arguments: entry => [entry] },
    '.php': { id: 'php', label: 'PHP', executable: 'php', arguments: entry => [entry] }
});
const IGNORED_DIRECTORIES = new Set(['.git', '.theia', 'node_modules', 'vendor', 'dist', 'build', 'coverage']);
const MAX_SOURCE_FILES = 100;
const MAX_SOURCE_FILE_BYTES = 256 * 1024;
const MAX_TOTAL_SOURCE_BYTES = 2 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 64 * 1024;
const DEFAULT_TIMEOUT_MS = 10_000;

function normalizeRelativePath(value) {
    if (typeof value !== 'string' || !value.trim() || value.length > 512 || value.includes('\u0000')) {
        throw new Error('Choose a source file inside this task workspace.');
    }
    const normalized = value.replace(/\\/g, '/');
    const parts = normalized.split('/');
    if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)
        || parts.some(part => !part || part === '.' || part === '..')) {
        throw new Error('The selected source file must stay inside this task workspace.');
    }
    return normalized;
}

function runtimeFor(relativePath) {
    const runtime = TASK_RUNTIMES[path.posix.extname(relativePath).toLowerCase()];
    if (!runtime) throw new Error('Run supports JavaScript (.js/.mjs/.cjs), Python (.py), and PHP (.php) files.');
    return runtime;
}

function hashBytes(bytes) {
    return crypto.createHash('sha256').update(bytes).digest('hex');
}

function manifestDigest(files) {
    return hashBytes(Buffer.from(JSON.stringify(files.map(file => ({ path: file.path, sha256: file.sha256 })))));
}

async function walkTaskSources(rootPath) {
    const root = await fs.realpath(rootPath);
    const files = [];
    let totalBytes = 0;

    async function walk(directory, depth) {
        if (depth > 6) return;
        const entries = await fs.readdir(directory, { withFileTypes: true });
        entries.sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of entries) {
            if (entry.isSymbolicLink()) continue;
            const absolute = path.join(directory, entry.name);
            if (entry.isDirectory()) {
                if (!IGNORED_DIRECTORIES.has(entry.name.toLowerCase())) await walk(absolute, depth + 1);
                continue;
            }
            if (!entry.isFile()) continue;
            const relativePath = path.relative(root, absolute).split(path.sep).join('/');
            let runtime;
            try { runtime = runtimeFor(relativePath); } catch { continue; }
            const stat = await fs.stat(absolute);
            if (stat.size > MAX_SOURCE_FILE_BYTES) throw new Error(`Task source ${relativePath} is larger than 256 KiB.`);
            totalBytes += stat.size;
            if (totalBytes > MAX_TOTAL_SOURCE_BYTES) throw new Error('Task source files exceed the 2 MiB workspace limit. Remove generated or unrelated source files and retry.');
            files.push({ path: relativePath, sha256: hashBytes(await fs.readFile(absolute)), runtime: runtime.id });
            if (files.length > MAX_SOURCE_FILES) throw new Error('A task workspace can include up to 100 runnable source files.');
        }
    }

    await walk(root, 0);
    return { root, files };
}

async function listRunnableTaskPrograms(workspaceRoot) {
    const { files } = await walkTaskSources(workspaceRoot);
    return files.map(({ path: relativePath, runtime }) => ({
        path: relativePath,
        runtime,
        label: TASK_RUNTIMES[path.posix.extname(relativePath).toLowerCase()].label
    }));
}

async function getTaskSourceManifest(workspaceRoot) {
    const { files } = await walkTaskSources(workspaceRoot);
    return files.map(({ path: relativePath, sha256 }) => ({ path: relativePath, sha256 }));
}

function starterFile(language, title) {
    const safeTitle = String(title ?? 'Learning task').replace(/[\r\n\u0000-\u001f]/g, ' ').replace(/\*\//g, '* /').trim().slice(0, 120);
    if (language === 'javascript') return {
        path: 'main.js', runtime: 'node',
        content: `// ${safeTitle || 'Learning task'}\n// Write your solution here, then use Run in ORCODE.\n\nconsole.log('Start your solution here');\n`
    };
    if (language === 'python') return {
        path: 'main.py', runtime: 'python',
        content: `# ${safeTitle || 'Learning task'}\n# Write your solution here, then use Run in ORCODE.\n\nprint('Start your solution here')\n`
    };
    if (language === 'php') return {
        path: 'main.php', runtime: 'php',
        content: `<?php\n// ${safeTitle || 'Learning task'}\n// Write your solution here, then use Run in ORCODE.\n\necho "Start your solution here\\n";\n`
    };
    throw new Error('Choose JavaScript, Python, or PHP for the starter file.');
}

async function createTaskStarterFile(workspaceRoot, language, title, exerciseStarterCode) {
    const root = await fs.realpath(workspaceRoot);
    const starter = starterFile(language, title);
    if (exerciseStarterCode !== undefined) {
        if (typeof exerciseStarterCode !== 'string' || !exerciseStarterCode.trim()
            || exerciseStarterCode.length > 12000 || exerciseStarterCode.includes('\u0000')) {
            throw new Error('The Journey starter code is invalid.');
        }
        starter.content = exerciseStarterCode;
    }
    const absolutePath = path.resolve(root, starter.path);
    if (path.dirname(absolutePath) !== root) throw new Error('The starter file path escaped this task workspace.');
    try {
        await fs.writeFile(absolutePath, starter.content, { encoding: 'utf8', flag: 'wx' });
    } catch (error) {
        if (error?.code === 'EEXIST') throw new Error(`${starter.path} already exists. ORCODE will not overwrite your work.`);
        throw error;
    }
    return { path: starter.path, runtime: starter.runtime };
}

function minimalRuntimeEnvironment() {
    const env = {};
    for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP']) {
        if (typeof process.env[key] === 'string') env[key] = process.env[key];
    }
    return env;
}

async function runTaskProgram(workspaceRoot, relativeEntryPath, {
    runId,
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maximumOutputBytes = MAX_OUTPUT_BYTES,
    spawnImpl = spawn,
    now = () => new Date()
} = {}) {
    if (typeof runId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(runId)) throw new Error('The task run identifier is invalid.');
    if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 60_000) throw new Error('The task timeout is invalid.');
    if (!Number.isInteger(maximumOutputBytes) || maximumOutputBytes < 256 || maximumOutputBytes > MAX_OUTPUT_BYTES) throw new Error('The task output limit is invalid.');
    const entryPath = normalizeRelativePath(relativeEntryPath);
    const runtime = runtimeFor(entryPath);
    const { root, files } = await walkTaskSources(workspaceRoot);
    const sourceFiles = files.map(({ path: filePath, sha256 }) => ({ path: filePath, sha256 }));
    const entry = sourceFiles.find(file => file.path === entryPath);
    if (!entry) throw new Error('The selected file is missing, is not a supported source file, or is outside this task workspace.');
    if (signal?.aborted) throw new Error('The task run was cancelled before it started.');

    const absoluteEntryPath = path.resolve(root, ...entryPath.split('/'));
    const realRoot = await fs.realpath(root);
    const realEntry = await fs.realpath(absoluteEntryPath);
    if (realEntry !== realRoot && !realEntry.startsWith(realRoot + path.sep)) {
        throw new Error('The selected source file resolves outside this task workspace.');
    }
    const entryStat = await fs.lstat(absoluteEntryPath);
    if (!entryStat.isFile() || entryStat.isSymbolicLink()) throw new Error('The selected task entry must be a regular file.');

    const startedAtDate = now();
    const startedAt = startedAtDate.toISOString();
    const startTime = startedAtDate.getTime();
    let stdoutBytes = [];
    let stderrBytes = [];
    let totalOutputBytes = 0;
    let outputTruncated = false;
    let forcedOutcome;

    return new Promise((resolve, reject) => {
        let settled = false;
        let child;
        const finish = (result, error) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
            if (error) {
                reject(error);
                return;
            }
            const finishedAtDate = now();
            const stdout = Buffer.concat(stdoutBytes).toString('utf8');
            const stderr = Buffer.concat(stderrBytes).toString('utf8');
            resolve({
                id: runId,
                entryPath,
                runtime: runtime.id,
                sourceFiles,
                sourceHash: manifestDigest(sourceFiles),
                outcome: result.outcome,
                exitCode: result.exitCode,
                stdout,
                stderr,
                outputTruncated,
                startedAt,
                finishedAt: finishedAtDate.toISOString(),
                durationMs: Math.max(0, finishedAtDate.getTime() - startTime)
            });
        };
        const stopChild = outcome => {
            if (settled || forcedOutcome) return;
            forcedOutcome = outcome;
            child?.kill();
        };
        const onAbort = () => stopChild('cancelled');
        const timer = setTimeout(() => stopChild('timed-out'), timeoutMs);
        signal?.addEventListener('abort', onAbort, { once: true });
        try {
            child = spawnImpl(runtime.executable, runtime.arguments(absoluteEntryPath), {
                cwd: root,
                env: minimalRuntimeEnvironment(),
                shell: false,
                windowsHide: true,
                stdio: ['ignore', 'pipe', 'pipe']
            });
        } catch (error) {
            finish(undefined, error);
            return;
        }
        if (signal?.aborted) stopChild('cancelled');
        const consume = (target, chunk) => {
            const remaining = maximumOutputBytes - totalOutputBytes;
            if (remaining > 0) {
                const accepted = chunk.subarray(0, remaining);
                target.push(accepted);
                totalOutputBytes += accepted.length;
            }
            if (chunk.length > Math.max(remaining, 0)) {
                outputTruncated = true;
                stopChild('output-limited');
            }
        };
        child.stdout?.on('data', chunk => consume(stdoutBytes, Buffer.from(chunk)));
        child.stderr?.on('data', chunk => consume(stderrBytes, Buffer.from(chunk)));
        child.once('error', error => {
            if (error?.code === 'ENOENT') {
                finish(undefined, new Error(`${runtime.label} runtime is not installed or is not available on PATH.`));
            } else {
                finish(undefined, new Error(`The ${runtime.label} task could not start: ${error.message}`));
            }
        });
        child.once('close', (code) => {
            const outcome = forcedOutcome ?? (code === 0 ? 'succeeded' : 'failed');
            finish({ outcome, exitCode: Number.isInteger(code) ? code : null });
        });
    });
}

async function checkJourneyCodeExercise(code, exercise, target = 'practice') {
    if (typeof code !== 'string' || !code.trim() || code.length > 12000 || code.includes('\u0000')) {
        throw new Error('Enter a code sample of up to 12,000 characters before checking it.');
    }
    if (!['practice', 'worked-example'].includes(target)
        || !exercise || !['javascript', 'python'].includes(exercise.language)) {
        throw new Error('This activity does not contain a supported code check.');
    }
    const expectedOutput = target === 'worked-example' ? exercise.workedExample?.expectedOutput : exercise.expectedOutput;
    if (typeof expectedOutput !== 'string' || expectedOutput.length > 4000) {
        throw new Error(target === 'worked-example' ? 'This activity does not contain a runnable worked example.' : 'This activity does not contain a supported code check.');
    }

    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orcode-journey-check-'));
    const entryPath = exercise.language === 'javascript' ? 'main.js' : 'main.py';
    const runId = `journey-check-${crypto.randomUUID()}`;
    try {
        await fs.writeFile(path.join(root, entryPath), code, { encoding: 'utf8', flag: 'wx' });
        const result = await runTaskProgram(root, entryPath, {
            runId,
            timeoutMs: 5000,
            maximumOutputBytes: 8192
        });
        const actual = result.stdout.replace(/\r\n/g, '\n').trimEnd();
        const expected = expectedOutput.replace(/\r\n/g, '\n').trimEnd();
        return {
            passed: result.outcome === 'succeeded' && !result.outputTruncated && actual === expected,
            outcome: result.outcome,
            stdout: result.stdout,
            stderr: result.stderr,
            expectedOutput,
            outputTruncated: result.outputTruncated,
            durationMs: result.durationMs
        };
    } finally {
        await fs.rm(root, { recursive: true, force: true });
    }
}

async function verifyTaskSourceSnapshot(workspaceRoot, expectedFiles) {
    if (!Array.isArray(expectedFiles) || expectedFiles.length > MAX_SOURCE_FILES) throw new Error('The task source snapshot is invalid.');
    const currentFiles = await getTaskSourceManifest(workspaceRoot);
    if (manifestDigest(currentFiles) !== manifestDigest(expectedFiles)) {
        throw new Error('Task files changed after the successful run. Run the updated work again before submitting it.');
    }
    return currentFiles;
}

module.exports = {
    DEFAULT_TIMEOUT_MS,
    MAX_OUTPUT_BYTES,
    createTaskStarterFile,
    checkJourneyCodeExercise,
    getTaskSourceManifest,
    listRunnableTaskPrograms,
    normalizeRelativePath,
    runTaskProgram,
    verifyTaskSourceSnapshot
};
