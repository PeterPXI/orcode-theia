'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { launchJourneyTask, prepareJourneyTaskWorkspace } = require('../journey-task-workspace.cjs');

const resolvedActivity = {
    journeyId: 'journey-123',
    journeyRevision: 2,
    stepId: 'stage-1',
    activityId: 'activity-1',
    journeyTitle: 'JavaScript Foundations',
    stepTitle: 'Variables and values',
    stepObjective: 'Use variables to store values.',
    sourceCitations: [],
    activity: {
        id: 'activity-1',
        kind: 'code-challenge',
        title: 'Create a greeting',
        instructions: 'Write a small JavaScript program that stores and prints a greeting.',
        successCriteria: ['Declare a const variable.', 'Print the value with console.log.'],
        estimatedMinutes: 20
    }
};

test('creates a stable workspace and task guide for an exact Journey activity revision', async t => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'orcode-task-'));
    t.after(() => fs.rm(temporaryDirectory, { recursive: true, force: true }));
    const root = path.join(temporaryDirectory, 'workspaces');

    const first = await prepareJourneyTaskWorkspace(root, resolvedActivity);
    assert.equal(path.dirname(first.taskGuidePath), first.workspacePath);
    assert.ok(first.workspacePath.startsWith(path.resolve(root)));
    const originalGuide = await fs.readFile(first.taskGuidePath, 'utf8');
    assert.match(originalGuide, /JavaScript Foundations \(revision 2\)/);
    assert.match(originalGuide, /Create a greeting/);
    assert.match(originalGuide, /- \[ \] Declare a const variable\./);

    await fs.writeFile(first.taskGuidePath, `${originalGuide}\nLearner notes\n`, 'utf8');
    const second = await prepareJourneyTaskWorkspace(root, resolvedActivity);
    assert.equal(second.workspacePath, first.workspacePath);
    assert.match(await fs.readFile(second.taskGuidePath, 'utf8'), /Learner notes/);
});

test('rejects unsafe Journey identifiers before creating any workspace', async t => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'orcode-task-'));
    t.after(() => fs.rm(temporaryDirectory, { recursive: true, force: true }));
    const malicious = { ...resolvedActivity, journeyId: '..\\outside' };
    await assert.rejects(prepareJourneyTaskWorkspace(path.join(temporaryDirectory, 'workspaces'), malicious), /identifier is invalid/);
    assert.deepEqual(await fs.readdir(temporaryDirectory), []);
});

test('resolves a pinned active code activity and opens its folder in Task mode', async t => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'orcode-task-'));
    t.after(() => fs.rm(temporaryDirectory, { recursive: true, force: true }));
    const calls = [];
    const reference = {
        journeyId: resolvedActivity.journeyId,
        journeyRevision: resolvedActivity.journeyRevision,
        stepId: resolvedActivity.stepId,
        activityId: resolvedActivity.activityId
    };
    const repository = {
        listJourneys: async () => [{ id: resolvedActivity.journeyId, status: 'active' }],
        resolveJourneyActivity: async value => {
            assert.deepEqual(value, reference);
            return resolvedActivity;
        },
        getJourneyProgress: async () => [{ stepId: resolvedActivity.stepId, status: 'ready' }],
        startJourneyStep: async (journeyId, stepId) => calls.push(['start', journeyId, stepId])
    };
    const result = await launchJourneyTask({
        repository,
        reference,
        workspacesRoot: path.join(temporaryDirectory, 'workspaces'),
        openCodingWorkspace: async (mode, workspacePath) => {
            calls.push(['open', mode, workspacePath]);
            return { opened: true, alreadyOpen: false };
        }
    });
    assert.equal(result.journeyRevision, 2);
    assert.equal(result.workspace.opened, true);
    assert.equal(result.stageStatus, 'ready');
    assert.deepEqual(calls.map(call => call[0]), ['open']);
    assert.match(await fs.readFile(result.taskGuidePath, 'utf8'), /Create a greeting/);
});

test('does not start Journey progress when the Theia workspace fails to open', async t => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'orcode-task-'));
    t.after(() => fs.rm(temporaryDirectory, { recursive: true, force: true }));
    let stageStarted = false;
    const repository = {
        listJourneys: async () => [{ id: resolvedActivity.journeyId, status: 'active' }],
        resolveJourneyActivity: async () => resolvedActivity,
        getJourneyProgress: async () => [{ stepId: resolvedActivity.stepId, status: 'ready' }],
        startJourneyStep: async () => { stageStarted = true; }
    };
    await assert.rejects(launchJourneyTask({
        repository,
        reference: resolvedActivity,
        workspacesRoot: path.join(temporaryDirectory, 'workspaces'),
        openCodingWorkspace: async () => { throw new Error('Theia unavailable.'); }
    }), /Theia unavailable/);
    assert.equal(stageStarted, false);
});

test('refuses a locked stage before creating a task workspace', async t => {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'orcode-task-'));
    t.after(() => fs.rm(temporaryDirectory, { recursive: true, force: true }));
    const workspacesRoot = path.join(temporaryDirectory, 'workspaces');
    const repository = {
        listJourneys: async () => [{ id: resolvedActivity.journeyId, status: 'active' }],
        resolveJourneyActivity: async () => resolvedActivity,
        getJourneyProgress: async () => [{ stepId: resolvedActivity.stepId, status: 'locked' }],
        startJourneyStep: async () => assert.fail('A locked stage must not start.')
    };
    await assert.rejects(launchJourneyTask({
        repository,
        reference: resolvedActivity,
        workspacesRoot,
        openCodingWorkspace: async () => assert.fail('A locked task must not open in Theia.')
    }), /Complete the prerequisite Journey stages/);
    await assert.rejects(fs.access(workspacesRoot), { code: 'ENOENT' });
});
