const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { OrcodeCoreRepository } = require('../lib/core/orcode-core.js');
const { attachMemoryKnowledgeIndex } = require('./memory-knowledge-index.cjs');

function createStorage() {
    const entries = new Map();
    return attachMemoryKnowledgeIndex({
        entries,
        async getData(key, fallback) {
            return entries.has(key) ? entries.get(key) : fallback;
        },
        async setData(key, value) {
            entries.set(key, value);
        }
    });
}

async function run() {
    const storage = createStorage();
    let id = 0;
    let clock = 0;
    const options = {
        makeId: () => 'id-' + (++id),
        now: () => new Date(Date.UTC(2026, 11, 4, 0, 0, clock++)).toISOString()
    };
    const repository = new OrcodeCoreRepository(storage, options.makeId, options.now);

    const conversation = await repository.createConversation();
    await repository.appendMessage(conversation.id, 'user', 'Explain JavaScript closures.');
    await repository.appendMessage(conversation.id, 'assistant', 'A closure keeps access to its lexical scope.');

    // A new repository instance represents the next desktop launch.
    let restored = new OrcodeCoreRepository(storage, options.makeId, options.now);
    const restoredConversation = await restored.getConversation(conversation.id);
    assert.equal(restoredConversation.title, 'Explain JavaScript closures.');
    assert.equal(restoredConversation.messages.length, 2);
    assert.equal(restoredConversation.messages[1].role, 'assistant');

    const source = {
        id: 'source-1',
        kind: 'user-file',
        title: 'JavaScript notes',
        uri: 'local://notes/javascript.md',
        version: 'v1',
        importedAt: '2026-12-04T00:00:00.000Z'
    };
    await restored.saveSource(source);
    const citation = { sourceId: source.id, sourceVersion: source.version, locator: 'heading:closures' };
    await restored.appendMessage(conversation.id, 'assistant', 'The notes describe closures.', [citation]);
    await assert.rejects(() => restored.saveSource({ ...source, title: 'Changed in place' }), /immutable/);
    await restored.saveSource({ ...source, version: 'v2', importedAt: '2026-12-04T00:01:00.000Z' });
    assert.equal((await restored.listSources()).length, 2);
    await assert.rejects(() => restored.appendMessage(conversation.id, 'assistant', 'Unknown source.', [
        { sourceId: source.id, sourceVersion: 'v3', locator: 'missing' }
    ]), /stored source version/);

    const guide = '# Tkinter\nTkinter widgets are controls that appear in a window.\nThe grid geometry manager arranges widgets in rows and columns.';
    const guideHash = require('node:crypto').createHash('sha256').update(guide, 'utf8').digest('hex');
    const imported = {
        id: 'local-guide', kind: 'user-file', title: 'Tkinter guide', uri: 'local://source/local-guide',
        version: 'sha256:' + guideHash, importedAt: '2026-12-04T00:02:00.000Z', contentHash: guideHash
    };
    await restored.importSourceDocument(imported, guide);
    const searchResults = await restored.searchKnowledge('Tkinter grid geometry');
    assert.equal(searchResults.length, 1);
    assert.equal(searchResults[0].source.id, imported.id);
    assert.equal(searchResults[0].citation.sourceVersion, imported.version);
    assert.match(searchResults[0].citation.locator, /^lines:/);
    assert.match(searchResults[0].text, /rows and columns/);
    assert.deepEqual(await restored.searchKnowledge('unrelated astronomy topic'), []);
    await restored.importSourceDocument({ ...imported, importedAt: '2026-12-04T00:03:00.000Z' }, guide);
    assert.equal((await restored.searchKnowledge('Tkinter grid')).length, 1, 'reimporting an unchanged document version should be idempotent');
    const restartedIndex = new OrcodeCoreRepository(storage, options.makeId, options.now);
    assert.equal((await restartedIndex.searchKnowledge('Tkinter widgets'))[0].source.version, imported.version,
        'indexed local passages should survive repository restart');
    await assert.rejects(() => restartedIndex.importSourceDocument(imported, ''), /non-empty text/);
    await assert.rejects(() => restartedIndex.importSourceDocument(imported, 'Different document content.'), /changed before/);

    const migrationStorage = createStorage();
    const currentSnapshot = structuredClone(await storage.getData('orcode.core.state.v2'));
    const versionTwoSnapshot = { ...currentSnapshot, schemaVersion: 2 };
    delete versionTwoSnapshot.journeyTaskRuns;
    delete versionTwoSnapshot.journeyTaskSubmissions;
    migrationStorage.entries.set('orcode.core.state.v2', structuredClone(versionTwoSnapshot));
    const migratedRepository = new OrcodeCoreRepository(migrationStorage, options.makeId, options.now);
    assert.equal((await migratedRepository.listConversations()).length, (await restored.listConversations()).length);
    const migratedState = await migrationStorage.getData('orcode.core.state.v2');
    assert.equal(migratedState.schemaVersion, 3);
    assert.deepEqual(migratedState.journeyTaskRuns, []);
    assert.deepEqual(migratedState.journeyTaskSubmissions, []);
    assert.deepEqual(migratedState.conversations, versionTwoSnapshot.conversations,
        'the additive state migration preserves saved conversations');
    assert.deepEqual(migratedState.sources, versionTwoSnapshot.sources,
        'the additive state migration preserves saved sources');

    const draft = await restored.createJourneyDraft({
        title: 'Learn closures',
        objective: 'Use closures to build a small counter.',
        sourceConversationId: conversation.id,
        steps: [
            { id: 'learn-a', title: 'Understand scope', objective: 'Identify lexical scope.', kind: 'concept', sourceCitations: [citation] },
            {
                id: 'learn-b', title: 'Build a counter', objective: 'Return a function that retains state.', kind: 'practice', sourceCitations: [citation],
                activities: [{
                    id: 'activity-counter', kind: 'guided-practice', title: 'Trace a counter',
                    instructions: 'Read the counter closure and predict its result.',
                    successCriteria: ['Explain why the count is retained.'], estimatedMinutes: 10
                }]
            }
        ],
        edges: [{ fromStepId: 'learn-a', toStepId: 'learn-b' }]
    });
    assert.equal(draft.status, 'draft');

    const editedDraft = await restored.reviseJourney(draft.id, {
        title: 'Learn closures through a counter',
        objective: 'Build a counter while explaining how it retains state.',
        sourceConversationId: draft.sourceConversationId,
        steps: [
            {
                ...draft.steps[1],
                title: 'Build a counter',
                activities: [{
                    id: 'activity-counter', kind: 'code-challenge', title: 'Implement the counter',
                    instructions: 'Write a closure that increments and returns its count.',
                    successCriteria: ['The returned count increases after each call.'], estimatedMinutes: 25
                }, {
                    id: 'activity-explain-counter', kind: 'reflection', title: 'Explain retained state',
                    instructions: 'Explain which value remains available after the outer function returns.',
                    successCriteria: ['Identify the captured variable.'], estimatedMinutes: 10
                }]
            },
            { ...draft.steps[0], title: 'Review lexical scope' }
        ],
        edges: draft.edges
    });
    assert.equal(editedDraft.revision, 2);
    assert.equal(editedDraft.title, 'Learn closures through a counter');
    assert.deepEqual(editedDraft.steps.map(step => step.id), ['learn-b', 'learn-a'], 'stage reordering must preserve stage identity');
    assert.deepEqual(editedDraft.edges, draft.edges, 'prerequisite links must remain attached to their original stage IDs after reordering');
    assert.deepEqual(editedDraft.steps[0].activities.map(activity => activity.kind), ['code-challenge', 'reflection']);
    const revisionOneActivity = await restored.resolveJourneyActivity({
        journeyId: draft.id, journeyRevision: 1, stepId: 'learn-b', activityId: 'activity-counter'
    });
    const revisionTwoActivity = await restored.resolveJourneyActivity({
        journeyId: draft.id, journeyRevision: 2, stepId: 'learn-b', activityId: 'activity-counter'
    });
    assert.equal(revisionOneActivity.activity.title, 'Trace a counter');
    assert.equal(revisionTwoActivity.activity.title, 'Implement the counter');
    assert.equal(revisionTwoActivity.activity.kind, 'code-challenge');
    assert.deepEqual(revisionTwoActivity.sourceCitations, [citation], 'activity handoff keeps exact source-version pins from its stage');
    await assert.rejects(() => restored.resolveJourneyActivity({
        journeyId: draft.id, journeyRevision: 2, stepId: 'learn-a', activityId: 'activity-counter'
    }), /unavailable in this Journey revision/);
    let revisionHistory = await restored.listJourneyRevisionHistory(draft.id);
    assert.equal(revisionHistory.length, 1);
    assert.equal(revisionHistory[0].revision, 1);
    assert.equal(revisionHistory[0].snapshot.title, 'Learn closures');
    await assert.rejects(() => restored.reviseJourney(draft.id, {
        title: 'Broken draft', objective: 'Must not introduce a cycle.', sourceConversationId: draft.sourceConversationId,
        steps: draft.steps, edges: [{ fromStepId: 'learn-a', toStepId: 'learn-b' }, { fromStepId: 'learn-b', toStepId: 'learn-a' }]
    }), /cannot contain cycles/);
    await assert.rejects(() => restored.reviseJourney(draft.id, {
        title: 'Missing success criteria', objective: editedDraft.objective, sourceConversationId: draft.sourceConversationId,
        steps: editedDraft.steps.map(step => ({
            ...step,
            activities: step.activities?.map(activity => ({ ...activity, successCriteria: [] }))
        })),
        edges: editedDraft.edges
    }), /at least one success criterion/);
    assert.equal((await restored.listJourneys()).find(item => item.id === draft.id).title, 'Learn closures through a counter', 'invalid edits must leave the saved Journey unchanged');
    const restoredDraft = await restored.restoreJourneyRevision(draft.id, 1);
    assert.equal(restoredDraft.revision, 3, 'restoring an old revision must create a new revision');
    assert.equal(restoredDraft.title, 'Learn closures');
    assert.deepEqual(restoredDraft.steps.map(step => step.id), ['learn-a', 'learn-b'], 'restoration must recover the earlier stage order');
    const revisionTwoAfterRestore = await restored.resolveJourneyActivity({
        journeyId: draft.id, journeyRevision: 2, stepId: 'learn-b', activityId: 'activity-counter'
    });
    assert.equal(revisionTwoAfterRestore.activity.title, 'Implement the counter', 'historical activity content remains available after restoring another version');
    revisionHistory = await restored.listJourneyRevisionHistory(draft.id);
    assert.deepEqual(revisionHistory.map(record => record.revision), [2, 1]);

    const accepted = await restored.acceptJourney(draft.id);
    let journeyProgress = await restored.getJourneyProgress(accepted.id);
    assert.deepEqual(journeyProgress.map(item => item.status), ['ready', 'locked']);
    await assert.rejects(() => restored.startJourneyStep(accepted.id, 'learn-b'), /prerequisite Journey stages/);
    await assert.rejects(() => restored.completeJourneyStep(accepted.id, 'learn-a'), /Start this Journey stage/);
    const startedStep = await restored.startJourneyStep(accepted.id, 'learn-a');
    assert.equal(startedStep.status, 'in-progress');

    // Progress must survive app restart before any later domain operation writes state.
    restored = new OrcodeCoreRepository(storage, options.makeId, options.now);
    journeyProgress = await restored.getJourneyProgress(accepted.id);
    assert.deepEqual(journeyProgress.map(item => item.status), ['in-progress', 'locked']);
    const pausedStage = await restored.pauseJourneyStep(accepted.id, 'learn-a');
    assert.ok(pausedStage.pausedAt);
    assert.equal(pausedStage.startedAt, startedStep.startedAt, 'pausing must preserve the original start time');
    journeyProgress = await restored.getJourneyProgress(accepted.id);
    assert.deepEqual(journeyProgress.map(item => item.status), ['paused', 'locked']);
    await assert.rejects(() => restored.completeJourneyStep(accepted.id, 'learn-a'), /Start this Journey stage/);
    await assert.rejects(() => restored.startJourneyStep(accepted.id, 'learn-a'), /stage is paused/);
    restored = new OrcodeCoreRepository(storage, options.makeId, options.now);
    journeyProgress = await restored.getJourneyProgress(accepted.id);
    assert.deepEqual(journeyProgress.map(item => item.status), ['paused', 'locked'], 'pause state must survive a repository restart');
    await assert.rejects(() => restored.startJourneyStep(accepted.id, 'learn-b'), /prerequisite Journey stages/);
    const resumedStage = await restored.resumeJourneyStep(accepted.id, 'learn-a');
    assert.equal(resumedStage.pausedAt, undefined);
    assert.equal(resumedStage.startedAt, startedStep.startedAt, 'resuming must preserve the original start time');
    await assert.rejects(() => restored.resumeJourneyStep(accepted.id, 'learn-a'), /Only a paused stage/);
    await restored.completeJourneyStep(accepted.id, 'learn-a');
    await assert.rejects(() => restored.pauseJourneyStep(accepted.id, 'learn-a'), /in-progress stage/);
    journeyProgress = await restored.getJourneyProgress(accepted.id);
    assert.deepEqual(journeyProgress.map(item => item.status), ['completed', 'ready']);
    await assert.rejects(() => restored.completeJourneyStep(accepted.id, 'learn-b'), /Start this Journey stage/);
    await restored.startJourneyStep(accepted.id, 'learn-b');
    await restored.completeJourneyStep(accepted.id, 'learn-b');
    journeyProgress = await restored.getJourneyProgress(accepted.id);
    assert.deepEqual(journeyProgress.map(item => item.status), ['completed', 'completed']);
    assert.equal((await restored.listJourneys()).find(item => item.id === accepted.id).status, 'completed', 'the Journey completes when its last stage is finished');

    const branch = await restored.branchJourney(accepted.id, 'Counter with reset');
    assert.equal(accepted.status, 'active');
    assert.equal(branch.status, 'draft');
    assert.equal(branch.parentJourneyId, accepted.id);
    assert.notEqual(branch.steps[0].id, accepted.steps[0].id);
    assert.deepEqual((await restored.getJourneyProgress(branch.id)).map(item => item.status), ['ready', 'locked'],
        'a branch starts its own progress instead of copying the parent Journey record');
    assert.equal((await restored.listJourneys()).find(item => item.id === accepted.id).title, 'Learn closures');

    const taskDraft = await restored.createJourneyDraft({
        title: 'Print a greeting', objective: 'Write and run a short JavaScript program.',
        steps: [{
            id: 'task-stage', title: 'Write the program', objective: 'Use console.log to print a greeting.',
            kind: 'practice', sourceCitations: [], activities: [{
                id: 'greeting-activity', kind: 'code-challenge', title: 'Greeting program',
                instructions: 'Write a program that prints Hello, ORCODE.',
                successCriteria: ['The program prints Hello, ORCODE.'], estimatedMinutes: 10
            }]
        }], edges: []
    });
    const acceptedTaskJourney = await restored.acceptJourney(taskDraft.id);
    await restored.startJourneyStep(acceptedTaskJourney.id, 'task-stage');
    const taskReference = {
        journeyId: acceptedTaskJourney.id, journeyRevision: acceptedTaskJourney.revision,
        stepId: 'task-stage', activityId: 'greeting-activity'
    };
    await assert.rejects(() => restored.completeJourneyStep(acceptedTaskJourney.id, 'task-stage'), /Submit 1 coding activity/);
    const sourceText = 'console.log("Hello, ORCODE");\n';
    const sourceFiles = [{ path: 'main.js', sha256: crypto.createHash('sha256').update(sourceText).digest('hex') }];
    const sourceHash = crypto.createHash('sha256').update(JSON.stringify(sourceFiles)).digest('hex');
    const attemptBase = {
        ...taskReference, entryPath: 'main.js', runtime: 'node', sourceFiles, sourceHash,
        stdout: '', stderr: '', outputTruncated: false,
        startedAt: options.now(), finishedAt: options.now(), durationMs: 20
    };
    await restored.recordJourneyTaskRun({ ...attemptBase, id: 'task-run-failed', outcome: 'failed', exitCode: 1, stderr: 'Assertion failed.' });
    await assert.rejects(() => restored.submitJourneyTask(taskReference, 'task-run-failed', ['The program prints Hello, ORCODE.']), /Run this exact task successfully/);
    await restored.recordJourneyTaskRun({ ...attemptBase, id: 'task-run-success', outcome: 'succeeded', exitCode: 0, stdout: 'Hello, ORCODE\n' });
    await assert.rejects(() => restored.submitJourneyTask(taskReference, 'task-run-success', []), /acknowledge every task success criterion/);
    const submittedTask = await restored.submitJourneyTask(taskReference, 'task-run-success', ['The program prints Hello, ORCODE.'], 'I ran the program and reviewed the output.');
    assert.equal(submittedTask.runAttemptId, 'task-run-success');
    assert.equal(submittedTask.sourceHash, sourceHash);
    restored = new OrcodeCoreRepository(storage, options.makeId, options.now);
    const savedEvidence = await restored.getJourneyTaskEvidence(taskReference);
    assert.equal(savedEvidence.runs.length, 2, 'task run history survives a repository restart');
    assert.equal(savedEvidence.submissions.length, 1, 'task submission survives a repository restart');
    await assert.rejects(() => restored.submitJourneyTask(taskReference, 'task-run-success', ['The program prints Hello, ORCODE.']), /already been submitted/);
    await restored.completeJourneyStep(acceptedTaskJourney.id, 'task-stage');
    assert.equal((await restored.listJourneys()).find(item => item.id === acceptedTaskJourney.id).status, 'completed', 'the submitted coding Journey completes after its stage');

    await assert.rejects(() => restored.createJourneyDraft({
        title: 'Invalid graph',
        objective: 'A cycle must not be saved.',
        steps: [
            { id: 'a', title: 'A', objective: 'First step.', kind: 'concept', sourceCitations: [] },
            { id: 'b', title: 'B', objective: 'Second step.', kind: 'practice', sourceCitations: [] }
        ],
        edges: [{ fromStepId: 'a', toStepId: 'b' }, { fromStepId: 'b', toStepId: 'a' }]
    }), /cannot contain cycles/);

    const planningConversation = await restored.createConversation('chat');
    await restored.appendMessage(planningConversation.id, 'user', 'Build me a mastery plan for a Python package.');
    const planning = await restored.startJourneyPlanning(planningConversation.id, 'Python package', 'Use the package independently in a useful project.');
    const targetQuestion = await restored.addJourneyPlanningQuestion(planning.id, 'What level of mastery do you want?', 'This changes the depth and final project.');
    await assert.rejects(() => restored.markJourneyPlanningReady(planning.id), /Resolve or skip/);
    await restored.answerJourneyPlanningQuestion(planning.id, targetQuestion.id, 'Use it independently and build something.');
    await restored.updateJourneyLearnerProfile(planning.id, {
        priorExperience: 'basic',
        targetLevel: 'independent',
        weeklyMinutes: 180,
        preferredApproach: 'projects'
    });
    const readyPlanning = await restored.markJourneyPlanningReady(planning.id, ['Assume the learner can read basic Python.']);
    assert.equal(readyPlanning.status, 'ready');
    const masteryDraft = await restored.createJourneyDraft({
        title: 'Master the Python package',
        objective: 'Use the package independently in a useful project.',
        sourceConversationId: planningConversation.id,
        planningSessionId: planning.id,
        targetMastery: 'independent',
        estimatedHours: 6,
        outcomes: ['Choose an appropriate package feature for a project.'],
        steps: [{
            title: 'Understand the package model',
            objective: 'Explain its core concepts and when to use them.',
            kind: 'concept',
            sourceCitations: [],
            explanation: 'Study the package concepts, then relate them to a small example.',
            estimatedMinutes: 45,
            prerequisites: [],
            masteryCriteria: ['Explain the core concept in the learner’s own words.'],
            activities: [{
                id: 'activity-intro',
                kind: 'guided-practice',
                title: 'Inspect a small example',
                instructions: 'Trace the values through the example and describe what changes.',
                successCriteria: ['Correctly identify the inputs and resulting output.'],
                estimatedMinutes: 20
            }]
        }],
        edges: []
    });
    assert.equal(masteryDraft.targetMastery, 'independent');
    assert.equal(masteryDraft.steps[0].activities.length, 1);
    assert.equal((await restored.getJourneyPlanningSession(planning.id)).status, 'draft-ready');
    const revisedMasteryDraft = await restored.reviseJourney(masteryDraft.id, {
        title: 'Master the Python package with projects',
        objective: masteryDraft.objective,
        sourceConversationId: masteryDraft.sourceConversationId,
        planningSessionId: masteryDraft.planningSessionId,
        targetMastery: masteryDraft.targetMastery,
        estimatedHours: masteryDraft.estimatedHours,
        outcomes: masteryDraft.outcomes,
        steps: masteryDraft.steps.map(step => ({ ...step })),
        edges: masteryDraft.edges
    });
    assert.equal(revisedMasteryDraft.revision, 2);
    assert.equal((await restored.listJourneyRevisionHistory(masteryDraft.id))[0].snapshot.title, masteryDraft.title);
    await restored.acceptJourney(revisedMasteryDraft.id);
    assert.equal((await restored.getJourneyPlanningSession(planning.id)).status, 'accepted');
    await assert.rejects(() => restored.reviseJourney(revisedMasteryDraft.id, {
        title: 'Cannot edit accepted', objective: revisedMasteryDraft.objective, planningSessionId: planning.id,
        sourceConversationId: planningConversation.id, targetMastery: 'independent', outcomes: revisedMasteryDraft.outcomes,
        steps: revisedMasteryDraft.steps, edges: revisedMasteryDraft.edges
    }), /Only a draft Journey can be edited/);

    const persistedCore = storage.entries.get('orcode.core.state.v2');
    assert.equal(persistedCore.schemaVersion, 3);
    assert.equal(persistedCore.planningSessions.length, 1);

    const legacyStorage = createStorage();
    const legacyState = {
        schemaVersion: 1,
        conversations: [{ id: 'legacy-chat', title: 'Old chat', mode: 'chat', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', messages: [] }],
        sources: [],
        journeys: [{
            id: 'legacy-journey',
            title: 'Old Journey',
            objective: 'Retain this old Journey.',
            status: 'active',
            revision: 1,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
            steps: [{ id: 'legacy-step', title: 'Old step', objective: 'Keep its content.', kind: 'concept', sourceCitations: [] }],
            edges: []
        }]
    };
    legacyStorage.entries.set('orcode.core.state.v1', legacyState);
    const migrated = new OrcodeCoreRepository(legacyStorage);
    assert.equal((await migrated.listConversations())[0].id, 'legacy-chat');
    const migratedJourney = (await migrated.listJourneys())[0];
    assert.equal(migratedJourney.id, 'legacy-journey');
    assert.deepEqual(migratedJourney.steps[0].activities, []);
    assert.equal(legacyStorage.entries.get('orcode.core.state.v2').schemaVersion, 3);
    assert.deepEqual(legacyStorage.entries.get('orcode.core.state.v1'), legacyState, 'migration must leave the previous version available');

    const corruptedStorage = createStorage();
    corruptedStorage.entries.set('orcode.core.state.v1', { schemaVersion: 2 });
    await assert.rejects(() => new OrcodeCoreRepository(corruptedStorage).listConversations(), /unsupported format/);

    let failFirstRead = true;
    const recoverableStorage = {
        async getData(key, fallback) {
            if (failFirstRead) {
                failFirstRead = false;
                throw new Error('temporary storage failure');
            }
            return fallback;
        },
        async setData() {}
    };
    const recoverableRepository = new OrcodeCoreRepository(recoverableStorage);
    await assert.rejects(() => recoverableRepository.listConversations(), /temporary storage failure/);
    assert.deepEqual(await recoverableRepository.listConversations(), []);
}

run().then(() => process.stdout.write('ORCODE core repository checks passed.\n')).catch(error => {
    process.stderr.write(String(error && error.stack || error) + '\n');
    process.exitCode = 1;
});
