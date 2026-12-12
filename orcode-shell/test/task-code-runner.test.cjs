'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
    createTaskStarterFile,
    checkJourneyCodeExercise,
    listRunnableTaskPrograms,
    normalizeRelativePath,
    runTaskProgram,
    verifyTaskSourceSnapshot
} = require('../task-code-runner.cjs');

async function createWorkspace(t) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'orcode-task-runner-'));
    t.after(() => fs.rm(root, { recursive: true, force: true }));
    return root;
}

test('creates non-overwriting JavaScript, Python, and PHP task starters', async t => {
    const root = await createWorkspace(t);
    assert.deepEqual(await createTaskStarterFile(root, 'javascript', 'Print a greeting'), { path: 'main.js', runtime: 'node' });
    await assert.rejects(createTaskStarterFile(root, 'javascript', 'Do not replace work'), /will not overwrite/);
    assert.deepEqual(await createTaskStarterFile(root, 'python', 'Python task'), { path: 'main.py', runtime: 'python' });
    assert.deepEqual(await createTaskStarterFile(root, 'php', 'PHP task'), { path: 'main.php', runtime: 'php' });
    const programs = await listRunnableTaskPrograms(root);
    assert.deepEqual(programs.map(item => item.path), ['main.js', 'main.php', 'main.py']);
    assert.equal(programs.find(item => item.path === 'main.js').runtime, 'node');
});

test('runs a selected local Node file and captures an immutable source manifest', async t => {
    const root = await createWorkspace(t);
    await fs.writeFile(path.join(root, 'main.js'), 'console.log("hello task");\n', 'utf8');
    await fs.writeFile(path.join(root, 'helper.js'), 'module.exports = 4;\n', 'utf8');
    const result = await runTaskProgram(root, 'main.js', { runId: 'run-success-1' });
    assert.equal(result.outcome, 'succeeded');
    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, /hello task/);
    assert.equal(result.sourceFiles.length, 2);
    assert.equal(result.sourceHash.length, 64);
    await verifyTaskSourceSnapshot(root, result.sourceFiles);
});

test('checks a mini Journey code exercise against its versioned expected output', async () => {
    const exercise = { language: 'javascript', starterCode: 'console.log("ok");', expectedOutput: 'ok' };
    const passed = await checkJourneyCodeExercise(exercise.starterCode, exercise);
    assert.equal(passed.passed, true);
    assert.equal(passed.outcome, 'succeeded');
    assert.equal(passed.stdout, 'ok\n');

    const mismatch = await checkJourneyCodeExercise('console.log("not yet");', exercise);
    assert.equal(mismatch.passed, false);
    assert.equal(mismatch.outcome, 'succeeded');
    await assert.rejects(checkJourneyCodeExercise('   ', exercise), /Enter a code sample/);
    await assert.rejects(checkJourneyCodeExercise('print("x")', { language: 'ruby', expectedOutput: 'x' }), /does not contain a supported code check/);
});

test('preserves nonzero exit status and blocks submission snapshots after code changes', async t => {
    const root = await createWorkspace(t);
    await fs.writeFile(path.join(root, 'main.js'), 'console.error("bad result"); process.exitCode = 2;\n', 'utf8');
    const result = await runTaskProgram(root, 'main.js', { runId: 'run-failure-1' });
    assert.equal(result.outcome, 'failed');
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /bad result/);
    await fs.writeFile(path.join(root, 'main.js'), 'console.log("changed after run");\n', 'utf8');
    await assert.rejects(verifyTaskSourceSnapshot(root, result.sourceFiles), /changed after the successful run/);
});

test('bounds task duration, output, and supports cancellation', async t => {
    const root = await createWorkspace(t);
    await fs.writeFile(path.join(root, 'timeout.js'), 'setInterval(() => {}, 1000);\n', 'utf8');
    const timedOut = await runTaskProgram(root, 'timeout.js', { runId: 'run-timeout-1', timeoutMs: 150 });
    assert.equal(timedOut.outcome, 'timed-out');

    await fs.writeFile(path.join(root, 'output.js'), 'process.stdout.write("x".repeat(2000));\n', 'utf8');
    const capped = await runTaskProgram(root, 'output.js', { runId: 'run-output-1', maximumOutputBytes: 512 });
    assert.equal(capped.outcome, 'output-limited');
    assert.equal(Buffer.byteLength(capped.stdout), 512);
    assert.equal(capped.outputTruncated, true);

    await fs.writeFile(path.join(root, 'cancel.js'), 'setInterval(() => {}, 1000);\n', 'utf8');
    const controller = new AbortController();
    const cancelledRun = runTaskProgram(root, 'cancel.js', { runId: 'run-cancel-1', signal: controller.signal });
    setTimeout(() => controller.abort(), 100);
    assert.equal((await cancelledRun).outcome, 'cancelled');
});

test('rejects traversal, unsupported languages, and workspace escape through symlinks', async t => {
    const root = await createWorkspace(t);
    assert.throws(() => normalizeRelativePath('../outside.js'), /stay inside/);
    await assert.rejects(runTaskProgram(root, 'program.exe', { runId: 'run-invalid-1' }), /supports JavaScript/);
    await fs.writeFile(path.join(root, 'main.js'), 'console.log("safe");\n', 'utf8');
    const outside = path.join(path.dirname(root), `${path.basename(root)}-outside.js`);
    await fs.writeFile(outside, 'console.log("outside");\n', 'utf8');
    t.after(() => fs.rm(outside, { force: true }));
    try {
        await fs.symlink(outside, path.join(root, 'linked.js'));
    } catch (error) {
        if (['EPERM', 'ENOSYS', 'EACCES'].includes(error?.code)) {
            t.skip('This Windows environment does not grant symlink creation.');
            return;
        }
        throw error;
    }
    await assert.rejects(runTaskProgram(root, 'linked.js', { runId: 'run-symlink-1' }), /missing|outside this task workspace/);
});
