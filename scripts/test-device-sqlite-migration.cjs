'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');
const { openDeviceStorage } = require('../orcode-shell/device-storage.cjs');

const CORE_STATE_KEY = 'orcode.core.state.v2';
const LEGACY_CORE_STATE_KEY = 'orcode.core.state.v1';

function legacyCoreState() {
    return {
        schemaVersion: 1,
        conversations: [{
            id: 'conversation-1',
            title: 'Python basics',
            mode: 'research',
            createdAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T10:01:00.000Z',
            messages: [{
                id: 'message-1',
                role: 'assistant',
                content: 'A module groups reusable code.',
                createdAt: '2026-12-01T10:01:00.000Z',
                citations: [{ sourceId: 'python-docs', sourceVersion: '3.14', locator: 'modules' }]
            }]
        }],
        sources: [{
            id: 'python-docs',
            kind: 'verified',
            title: 'Python documentation',
            uri: 'https://docs.python.org/3/',
            version: '3.14',
            importedAt: '2026-12-01T09:00:00.000Z'
        }],
        journeys: []
    };
}

function migratedLegacyCoreState() {
    return {
        ...legacyCoreState(), schemaVersion: 3, planningSessions: [], journeyProgress: [], journeyRevisions: [],
        journeyTaskRuns: [], journeyTaskSubmissions: []
    };
}

function completeCoreState() {
    const base = legacyCoreState();
    const citation = { sourceId: 'python-docs', sourceVersion: '3.14', locator: 'modules' };
    return {
        schemaVersion: 3,
        conversations: base.conversations,
        sources: base.sources,
        planningSessions: [{
            id: 'planning-1', conversationId: 'conversation-1', status: 'accepted', topic: 'Python modules',
            desiredOutcome: 'Use modules in a small program.',
            profile: { priorExperience: 'basic', targetLevel: 'practical', weeklyMinutes: 90, preferredApproach: 'examples' },
            questions: [
                { id: 'scope', question: 'Which modules?', purpose: 'Choose scope', answer: 'Standard library', skipped: false, askedAt: '2026-12-01T09:10:00.000Z', answeredAt: '2026-12-01T09:11:00.000Z' },
                { id: 'experience', question: 'What have you tried?', skipped: true, askedAt: '2026-12-01T09:12:00.000Z' }
            ],
            assumptions: ['The learner can run a local Python file.'], journeyId: 'journey-main',
            createdAt: '2026-12-01T09:09:00.000Z', updatedAt: '2026-12-01T10:02:00.000Z'
        }],
        journeys: [{
            id: 'journey-main', title: 'Mastering Python modules',
            objective: 'Import, organize, and explain reusable Python modules.', status: 'active', revision: 2,
            createdAt: '2026-12-01T09:20:00.000Z', updatedAt: '2026-12-01T10:02:00.000Z',
            acceptedAt: '2026-12-01T10:02:00.000Z', sourceConversationId: 'conversation-1',
            parentJourneyId: 'journey-parent', planningSessionId: 'planning-1', targetMastery: 'practical',
            estimatedHours: 3.5, outcomes: ['Import a module safely.', 'Explain when to split code into a module.'],
            steps: [
                {
                    id: 'step-intro', title: 'Read and import', objective: 'Understand module imports.', kind: 'concept',
                    sourceCitations: [citation], explanation: 'A module is a reusable Python file.',
                    prerequisites: ['Run a Python script.'], masteryCriteria: ['Explain an import statement.'], estimatedMinutes: 15,
                    activities: [{ id: 'activity-read', kind: 'lesson', title: 'Inspect an import', instructions: 'Read and annotate a short example.', successCriteria: ['Identify the imported module.'], estimatedMinutes: 5 }]
                },
                {
                    id: 'step-practice', title: 'Practice imports', objective: 'Use a module in a short program.', kind: 'practice',
                    sourceCitations: [], prerequisites: [], masteryCriteria: [], activities: [], estimatedMinutes: 20
                }
            ],
            edges: [{ fromStepId: 'step-intro', toStepId: 'step-practice', label: 'Then practice' }]
        }, {
            id: 'journey-parent', title: 'Python foundations', objective: 'Review basic Python concepts.', status: 'active', revision: 1,
            createdAt: '2026-11-28T10:00:00.000Z', updatedAt: '2026-11-29T10:00:00.000Z',
            steps: [{ id: 'parent-step', title: 'Run a script', objective: 'Run a local Python file.', kind: 'concept', sourceCitations: [] }],
            edges: []
        }],
        journeyProgress: [],
        journeyRevisions: [],
        journeyTaskRuns: [],
        journeyTaskSubmissions: []
    };
}

async function run() {
    const temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'orcode-sqlite-migration-'));
    const resolvedTemporaryRoot = path.resolve(temporaryRoot);
    const operatingTempRoot = path.resolve(os.tmpdir()) + path.sep;
    assert.ok(resolvedTemporaryRoot.startsWith(operatingTempRoot), 'test data must stay inside the OS temporary directory');
    let storage;

    try {
        const dataDirectory = path.join(temporaryRoot, 'device-data');
        const backupDirectory = path.join(dataDirectory, 'backups');
        const legacyFilePath = path.join(dataDirectory, 'orcode-device-state.json');
        const databasePath = path.join(dataDirectory, 'orcode.sqlite');
        await fs.mkdir(dataDirectory, { recursive: true });

        const legacyData = {
            version: 1,
            entries: {
                [LEGACY_CORE_STATE_KEY]: legacyCoreState(),
                [CORE_STATE_KEY]: completeCoreState(),
                'orcode.learning.progress.v1': { completed: ['lesson-1', 'lesson-2'], score: 8 },
                'orcode.learning.progress.v1:_no_workspace_': { completed: ['legacy-academy-stage'] },
                'orcode.learning.progress.v1:file%3A%2F%2F%2Fproject-a|file%3A%2F%2F%2Fproject-b': { completed: ['workspace-stage'] }
            }
        };
        const originalText = JSON.stringify(legacyData, null, 2);
        const originalBytes = Buffer.from(originalText, 'utf8');
        await fs.writeFile(legacyFilePath, originalBytes, { flag: 'wx' });

        storage = await openDeviceStorage({ databasePath, legacyFilePath, backupsDirectory: backupDirectory });
        const migratedCore = completeCoreState();
        assert.deepEqual(storage.get(CORE_STATE_KEY), migratedCore, 'legacy conversations, citations, and sources should migrate into the normalized schema');
        assert.equal(storage.get(LEGACY_CORE_STATE_KEY), undefined, 'the legacy core key should not remain a second source of truth');
        assert.deepEqual(storage.get('orcode.learning.progress.v1'), legacyData.entries['orcode.learning.progress.v1']);
        assert.deepEqual(storage.get('orcode.learning.progress.v1:_no_workspace_'), legacyData.entries['orcode.learning.progress.v1:_no_workspace_']);
        assert.deepEqual(storage.get('orcode.learning.progress.v1:file%3A%2F%2F%2Fproject-a|file%3A%2F%2F%2Fproject-b'),
            legacyData.entries['orcode.learning.progress.v1:file%3A%2F%2F%2Fproject-a|file%3A%2F%2F%2Fproject-b']);
        storage.set('orcode.learning.progress.v1', { completed: ['lesson-1', 'lesson-2', 'lesson-3'], score: 10 });
        storage.close();

        const backupFiles = await fs.readdir(backupDirectory);
        const jsonBackup = backupFiles.find(name => name.endsWith('.json'));
        const schemaTwoBackup = backupFiles.find(name => name.startsWith('orcode-pre-normalization-'));
        const schemaThreeBackup = backupFiles.find(name => name.startsWith('orcode-prejourney-'));
        assert.ok(jsonBackup, 'initial import should create a verified JSON backup');
        assert.ok(schemaTwoBackup, 'conversation/source normalization should create a verified rollback snapshot');
        assert.ok(schemaThreeBackup, 'Journey normalization should create a verified rollback snapshot');
        const backupPath = path.join(backupDirectory, jsonBackup);
        assert.deepEqual(await fs.readFile(backupPath), originalBytes, 'JSON import backup must preserve the exact source bytes');
        assert.deepEqual(await fs.readFile(legacyFilePath), originalBytes, 'migration must leave the original JSON untouched');
        assert.equal((await storage.inspectBackup(path.join(backupDirectory, schemaTwoBackup))).schemaVersion, 2,
            'the pre-normalization backup should preserve the previous compatible schema');
        assert.equal((await storage.inspectBackup(path.join(backupDirectory, schemaThreeBackup))).schemaVersion, 3,
            'the pre-Journey backup should preserve the conversation/source schema');

        storage = await openDeviceStorage({ databasePath, legacyFilePath, backupsDirectory: backupDirectory });
        assert.deepEqual(storage.get(CORE_STATE_KEY), migratedCore, 'reopening must preserve normalized learning records');
        assert.deepEqual(storage.get('orcode.learning.progress.v1'), {
            completed: ['lesson-1', 'lesson-2', 'lesson-3'],
            score: 10
        }, 'reopening must not replay old JSON over newer SQLite data');

        const updatedCore = structuredClone(migratedCore);
        updatedCore.conversations[0].messages.push({
            id: 'message-2', role: 'user', content: 'Show me a module example.',
            createdAt: '2026-12-02T10:00:00.000Z', citations: []
        });
        updatedCore.conversations[0].updatedAt = '2026-12-02T10:00:00.000Z';
        storage.set(CORE_STATE_KEY, updatedCore);
        assert.deepEqual(storage.get(CORE_STATE_KEY), updatedCore, 'normalized writes should preserve message and citation order');
        const duplicateCore = structuredClone(updatedCore);
        duplicateCore.conversations.push(structuredClone(duplicateCore.conversations[0]));
        assert.throws(() => storage.set(CORE_STATE_KEY, duplicateCore), /unique identifiers/);
        assert.deepEqual(storage.get(CORE_STATE_KEY), updatedCore, 'a rejected duplicate must leave normalized state unchanged');
        const duplicateJourneyCore = structuredClone(updatedCore);
        duplicateJourneyCore.journeys.push(structuredClone(duplicateJourneyCore.journeys[0]));
        assert.throws(() => storage.set(CORE_STATE_KEY, duplicateJourneyCore), /Journeys must have unique identifiers/);
        assert.deepEqual(storage.get(CORE_STATE_KEY), updatedCore, 'a rejected duplicate Journey must preserve the saved graph');
        const portableBackupPath = path.join(temporaryRoot, 'orcode-portable.orcode-backup');
        const portableBackup = await storage.backupTo(portableBackupPath);
        assert.equal(portableBackup.schemaVersion, 11);
        assert.equal(portableBackup.path.toLowerCase(), portableBackupPath.toLowerCase());
        assert.equal(portableBackup.sha256, require('node:crypto').createHash('sha256').update(await fs.readFile(portableBackupPath)).digest('hex'));
        await assert.rejects(storage.backupTo(portableBackupPath), /already exists/);

        storage.set('orcode.learning.progress.v1', { completed: ['newer-local-work'], score: 99 });
        const newerLocalCore = structuredClone(updatedCore);
        newerLocalCore.conversations[0].title = 'Newer local work';
        storage.set(CORE_STATE_KEY, newerLocalCore);
        const restored = await storage.restoreFrom(portableBackupPath);
        assert.equal(restored.path.toLowerCase(), portableBackupPath.toLowerCase());
        assert.equal(restored.requiresReload, true);
        assert.ok(await fs.stat(restored.safetyBackupPath));
        assert.deepEqual(storage.get('orcode.learning.progress.v1'), {
            completed: ['lesson-1', 'lesson-2', 'lesson-3'],
            score: 10
        }, 'restore should load the selected snapshot into the active adapter');
        assert.deepEqual(storage.get(CORE_STATE_KEY), updatedCore, 'restore should restore normalized conversations and source provenance');

        const safetyStorage = await openDeviceStorage({
            databasePath: restored.safetyBackupPath,
            legacyFilePath: path.join(temporaryRoot, 'missing-before-restore.json'),
            backupsDirectory: path.join(temporaryRoot, 'safety-backups')
        });
        assert.deepEqual(safetyStorage.get('orcode.learning.progress.v1'), { completed: ['newer-local-work'], score: 99 });
        assert.deepEqual(safetyStorage.get(CORE_STATE_KEY), newerLocalCore, 'the safety backup should preserve the pre-restore normalized state');
        safetyStorage.close();

        const invalidBackupPath = path.join(temporaryRoot, 'invalid.orcode-backup');
        await fs.writeFile(invalidBackupPath, Buffer.from('not a SQLite database'));
        await assert.rejects(storage.restoreFrom(invalidBackupPath), /ORCODE backup|SQLite/);
        assert.deepEqual(storage.get('orcode.learning.progress.v1'), {
            completed: ['lesson-1', 'lesson-2', 'lesson-3'],
            score: 10
        }, 'an invalid backup must not change the active database');
        assert.deepEqual(storage.get(CORE_STATE_KEY), updatedCore, 'an invalid backup must not change normalized records');

        const schemaTwoBackupPath = path.join(backupDirectory, schemaTwoBackup);
        const restoredCompatibility = await storage.restoreFrom(schemaTwoBackupPath);
        assert.equal(restoredCompatibility.schemaVersion, 2, 'an earlier verified backup should remain restorable');
        assert.deepEqual(storage.get(CORE_STATE_KEY), completeCoreState(), 'a schema-2 backup should be read through its compatibility state');
        assert.deepEqual(storage.get(LEGACY_CORE_STATE_KEY), legacyCoreState());
        storage.close();

        storage = await openDeviceStorage({ databasePath, legacyFilePath, backupsDirectory: backupDirectory });
        assert.deepEqual(storage.get(CORE_STATE_KEY), migratedCore, 'opening a schema-2 database should reapply all normalization');

        const schemaThreeBackupPath = path.join(backupDirectory, schemaThreeBackup);
        const restoredJourneyCompatibility = await storage.restoreFrom(schemaThreeBackupPath);
        assert.equal(restoredJourneyCompatibility.schemaVersion, 3, 'a conversation-normalized snapshot should remain restorable');
        assert.deepEqual(storage.get(CORE_STATE_KEY), migratedCore, 'schema 3 should read Journeys from its compatibility record');
        storage.close();
        storage = await openDeviceStorage({ databasePath, legacyFilePath, backupsDirectory: backupDirectory });
        assert.deepEqual(storage.get(CORE_STATE_KEY), migratedCore, 'opening a schema-3 database should re-normalize Journeys');

        storage.set('test.delete-me', { value: true });
        storage.set('test.delete-me', undefined);
        storage.close();

        storage = await openDeviceStorage({ databasePath, legacyFilePath, backupsDirectory: backupDirectory });
        assert.equal(storage.get('test.delete-me', null), null, 'undefined should delete the stored key');
        assert.deepEqual(storage.get('orcode.learning.progress.v1'), legacyData.entries['orcode.learning.progress.v1'],
            'restoring a schema-2 backup and reapplying migration should preserve compatibility data');
        const journeyWithProgress = {
            ...storage.get(CORE_STATE_KEY),
            journeyProgress: [
                { journeyId: 'journey-main', stepId: 'step-intro', status: 'completed', startedAt: '2026-12-01T10:10:00.000Z', updatedAt: '2026-12-01T10:20:00.000Z', completedAt: '2026-12-01T10:20:00.000Z' },
                { journeyId: 'journey-main', stepId: 'step-practice', status: 'in-progress', startedAt: '2026-12-01T10:21:00.000Z', updatedAt: '2026-12-01T10:21:00.000Z' }
            ]
        };
        storage.set(CORE_STATE_KEY, journeyWithProgress);
        assert.deepEqual(storage.get(CORE_STATE_KEY), journeyWithProgress, 'normalized Journey progress should round-trip through the current schema');

        const originalJourney = journeyWithProgress.journeys.find(journey => journey.id === 'journey-main');
        const firstRevision = { ...structuredClone(originalJourney), title: 'Older Python modules Journey', revision: 1, status: 'draft' };
        delete firstRevision.acceptedAt;
        const journeyWithHistory = {
            ...journeyWithProgress,
            journeyProgress: journeyWithProgress.journeyProgress.map(progress => progress.stepId === 'step-practice'
                ? { ...progress, pausedAt: '2026-12-01T10:22:00.000Z' }
                : progress),
            journeyRevisions: [{
                journeyId: originalJourney.id,
                revision: 1,
                savedAt: '2026-12-01T09:55:00.000Z',
                snapshot: firstRevision
            }]
        };
        storage.set(CORE_STATE_KEY, journeyWithHistory);
        assert.deepEqual(storage.get(CORE_STATE_KEY), journeyWithHistory, 'Journey revision snapshots and pause state should round-trip through schema 7');
        const changedHistory = structuredClone(journeyWithHistory);
        changedHistory.journeyRevisions[0].snapshot.title = 'Changed old version';
        assert.throws(() => storage.set(CORE_STATE_KEY, changedHistory), /history is immutable/);
        assert.throws(() => storage.set(CORE_STATE_KEY, { ...journeyWithHistory, journeyRevisions: [] }), /history is immutable/);
        assert.deepEqual(storage.get(CORE_STATE_KEY), journeyWithHistory, 'rejected history edits must leave the saved versions unchanged');
        storage.close();
        storage = await openDeviceStorage({ databasePath, legacyFilePath, backupsDirectory: backupDirectory });
        const localSource = {
            id: 'local-python-notes', kind: 'user-file', title: 'Python notes', uri: 'local://source/local-python-notes',
            version: 'sha256:' + 'c'.repeat(64), importedAt: '2026-12-02T10:30:00.000Z', contentHash: 'c'.repeat(64)
        };
        const journeyWithSource = {
            ...structuredClone(journeyWithHistory),
            sources: [...journeyWithHistory.sources, localSource]
        };
        journeyWithSource.journeys.find(journey => journey.id === 'journey-main').steps[0].activities[0].codeExercise = {
            language: 'javascript',
            starterCode: 'console.log("mini exercise works");',
            expectedOutput: 'mini exercise works'
        };
        storage.set(CORE_STATE_KEY, journeyWithSource);
        storage.close();
        storage = await openDeviceStorage({ databasePath, legacyFilePath, backupsDirectory: backupDirectory });
        assert.deepEqual(storage.get(CORE_STATE_KEY), journeyWithSource,
            'versioned mini exercises must survive closing and reopening the local database');
        const sourcePassage = { sourceId: localSource.id, sourceVersion: localSource.version, locator: 'lines:1-2', text: 'Python modules can be imported into another file.', position: 0 };
        storage.indexSourcePassages(localSource, [sourcePassage]);
        assert.deepEqual(storage.get(CORE_STATE_KEY), journeyWithSource, 'source passages must stay outside the conversation/Journey state payload');
        const indexedResults = storage.searchKnowledge('Python modules imported', 6);
        assert.equal(indexedResults.length, 1, 'the SQLite full-text index should retrieve the matching source passage');
        assert.deepEqual(indexedResults[0].citation, {
            sourceId: localSource.id, sourceVersion: localSource.version, locator: sourcePassage.locator, excerpt: sourcePassage.text
        });
        assert.throws(() => storage.indexSourcePassages(localSource, [{ ...sourcePassage, text: 'Modified source text' }]), /passages are append-only/);
        assert.equal(storage.searchKnowledge('Python modules imported', 6)[0].text, sourcePassage.text,
            'a rejected passage edit must not change indexed source content');
        assert.deepEqual(storage.get(CORE_STATE_KEY), journeyWithSource, 'Journey stage progress and revisions should survive app restart');
        const progressBackupPath = path.join(backupDirectory, 'journey-progress.orcode-backup');
        assert.equal((await storage.backupTo(progressBackupPath)).schemaVersion, 11,
            'the source index, Journey history, completion records, and mini exercises should use schema 11');
        const completedJourneyState = structuredClone(journeyWithSource);
        const completedJourney = completedJourneyState.journeys.find(journey => journey.id === 'journey-main');
        completedJourney.status = 'completed';
        completedJourney.completedAt = '2026-12-03T10:30:00.000Z';
        const completedAt = completedJourney.completedAt;
        completedJourneyState.journeyProgress = completedJourney.steps.map(step => ({
            journeyId: completedJourney.id,
            stepId: step.id,
            status: 'completed',
            startedAt: '2026-12-03T10:00:00.000Z',
            updatedAt: completedAt,
            completedAt
        }));
        storage.set(CORE_STATE_KEY, completedJourneyState);
        assert.deepEqual(storage.get(CORE_STATE_KEY), completedJourneyState,
            'Journey completion timestamp and completed status round-trip through the additive completion table');
        storage.set(CORE_STATE_KEY, { ...journeyWithSource, journeyProgress: [] });
        await storage.restoreFrom(progressBackupPath);
        assert.deepEqual(storage.get(CORE_STATE_KEY), journeyWithSource,
            'schema-11 restore should preserve source metadata, Journey progress, pause state, revision history, and mini exercises');
        assert.equal(storage.searchKnowledge('Python modules imported', 6)[0].text, sourcePassage.text,
            'schema-11 restore should preserve the SQLite full-text source index');
        storage.close();

        const schemaTenDatabasePath = path.join(temporaryRoot, 'schema-ten.sqlite');
        await fs.copyFile(progressBackupPath, schemaTenDatabasePath);
        const schemaTenDatabase = new Database(schemaTenDatabasePath);
        schemaTenDatabase.pragma('journal_mode = DELETE');
        schemaTenDatabase.transaction(() => {
            schemaTenDatabase.prepare('DELETE FROM orcode_migrations WHERE version = 11').run();
            schemaTenDatabase.exec('ALTER TABLE orcode_journey_activities DROP COLUMN code_exercise_json');
        })();
        schemaTenDatabase.close();
        storage = await openDeviceStorage({
            databasePath: schemaTenDatabasePath,
            legacyFilePath: path.join(temporaryRoot, 'missing-schema-ten-json.json'),
            backupsDirectory: path.join(temporaryRoot, 'schema-ten-backups')
        });
        const upgradedSchemaTenState = storage.get(CORE_STATE_KEY);
        const expectedSchemaTenState = structuredClone(journeyWithSource);
        delete expectedSchemaTenState.journeys.find(journey => journey.id === 'journey-main').steps[0].activities[0].codeExercise;
        assert.deepEqual(upgradedSchemaTenState, expectedSchemaTenState,
            'schema-10 data must upgrade without changing existing Journey content');
        assert.equal((await storage.backupTo(path.join(temporaryRoot, 'upgraded-schema-ten.orcode-backup'))).schemaVersion, 11,
            'opening a schema-10 database should apply mini-exercise migration 11');
        const migrationBackupNames = await fs.readdir(path.join(temporaryRoot, 'schema-ten-backups'));
        assert.ok(migrationBackupNames.some(name => name.startsWith('orcode-pre-mini-code-')),
            'migration 11 should keep a verified pre-migration snapshot when Journeys exist');
        storage.close();

        const schemaFiveDatabasePath = path.join(temporaryRoot, 'schema-five.sqlite');
        await fs.copyFile(progressBackupPath, schemaFiveDatabasePath);
        const schemaFiveDatabase = new Database(schemaFiveDatabasePath);
        schemaFiveDatabase.pragma('journal_mode = DELETE');
        schemaFiveDatabase.transaction(() => {
            schemaFiveDatabase.prepare('DELETE FROM orcode_journey_revision_history').run();
            schemaFiveDatabase.prepare('DELETE FROM orcode_migrations WHERE version IN (6, 7, 8, 9, 10, 11)').run();
            schemaFiveDatabase.exec('DROP TABLE orcode_journey_revision_history');
            schemaFiveDatabase.exec('DROP TABLE orcode_journey_completion');
            schemaFiveDatabase.exec('ALTER TABLE orcode_journey_step_progress DROP COLUMN paused_at');
            schemaFiveDatabase.exec('DROP TABLE orcode_source_passages_fts');
            schemaFiveDatabase.exec('DROP TABLE orcode_source_passages');
            schemaFiveDatabase.exec('ALTER TABLE orcode_journey_activities DROP COLUMN code_exercise_json');
        })();
        schemaFiveDatabase.close();
        storage = await openDeviceStorage({
            databasePath: schemaFiveDatabasePath,
            legacyFilePath: path.join(temporaryRoot, 'missing-schema-five-json.json'),
            backupsDirectory: path.join(temporaryRoot, 'schema-five-backups')
        });
        const upgradedSchemaFiveState = storage.get(CORE_STATE_KEY);
        assert.deepEqual(upgradedSchemaFiveState.journeyProgress.map(({ pausedAt, ...progress }) => progress),
            journeyWithHistory.journeyProgress.map(({ pausedAt, ...progress }) => progress),
            'migrations 6 and 7 should preserve schema-5 learner progress');
        assert.deepEqual(upgradedSchemaFiveState.journeyRevisions, [],
            'migration 6 should initialize empty revision history for existing schema-5 databases');
        assert.equal(upgradedSchemaFiveState.journeyProgress[1].pausedAt, undefined,
            'older schemas should not acquire pause timestamps they never stored');
        storage.close();

        const recoveryDirectory = path.join(temporaryRoot, 'recoverable-data');
        const recoveryBackupDirectory = path.join(recoveryDirectory, 'backups');
        const recoveryFilePath = path.join(recoveryDirectory, 'orcode-device-state.json');
        const recoveryDatabasePath = path.join(recoveryDirectory, 'orcode.sqlite');
        await fs.mkdir(recoveryDirectory, { recursive: true });
        const malformedBytes = Buffer.from('{ invalid JSON', 'utf8');
        await fs.writeFile(recoveryFilePath, malformedBytes, { flag: 'wx' });

        await assert.rejects(
            openDeviceStorage({
                databasePath: recoveryDatabasePath,
                legacyFilePath: recoveryFilePath,
                backupsDirectory: recoveryBackupDirectory
            }),
            /JSON|Unexpected|valid|format/i,
            'malformed source data must stop migration'
        );
        assert.deepEqual(await fs.readFile(recoveryFilePath), malformedBytes, 'failed migration must preserve malformed source bytes');

        const recoveredData = { version: 1, entries: { [LEGACY_CORE_STATE_KEY]: legacyCoreState() } };
        const recoveredBytes = Buffer.from(JSON.stringify(recoveredData), 'utf8');
        await fs.writeFile(recoveryFilePath, recoveredBytes);
        storage = await openDeviceStorage({
            databasePath: recoveryDatabasePath,
            legacyFilePath: recoveryFilePath,
            backupsDirectory: recoveryBackupDirectory
        });
        assert.deepEqual(storage.get(CORE_STATE_KEY), migratedLegacyCoreState());
        storage.close();
        const recoveryBackups = await fs.readdir(recoveryBackupDirectory);
        const recoveryJsonBackup = recoveryBackups.find(name => name.endsWith('.json'));
        assert.ok(recoveryJsonBackup);
        assert.deepEqual(await fs.readFile(path.join(recoveryBackupDirectory, recoveryJsonBackup)), recoveredBytes);

        const failedMigrationDirectory = path.join(temporaryRoot, 'failed-journey-normalization');
        const failedMigrationDatabase = path.join(failedMigrationDirectory, 'orcode.sqlite');
        const failedMigrationBackups = path.join(failedMigrationDirectory, 'backups');
        const invalidCore = completeCoreState();
        invalidCore.journeys.push(structuredClone(invalidCore.journeys[0]));
        const invalidLegacyFile = path.join(failedMigrationDirectory, 'orcode-device-state.json');
        await fs.mkdir(failedMigrationDirectory, { recursive: true });
        await fs.writeFile(invalidLegacyFile, JSON.stringify({ version: 1, entries: { [CORE_STATE_KEY]: invalidCore } }));
        await assert.rejects(openDeviceStorage({
            databasePath: failedMigrationDatabase,
            legacyFilePath: invalidLegacyFile,
            backupsDirectory: failedMigrationBackups
        }), /Journeys must have unique identifiers/);
        const unchangedDatabase = new Database(failedMigrationDatabase, { fileMustExist: true });
        try {
            assert.ok(unchangedDatabase.prepare('SELECT 1 FROM orcode_migrations WHERE version = 3').get(),
                'the earlier conversation/source migration should remain applied');
            assert.equal(unchangedDatabase.prepare('SELECT 1 FROM orcode_migrations WHERE version = 4').get(), undefined,
                'a failed Journey migration must not record migration 4');
            const residual = JSON.parse(unchangedDatabase.prepare('SELECT value_json FROM orcode_storage WHERE key = ?')
                .get(CORE_STATE_KEY).value_json);
            assert.deepEqual(residual.journeys, invalidCore.journeys,
                'a failed Journey migration must preserve the compatibility Journey records');
            const repairedState = completeCoreState();
            const repairedResidual = { ...residual, journeys: repairedState.journeys, planningSessions: repairedState.planningSessions };
            unchangedDatabase.prepare('UPDATE orcode_storage SET value_json = ? WHERE key = ?')
                .run(JSON.stringify(repairedResidual), CORE_STATE_KEY);
        } finally {
            unchangedDatabase.close();
        }
        assert.ok((await fs.readdir(failedMigrationBackups)).some(name => name.endsWith('.orcode-backup')),
            'a failed normalization should retain the verified rollback snapshot');

        storage = await openDeviceStorage({
            databasePath: failedMigrationDatabase,
            legacyFilePath: invalidLegacyFile,
            backupsDirectory: failedMigrationBackups
        });
        assert.deepEqual(storage.get(CORE_STATE_KEY), completeCoreState(), 'a repaired Journey migration should retry without data loss');
        storage.close();

        process.stdout.write('Device SQLite checks passed: atomic conversation/source/Journey normalization, separately indexed local passages and FTS search, stage progress, pause state, Journey completion, revision history and mini-exercise round-trip/restart, schema-11 backup/restore, schema-10 upgrade, append-only source/history validation, failed-migration recovery, schema-2/3/5 re-migration, exact citations, planning answers/skips, source pins, safety copy, import, idempotency, writes, integrity, and malformed-file recovery.\n');
    } finally {
        storage?.close();
        const resolvedCleanupPath = path.resolve(temporaryRoot);
        assert.ok(resolvedCleanupPath.startsWith(operatingTempRoot), 'cleanup target must stay inside the OS temporary directory');
        await fs.rm(resolvedCleanupPath, { recursive: true, force: true });
    }
}

run().catch(error => {
    process.stderr.write(String(error.stack || error) + '\n');
    if (error.cause) process.stderr.write(`Caused by: ${String(error.cause.stack || error.cause)}\n`);
    process.exitCode = 1;
});
