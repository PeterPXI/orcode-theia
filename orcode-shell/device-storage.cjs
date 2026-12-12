'use strict';

const fs = require('node:fs/promises');
const fsNative = require('node:fs');
const fsConstants = fsNative.constants;
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');
const { resolveDeviceData, isSafeDeviceDataKey } = require('../orcode-learning/lib/core/orcode-device-data.js');
const { assertOrcodeCoreState, emptyOrcodeCoreState, tokenizeKnowledgeText } = require('../orcode-learning/lib/core/orcode-core.js');

const CURRENT_SCHEMA_VERSION = 11;
const CORE_STATE_KEY = 'orcode.core.state.v2';
const LEGACY_CORE_STATE_KEY = 'orcode.core.state.v1';

function configureDatabase(database) {
    database.pragma('journal_mode = WAL');
    database.pragma('synchronous = FULL');
    database.pragma('foreign_keys = ON');
    database.pragma('busy_timeout = 5000');
}

async function hashFile(filePath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const stream = fsNative.createReadStream(filePath);
        stream.on('data', chunk => hash.update(chunk));
        stream.once('error', reject);
        stream.once('end', () => resolve(hash.digest('hex')));
    });
}

async function syncFile(filePath) {
    const handle = await fs.open(filePath, 'r+');
    try { await handle.sync(); }
    finally { await handle.close(); }
}

function readNormalizedCoreStateV3(database) {
    const residualRow = database.prepare('SELECT value_json FROM orcode_storage WHERE key = ?').get(CORE_STATE_KEY);
    const residual = residualRow ? JSON.parse(residualRow.value_json) : emptyOrcodeCoreState();
    if (!residual || ![2, 3].includes(residual.schemaVersion) || !Array.isArray(residual.conversations)
        || !Array.isArray(residual.sources) || residual.conversations.length || residual.sources.length) {
        throw new Error('The normalized local learning records are inconsistent with their compatibility record.');
    }

    const sources = database.prepare(`
        SELECT id, kind, title, uri, version, imported_at, content_hash
        FROM orcode_sources ORDER BY position
    `).all().map(row => ({
        id: row.id,
        kind: row.kind,
        title: row.title,
        uri: row.uri,
        version: row.version,
        importedAt: row.imported_at,
        ...(row.content_hash === null ? {} : { contentHash: row.content_hash })
    }));
    const conversations = database.prepare(`
        SELECT id, title, mode, created_at, updated_at
        FROM orcode_conversations ORDER BY position
    `).all().map(row => {
        const messages = database.prepare(`
            SELECT id, role, content, created_at
            FROM orcode_messages WHERE conversation_id = ? ORDER BY position
        `).all(row.id).map(message => ({
            id: message.id,
            role: message.role,
            content: message.content,
            createdAt: message.created_at,
            citations: database.prepare(`
                SELECT source_id, source_version, locator, excerpt
                FROM orcode_message_citations WHERE conversation_id = ? AND message_id = ? ORDER BY position
            `).all(row.id, message.id).map(citation => ({
                sourceId: citation.source_id,
                sourceVersion: citation.source_version,
                locator: citation.locator,
                ...(citation.excerpt === null ? {} : { excerpt: citation.excerpt })
            }))
        }));
        return {
            id: row.id,
            title: row.title,
            mode: row.mode,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            messages
        };
    });

    return assertOrcodeCoreState({ ...residual, conversations, sources });
}

function replaceNormalizedCoreState(database, value, timestamp = new Date().toISOString()) {
    if (value === undefined) {
        database.exec('DELETE FROM orcode_conversations; DELETE FROM orcode_sources;');
        database.prepare('DELETE FROM orcode_storage WHERE key IN (?, ?)').run(CORE_STATE_KEY, LEGACY_CORE_STATE_KEY);
        return;
    }

    const state = assertOrcodeCoreState(value);
    const conversationIds = new Set();
    for (const conversation of state.conversations) {
        if (conversationIds.has(conversation.id)) throw new Error('Saved conversations must have unique identifiers.');
        conversationIds.add(conversation.id);
        const messageIds = new Set();
        for (const message of conversation.messages) {
            if (messageIds.has(message.id)) throw new Error('Messages in one conversation must have unique identifiers.');
            messageIds.add(message.id);
        }
    }
    const sourceVersions = new Set();
    for (const source of state.sources) {
        const key = `${source.id}\u0000${source.version}`;
        if (sourceVersions.has(key)) throw new Error('A source version may only be stored once.');
        sourceVersions.add(key);
    }

    database.exec('DELETE FROM orcode_conversations; DELETE FROM orcode_sources;');
    const insertSource = database.prepare(`
        INSERT INTO orcode_sources (position, id, version, kind, title, uri, imported_at, content_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    state.sources.forEach((source, position) => insertSource.run(
        position, source.id, source.version, source.kind, source.title, source.uri, source.importedAt, source.contentHash ?? null
    ));

    const insertConversation = database.prepare(`
        INSERT INTO orcode_conversations (position, id, title, mode, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertMessage = database.prepare(`
        INSERT INTO orcode_messages (conversation_id, position, id, role, content, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
    `);
    const insertCitation = database.prepare(`
        INSERT INTO orcode_message_citations
            (conversation_id, message_id, position, source_id, source_version, locator, excerpt)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    state.conversations.forEach((conversation, position) => {
        insertConversation.run(position, conversation.id, conversation.title, conversation.mode, conversation.createdAt, conversation.updatedAt);
        conversation.messages.forEach((message, messagePosition) => {
            insertMessage.run(conversation.id, messagePosition, message.id, message.role, message.content, message.createdAt);
            message.citations.forEach((citation, citationPosition) => insertCitation.run(
                conversation.id, message.id, citationPosition, citation.sourceId, citation.sourceVersion,
                citation.locator, citation.excerpt ?? null
            ));
        });
    });

    const residual = { ...state, conversations: [], sources: [] };
    const encoded = JSON.stringify(residual);
    database.prepare(`
        INSERT INTO orcode_storage (key, value_json, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
    `).run(CORE_STATE_KEY, encoded, timestamp);
    database.prepare('DELETE FROM orcode_storage WHERE key = ?').run(LEGACY_CORE_STATE_KEY);
}

function readNormalizedCoreStateV4(database) {
    const base = readNormalizedCoreStateV3(database);
    if (base.journeys.length || base.planningSessions.length) {
        throw new Error('The normalized Journey tables conflict with an older compatibility record.');
    }

    const sessions = database.prepare(`
        SELECT id, conversation_id, status, topic, desired_outcome, prior_experience,
               target_level, weekly_minutes, preferred_approach, created_at, updated_at
        FROM orcode_planning_sessions ORDER BY position
    `).all().map(row => ({
        id: row.id,
        conversationId: row.conversation_id,
        status: row.status,
        topic: row.topic,
        desiredOutcome: row.desired_outcome,
        profile: {
            ...(row.prior_experience === null ? {} : { priorExperience: row.prior_experience }),
            ...(row.target_level === null ? {} : { targetLevel: row.target_level }),
            ...(row.weekly_minutes === null ? {} : { weeklyMinutes: row.weekly_minutes }),
            ...(row.preferred_approach === null ? {} : { preferredApproach: row.preferred_approach })
        },
        questions: database.prepare(`
            SELECT id, question, purpose, answer, skipped, asked_at, answered_at
            FROM orcode_planning_questions WHERE session_id = ? ORDER BY position
        `).all(row.id).map(question => ({
            id: question.id,
            question: question.question,
            ...(question.purpose === null ? {} : { purpose: question.purpose }),
            ...(question.answer === null ? {} : { answer: question.answer }),
            skipped: question.skipped === 1,
            askedAt: question.asked_at,
            ...(question.answered_at === null ? {} : { answeredAt: question.answered_at })
        })),
        assumptions: database.prepare(`
            SELECT value FROM orcode_planning_assumptions WHERE session_id = ? ORDER BY position
        `).all(row.id).map(item => item.value),
        createdAt: row.created_at,
        updatedAt: row.updated_at
    }));

    const activityColumns = new Set(database.prepare('PRAGMA table_info(orcode_journey_activities)').all().map(column => column.name));
    const hasCodeExercise = activityColumns.has('code_exercise_json');
    const journeys = database.prepare(`
        SELECT id, title, objective, status, revision, created_at, updated_at, accepted_at,
               source_conversation_id, parent_journey_id, planning_session_id, target_mastery,
               estimated_hours, has_outcomes
        FROM orcode_journeys ORDER BY position
    `).all().map(row => {
        const outcomes = database.prepare(`
            SELECT value FROM orcode_journey_outcomes WHERE journey_id = ? ORDER BY position
        `).all(row.id).map(item => item.value);
        const steps = database.prepare(`
            SELECT id, title, objective, kind, explanation, estimated_minutes,
                   has_prerequisites, has_mastery_criteria, has_activities
            FROM orcode_journey_steps WHERE journey_id = ? ORDER BY position
        `).all(row.id).map(step => {
            const citations = database.prepare(`
                SELECT source_id, source_version, locator, excerpt
                FROM orcode_journey_step_citations WHERE journey_id = ? AND step_id = ? ORDER BY position
            `).all(row.id, step.id).map(citation => ({
                sourceId: citation.source_id,
                sourceVersion: citation.source_version,
                locator: citation.locator,
                ...(citation.excerpt === null ? {} : { excerpt: citation.excerpt })
            }));
            const prerequisites = database.prepare(`
                SELECT value FROM orcode_journey_prerequisites WHERE journey_id = ? AND step_id = ? ORDER BY position
            `).all(row.id, step.id).map(item => item.value);
            const masteryCriteria = database.prepare(`
                SELECT value FROM orcode_journey_mastery_criteria WHERE journey_id = ? AND step_id = ? ORDER BY position
            `).all(row.id, step.id).map(item => item.value);
            const activities = database.prepare(`
                SELECT id, kind, title, instructions, estimated_minutes${hasCodeExercise ? ', code_exercise_json' : ''}
                FROM orcode_journey_activities WHERE journey_id = ? AND step_id = ? ORDER BY position
            `).all(row.id, step.id).map(activity => ({
                id: activity.id,
                kind: activity.kind,
                title: activity.title,
                instructions: activity.instructions,
                ...(hasCodeExercise && activity.code_exercise_json !== null
                    ? { codeExercise: JSON.parse(activity.code_exercise_json) }
                    : {}),
                successCriteria: database.prepare(`
                    SELECT value FROM orcode_journey_activity_criteria
                    WHERE journey_id = ? AND step_id = ? AND activity_id = ? ORDER BY position
                `).all(row.id, step.id, activity.id).map(item => item.value),
                estimatedMinutes: activity.estimated_minutes
            }));
            return {
                id: step.id,
                title: step.title,
                objective: step.objective,
                kind: step.kind,
                sourceCitations: citations,
                ...(step.explanation === null ? {} : { explanation: step.explanation }),
                ...(step.has_prerequisites ? { prerequisites } : {}),
                ...(step.has_mastery_criteria ? { masteryCriteria } : {}),
                ...(step.estimated_minutes === null ? {} : { estimatedMinutes: step.estimated_minutes }),
                ...(step.has_activities ? { activities } : {})
            };
        });
        const edges = database.prepare(`
            SELECT from_step_id, to_step_id, label FROM orcode_journey_edges
            WHERE journey_id = ? ORDER BY position
        `).all(row.id).map(edge => ({
            fromStepId: edge.from_step_id,
            toStepId: edge.to_step_id,
            ...(edge.label === null ? {} : { label: edge.label })
        }));
        return {
            id: row.id,
            title: row.title,
            objective: row.objective,
            status: row.status,
            revision: row.revision,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            ...(row.accepted_at === null ? {} : { acceptedAt: row.accepted_at }),
            ...(row.source_conversation_id === null ? {} : { sourceConversationId: row.source_conversation_id }),
            ...(row.parent_journey_id === null ? {} : { parentJourneyId: row.parent_journey_id }),
            ...(row.planning_session_id === null ? {} : { planningSessionId: row.planning_session_id }),
            ...(row.target_mastery === null ? {} : { targetMastery: row.target_mastery }),
            ...(row.estimated_hours === null ? {} : { estimatedHours: row.estimated_hours }),
            ...(row.has_outcomes ? { outcomes } : {}),
            steps,
            edges
        };
    });

    const journeyBySession = new Map(journeys
        .filter(journey => journey.planningSessionId)
        .map(journey => [journey.planningSessionId, journey.id]));
    const planningSessions = sessions.map(session => ({
        ...session,
        ...(journeyBySession.has(session.id) ? { journeyId: journeyBySession.get(session.id) } : {})
    }));
    return assertOrcodeCoreState({ ...base, journeys, planningSessions });
}

function readNormalizedCoreStateV5(database) {
    const base = readNormalizedCoreStateV4(database);
    const journeyProgress = database.prepare(`
        SELECT journey_id, step_id, status, started_at, updated_at, completed_at
        FROM orcode_journey_step_progress ORDER BY journey_id, step_id
    `).all().map(row => ({
        journeyId: row.journey_id,
        stepId: row.step_id,
        status: row.status,
        startedAt: row.started_at,
        updatedAt: row.updated_at,
        ...(row.completed_at === null ? {} : { completedAt: row.completed_at })
    }));
    return assertOrcodeCoreState({ ...base, journeyProgress });
}

function replaceNormalizedJourneyState(database, state) {
    const journeys = state.journeys ?? [];
    const planningSessions = state.planningSessions ?? [];
    const journeyIds = new Set();
    const sessionIds = new Set();
    const parentByJourney = new Map();
    const linkedSessions = new Set();
    for (const session of planningSessions) {
        if (sessionIds.has(session.id)) throw new Error('Journey planning sessions must have unique identifiers.');
        sessionIds.add(session.id);
    }
    for (const journey of journeys) {
        if (journeyIds.has(journey.id)) throw new Error('Journeys must have unique identifiers.');
        journeyIds.add(journey.id);
        if (journey.planningSessionId) {
            if (linkedSessions.has(journey.planningSessionId)) throw new Error('A planning session can create only one Journey.');
            linkedSessions.add(journey.planningSessionId);
        }
        if (journey.parentJourneyId) parentByJourney.set(journey.id, journey.parentJourneyId);
    }
    for (const [journeyId, parentId] of parentByJourney) {
        if (journeyId === parentId || !journeyIds.has(parentId)) throw new Error('A Journey branch must reference a different saved parent Journey.');
    }
    const visitedParents = new Set();
    for (const journeyId of journeyIds) {
        const chain = new Set();
        let current = journeyId;
        while (parentByJourney.has(current)) {
            if (chain.has(current)) throw new Error('Journey branches cannot contain cycles.');
            if (visitedParents.has(current)) break;
            chain.add(current);
            current = parentByJourney.get(current);
        }
        for (const id of chain) visitedParents.add(id);
    }

    database.exec('DELETE FROM orcode_journeys; DELETE FROM orcode_planning_sessions;');
    const insertSession = database.prepare(`
        INSERT INTO orcode_planning_sessions
            (position, id, conversation_id, status, topic, desired_outcome, prior_experience,
             target_level, weekly_minutes, preferred_approach, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertQuestion = database.prepare(`
        INSERT INTO orcode_planning_questions
            (session_id, position, id, question, purpose, answer, skipped, asked_at, answered_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertAssumption = database.prepare(`
        INSERT INTO orcode_planning_assumptions (session_id, position, value) VALUES (?, ?, ?)
    `);
    planningSessions.forEach((session, position) => {
        insertSession.run(position, session.id, session.conversationId, session.status, session.topic, session.desiredOutcome,
            session.profile.priorExperience ?? null, session.profile.targetLevel ?? null,
            session.profile.weeklyMinutes ?? null, session.profile.preferredApproach ?? null,
            session.createdAt, session.updatedAt);
        session.questions.forEach((question, questionPosition) => insertQuestion.run(
            session.id, questionPosition, question.id, question.question, question.purpose ?? null,
            question.answer ?? null, question.skipped ? 1 : 0, question.askedAt, question.answeredAt ?? null
        ));
        session.assumptions.forEach((assumption, assumptionPosition) => insertAssumption.run(session.id, assumptionPosition, assumption));
    });

    const insertJourney = database.prepare(`
        INSERT INTO orcode_journeys
            (position, id, title, objective, status, revision, created_at, updated_at, accepted_at,
             source_conversation_id, parent_journey_id, planning_session_id, target_mastery, estimated_hours, has_outcomes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    journeys.forEach((journey, position) => insertJourney.run(
        position, journey.id, journey.title, journey.objective, journey.status, journey.revision,
        journey.createdAt, journey.updatedAt, journey.acceptedAt ?? null, journey.sourceConversationId ?? null,
        journey.parentJourneyId ?? null, journey.planningSessionId ?? null, journey.targetMastery ?? null,
        journey.estimatedHours ?? null, journey.outcomes === undefined ? 0 : 1
    ));

    const insertOutcome = database.prepare('INSERT INTO orcode_journey_outcomes (journey_id, position, value) VALUES (?, ?, ?)');
    const insertStep = database.prepare(`
        INSERT INTO orcode_journey_steps
            (journey_id, id, position, title, objective, kind, explanation, estimated_minutes,
             has_prerequisites, has_mastery_criteria, has_activities)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertPrerequisite = database.prepare('INSERT INTO orcode_journey_prerequisites (journey_id, step_id, position, value) VALUES (?, ?, ?, ?)');
    const insertMastery = database.prepare('INSERT INTO orcode_journey_mastery_criteria (journey_id, step_id, position, value) VALUES (?, ?, ?, ?)');
    const insertStepCitation = database.prepare(`
        INSERT INTO orcode_journey_step_citations
            (journey_id, step_id, position, source_id, source_version, locator, excerpt)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const hasCodeExercise = new Set(database.prepare('PRAGMA table_info(orcode_journey_activities)').all()
        .map(column => column.name)).has('code_exercise_json');
    const insertActivity = database.prepare(hasCodeExercise ? `
        INSERT INTO orcode_journey_activities
            (journey_id, step_id, id, position, kind, title, instructions, estimated_minutes, code_exercise_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ` : `
        INSERT INTO orcode_journey_activities
            (journey_id, step_id, id, position, kind, title, instructions, estimated_minutes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertActivityCriterion = database.prepare(`
        INSERT INTO orcode_journey_activity_criteria
            (journey_id, step_id, activity_id, position, value) VALUES (?, ?, ?, ?, ?)
    `);
    const insertEdge = database.prepare(`
        INSERT INTO orcode_journey_edges (journey_id, position, from_step_id, to_step_id, label)
        VALUES (?, ?, ?, ?, ?)
    `);
    journeys.forEach(journey => {
        if (journey.outcomes) journey.outcomes.forEach((outcome, position) => insertOutcome.run(journey.id, position, outcome));
        journey.steps.forEach((step, stepPosition) => {
            insertStep.run(journey.id, step.id, stepPosition, step.title, step.objective, step.kind,
                step.explanation ?? null, step.estimatedMinutes ?? null,
                step.prerequisites === undefined ? 0 : 1,
                step.masteryCriteria === undefined ? 0 : 1,
                step.activities === undefined ? 0 : 1);
            (step.prerequisites ?? []).forEach((item, position) => insertPrerequisite.run(journey.id, step.id, position, item));
            (step.masteryCriteria ?? []).forEach((item, position) => insertMastery.run(journey.id, step.id, position, item));
            step.sourceCitations.forEach((citation, position) => insertStepCitation.run(
                journey.id, step.id, position, citation.sourceId, citation.sourceVersion,
                citation.locator, citation.excerpt ?? null
            ));
            (step.activities ?? []).forEach((activity, activityPosition) => {
                const activityValues = [journey.id, step.id, activity.id, activityPosition,
                    activity.kind, activity.title, activity.instructions, activity.estimatedMinutes];
                insertActivity.run(...(hasCodeExercise
                    ? [...activityValues, activity.codeExercise === undefined ? null : JSON.stringify(activity.codeExercise)]
                    : activityValues));
                activity.successCriteria.forEach((criterion, criterionPosition) => insertActivityCriterion.run(
                    journey.id, step.id, activity.id, criterionPosition, criterion
                ));
            });
        });
        journey.edges.forEach((edge, position) => insertEdge.run(
            journey.id, position, edge.fromStepId, edge.toStepId, edge.label ?? null
        ));
    });
}

function replaceNormalizedCoreStateV4(database, value, timestamp = new Date().toISOString()) {
    if (value === undefined) {
        replaceNormalizedJourneyState(database, { journeys: [], planningSessions: [] });
        replaceNormalizedCoreState(database, undefined, timestamp);
        return;
    }
    const state = assertOrcodeCoreState(value);
    replaceNormalizedJourneyState(database, { journeys: [], planningSessions: [] });
    replaceNormalizedCoreState(database, { ...state, journeys: [], planningSessions: [] }, timestamp);
    database.prepare('DELETE FROM orcode_storage WHERE key = ?').run(CORE_STATE_KEY);
    replaceNormalizedJourneyState(database, state);
}

function replaceNormalizedCoreStateV5(database, value, timestamp = new Date().toISOString()) {
    if (value === undefined) {
        database.prepare('DELETE FROM orcode_journey_step_progress').run();
        replaceNormalizedCoreStateV4(database, undefined, timestamp);
        return;
    }
    const state = assertOrcodeCoreState(value);
    replaceNormalizedCoreStateV4(database, { ...state, journeyProgress: [] }, timestamp);
    const insertProgress = database.prepare(`
        INSERT INTO orcode_journey_step_progress
            (journey_id, step_id, status, started_at, updated_at, completed_at)
        VALUES (?, ?, ?, ?, ?, ?)
    `);
    state.journeyProgress.forEach(progress => insertProgress.run(
        progress.journeyId, progress.stepId, progress.status,
        progress.startedAt, progress.updatedAt, progress.completedAt ?? null
    ));
}

function readNormalizedCoreStateV6(database) {
    const base = readNormalizedCoreStateV5(database);
    const journeyRevisions = database.prepare(`
        SELECT journey_id, revision, saved_at, snapshot_json
        FROM orcode_journey_revision_history ORDER BY journey_id, revision
    `).all().map(row => ({
        journeyId: row.journey_id,
        revision: row.revision,
        savedAt: row.saved_at,
        snapshot: JSON.parse(row.snapshot_json)
    }));
    return assertOrcodeCoreState({ ...base, journeyRevisions });
}

function replaceNormalizedCoreStateV6(database, value, timestamp = new Date().toISOString()) {
    if (value === undefined) {
        database.prepare('DELETE FROM orcode_journey_revision_history').run();
        replaceNormalizedCoreStateV5(database, undefined, timestamp);
        return;
    }
    const state = assertOrcodeCoreState(value);
    const existing = database.prepare(`
        SELECT journey_id, revision, saved_at, snapshot_json
        FROM orcode_journey_revision_history
    `).all();
    const revisionKey = (journeyId, revision) => JSON.stringify([journeyId, revision]);
    const comparableSnapshot = value => JSON.stringify(value, (_key, child) => {
        if (!child || typeof child !== 'object' || Array.isArray(child)) return child;
        return Object.fromEntries(Object.entries(child).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0));
    });
    const incoming = new Map(state.journeyRevisions.map(record => [
        revisionKey(record.journeyId, record.revision),
        record
    ]));
    const existingKeys = new Set();
    for (const row of existing) {
        const key = revisionKey(row.journey_id, row.revision);
        const record = incoming.get(key);
        if (!record || record.savedAt !== row.saved_at
            || comparableSnapshot(record.snapshot) !== comparableSnapshot(JSON.parse(row.snapshot_json))) {
            throw new Error('Journey revision history is immutable and cannot be removed or changed.');
        }
        existingKeys.add(key);
    }
    replaceNormalizedCoreStateV5(database, { ...state, journeyRevisions: [] }, timestamp);
    const insert = database.prepare(`
        INSERT INTO orcode_journey_revision_history (journey_id, revision, saved_at, snapshot_json)
        VALUES (?, ?, ?, ?)
    `);
    for (const record of state.journeyRevisions) {
        if (!existingKeys.has(revisionKey(record.journeyId, record.revision))) {
            insert.run(record.journeyId, record.revision, record.savedAt, JSON.stringify(record.snapshot));
        }
    }
}

function readNormalizedCoreStateV7(database) {
    const base = readNormalizedCoreStateV6(database);
    const journeyProgress = database.prepare(`
        SELECT journey_id, step_id, status, started_at, paused_at, updated_at, completed_at
        FROM orcode_journey_step_progress ORDER BY journey_id, step_id
    `).all().map(row => ({
        journeyId: row.journey_id,
        stepId: row.step_id,
        status: row.status,
        startedAt: row.started_at,
        ...(row.paused_at === null ? {} : { pausedAt: row.paused_at }),
        updatedAt: row.updated_at,
        ...(row.completed_at === null ? {} : { completedAt: row.completed_at })
    }));
    return assertOrcodeCoreState({ ...base, journeyProgress });
}

function replaceNormalizedCoreStateV7(database, value, timestamp = new Date().toISOString()) {
    if (value === undefined) {
        replaceNormalizedCoreStateV6(database, undefined, timestamp);
        return;
    }
    const state = assertOrcodeCoreState(value);
    replaceNormalizedCoreStateV6(database, { ...state, journeyProgress: [] }, timestamp);
    const insertProgress = database.prepare(`
        INSERT INTO orcode_journey_step_progress
            (journey_id, step_id, status, started_at, paused_at, updated_at, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    state.journeyProgress.forEach(progress => insertProgress.run(
        progress.journeyId, progress.stepId, progress.status,
        progress.startedAt, progress.pausedAt ?? null, progress.updatedAt, progress.completedAt ?? null
    ));
}

function readNormalizedCoreStateV8(database) {
    return readNormalizedCoreStateV7(database);
}

function replaceNormalizedCoreStateV8(database, value, timestamp = new Date().toISOString()) {
    if (value === undefined) {
        database.prepare('DELETE FROM orcode_source_passages').run();
        replaceNormalizedCoreStateV7(database, undefined, timestamp);
        return;
    }
    replaceNormalizedCoreStateV7(database, value, timestamp);
}

function readNormalizedCoreStateV10(database) {
    const base = readNormalizedCoreStateV8(database);
    const completedAt = new Map(database.prepare('SELECT journey_id, completed_at FROM orcode_journey_completion').all()
        .map(row => [row.journey_id, row.completed_at]));
    return assertOrcodeCoreState({
        ...base,
        journeys: base.journeys.map(journey => journey.status === 'active' && completedAt.has(journey.id)
            ? { ...journey, status: 'completed', completedAt: completedAt.get(journey.id) }
            : journey)
    });
}

function replaceNormalizedCoreStateV10(database, value, timestamp = new Date().toISOString()) {
    if (value === undefined) {
        replaceNormalizedCoreStateV8(database, undefined, timestamp);
        return;
    }
    const state = assertOrcodeCoreState(value);
    const previousCompletions = new Map(database.prepare('SELECT journey_id, completed_at FROM orcode_journey_completion').all()
        .map(row => [row.journey_id, row.completed_at]));
    const completionRecords = [];
    const journeys = state.journeys.map(journey => {
        if (journey.status === 'completed') {
            completionRecords.push({ journeyId: journey.id, completedAt: journey.completedAt });
            return { ...journey, status: 'active', completedAt: undefined };
        }
        if (journey.status === 'archived' && previousCompletions.has(journey.id)) {
            completionRecords.push({ journeyId: journey.id, completedAt: previousCompletions.get(journey.id) });
        }
        return journey;
    });
    replaceNormalizedCoreStateV8(database, { ...state, journeys }, timestamp);
    const insert = database.prepare('INSERT INTO orcode_journey_completion (journey_id, completed_at) VALUES (?, ?)');
    for (const record of completionRecords) insert.run(record.journeyId, record.completedAt);
}

function searchKnowledge(database, query, limit) {
    const terms = [...new Set(tokenizeKnowledgeText(query))];
    if (!terms.length) return [];
    const matchQuery = terms.map(term => `"${term.replaceAll('"', '""')}"`).join(' OR ');
    const matchedExpression = terms.map(() => 'CASE WHEN instr(lower(p.text), lower(?)) > 0 THEN 1 ELSE 0 END').join(' + ');
    const minimumMatches = Math.ceil(terms.length * 0.2);
    const rows = database.prepare(`
        SELECT p.source_id, p.source_version, p.locator, p.text, p.position,
               s.kind, s.title, s.uri, s.imported_at, s.content_hash,
               (${matchedExpression}) AS matched_terms, bm25(orcode_source_passages_fts) AS rank
        FROM orcode_source_passages_fts AS f
        JOIN orcode_source_passages AS p ON p.rowid = f.rowid
        JOIN orcode_sources AS s ON s.id = p.source_id AND s.version = p.source_version
        WHERE orcode_source_passages_fts MATCH ? AND (${matchedExpression}) >= ?
        ORDER BY matched_terms DESC, rank ASC, p.source_id, p.source_version, p.position
        LIMIT ?
    `).all(...terms, matchQuery, ...terms, minimumMatches, limit);
    return rows.map(row => ({
        source: {
            id: row.source_id,
            kind: row.kind,
            title: row.title,
            uri: row.uri,
            version: row.source_version,
            importedAt: row.imported_at,
            ...(row.content_hash === null ? {} : { contentHash: row.content_hash })
        },
        citation: {
            sourceId: row.source_id,
            sourceVersion: row.source_version,
            locator: row.locator,
            excerpt: row.text.slice(0, 600)
        },
        text: row.text,
        score: row.matched_terms / terms.length
    }));
}

function indexSourcePassages(database, source, passages) {
    if (!source || source.kind !== 'user-file' || typeof source.id !== 'string' || typeof source.version !== 'string'
        || !Array.isArray(passages) || !passages.length) throw new Error('The local source index request is invalid.');
    const sourceRow = database.prepare(`
        SELECT id, version, kind, title, uri, content_hash
        FROM orcode_sources WHERE id = ? AND version = ?
    `).get(source.id, source.version);
    if (!sourceRow) throw new Error('Save the source metadata before indexing its passages.');
    if (sourceRow.kind !== source.kind || sourceRow.title !== source.title || sourceRow.uri !== source.uri
        || sourceRow.content_hash !== (source.contentHash ?? null)) {
        throw new Error('The indexed passages do not match the saved source version.');
    }
    const positions = new Set();
    const locators = new Set();
    for (const passage of passages) {
        if (!passage || passage.sourceId !== source.id || passage.sourceVersion !== source.version
            || typeof passage.locator !== 'string' || !passage.locator || typeof passage.text !== 'string'
            || !passage.text.trim() || passage.text.length > 2400 || !Number.isInteger(passage.position) || passage.position < 0
            || positions.has(passage.position) || locators.has(passage.locator)) {
            throw new Error('The local source passage batch is invalid.');
        }
        positions.add(passage.position);
        locators.add(passage.locator);
    }
    const existingRows = database.prepare(`
        SELECT source_id, source_version, locator, text, position
        FROM orcode_source_passages WHERE source_id = ? AND source_version = ? ORDER BY position
    `).all(source.id, source.version);
    const requested = new Map(passages.map(passage => [passage.locator, passage]));
    for (const existing of existingRows) {
        const replacement = requested.get(existing.locator);
        if (!replacement || replacement.text !== existing.text || replacement.position !== existing.position) {
            throw new Error('Imported source passages are append-only and cannot be removed or changed.');
        }
    }
    const insert = database.prepare(`
        INSERT INTO orcode_source_passages (source_id, source_version, locator, text, position)
        VALUES (?, ?, ?, ?, ?)
    `);
    for (const passage of passages) {
        if (!existingRows.some(existing => existing.locator === passage.locator)) {
            insert.run(passage.sourceId, passage.sourceVersion, passage.locator, passage.text, passage.position);
        }
    }
}

async function createVerifiedSqliteSnapshot(database, destinationPath) {
    if (await fileExists(destinationPath)) throw new Error('A file already exists at the selected backup path.');
    await fs.mkdir(path.dirname(destinationPath), { recursive: true });
    // Keep SQLite's temporary backup path short on Windows. The chosen backup
    // directory may be nested enough that placing the scratch file beside it
    // exceeds SQLite/Windows path limits before the verified copy is created.
    const temporaryPath = path.join(os.tmpdir(), `.orcode-backup-${process.pid}-${crypto.randomUUID()}.tmp`);
    let createdDestination = false;
    try {
        await database.backup(temporaryPath);
        let snapshotDatabase;
        try {
            snapshotDatabase = new Database(temporaryPath, { timeout: 5000 });
            const journalMode = snapshotDatabase.pragma('journal_mode = DELETE', { simple: true });
            if (String(journalMode).toLowerCase() !== 'delete') {
                throw new Error('The local SQLite snapshot could not be made portable.');
            }
            if (snapshotDatabase.pragma('integrity_check', { simple: true }) !== 'ok') {
                throw new Error('The local SQLite snapshot failed its integrity check.');
            }
        } finally {
            if (snapshotDatabase?.open) snapshotDatabase.close();
        }
        await fs.rm(`${temporaryPath}-wal`, { force: true });
        await fs.rm(`${temporaryPath}-shm`, { force: true });
        await verifyDeviceDatabase(temporaryPath);
        await syncFile(temporaryPath);
        await fs.copyFile(temporaryPath, destinationPath, fsConstants.COPYFILE_EXCL);
        createdDestination = true;
        await syncFile(destinationPath);
        const metadata = await verifyDeviceDatabase(destinationPath);
        return {
            path: destinationPath,
            sizeBytes: metadata.sizeBytes,
            schemaVersion: metadata.schemaVersion,
            sha256: await hashFile(destinationPath)
        };
    } catch (error) {
        if (createdDestination) await fs.rm(destinationPath, { force: true }).catch(() => undefined);
        throw error;
    } finally {
        await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
    }
}

async function verifyDeviceDatabase(databasePath) {
    const resolvedPath = await fs.realpath(databasePath);
    const stat = await fs.stat(resolvedPath);
    if (!stat.isFile() || stat.size < 512) throw new Error('This file is not a valid ORCODE backup.');
    let candidate;
    try {
        candidate = new Database(resolvedPath, { readonly: true, fileMustExist: true, timeout: 5000 });
        const integrity = candidate.pragma('integrity_check', { simple: true });
        if (integrity !== 'ok') throw new Error('The backup failed SQLite integrity verification.');
        const migrations = candidate.prepare('SELECT version FROM orcode_migrations ORDER BY version').all().map(row => row.version);
        if (!migrations.includes(1) || !migrations.includes(2) || migrations.some(version => version > CURRENT_SCHEMA_VERSION)) {
            throw new Error('This backup was created with an unsupported ORCODE database version.');
        }
        const rows = candidate.prepare('SELECT key, value_json FROM orcode_storage').all();
        for (const row of rows) {
            if (!isSafeDeviceDataKey(row.key)) {
                throw new Error('The backup contains an invalid ORCODE data key.');
            }
            try { JSON.parse(row.value_json); }
            catch { throw new Error(`The backup contains invalid saved data for "${row.key}".`); }
        }
        const schemaVersion = Math.max(...migrations);
        if (schemaVersion >= 3) {
            const tables = new Set(candidate.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(row => row.name));
            for (const table of ['orcode_sources', 'orcode_conversations', 'orcode_messages', 'orcode_message_citations']) {
                if (!tables.has(table)) throw new Error('The backup is missing a normalized ORCODE data table.');
            }
            readNormalizedCoreStateV3(candidate);
            if (schemaVersion >= 4) {
                for (const table of [
                    'orcode_planning_sessions', 'orcode_planning_questions', 'orcode_planning_assumptions',
                    'orcode_journeys', 'orcode_journey_outcomes', 'orcode_journey_steps',
                    'orcode_journey_prerequisites', 'orcode_journey_mastery_criteria',
                    'orcode_journey_step_citations', 'orcode_journey_activities',
                    'orcode_journey_activity_criteria', 'orcode_journey_edges'
                ]) {
                    if (!tables.has(table)) throw new Error('The backup is missing a normalized Journey data table.');
                }
                readNormalizedCoreStateV4(candidate);
                if (schemaVersion >= 5) {
                    if (!tables.has('orcode_journey_step_progress')) {
                        throw new Error('The backup is missing the normalized Journey progress table.');
                    }
                    readNormalizedCoreStateV5(candidate);
                    if (schemaVersion >= 6) {
                        if (!tables.has('orcode_journey_revision_history')) {
                            throw new Error('The backup is missing the append-only Journey revision history table.');
                        }
                        readNormalizedCoreStateV6(candidate);
                        if (schemaVersion >= 7) {
                            const progressColumns = new Set(candidate.prepare('PRAGMA table_info(orcode_journey_step_progress)').all().map(column => column.name));
                            if (!progressColumns.has('paused_at')) {
                                throw new Error('The backup is missing the Journey stage pause state column.');
                            }
                            readNormalizedCoreStateV7(candidate);
                            if (schemaVersion >= 8) {
                                if (!tables.has('orcode_source_passages')) {
                                    throw new Error('The backup is missing the device-local source passages table.');
                                }
                                readNormalizedCoreStateV8(candidate);
                            }
                            if (schemaVersion >= 9 && !tables.has('orcode_source_passages_fts')) {
                                throw new Error('The backup is missing the local source search index.');
                            }
                            if (schemaVersion >= 10) {
                                if (!tables.has('orcode_journey_completion')) {
                                    throw new Error('The backup is missing Journey completion records.');
                                }
                                readNormalizedCoreStateV10(candidate);
                            }
                        }
                    }
                }
            }
        }
        if (schemaVersion >= 11) {
            const activityColumns = new Set(candidate.prepare('PRAGMA table_info(orcode_journey_activities)').all()
                .map(column => column.name));
            if (!activityColumns.has('code_exercise_json')) {
                throw new Error('The backup is missing the versioned Journey mini-exercise column.');
            }
            readNormalizedCoreStateV10(candidate);
        }
        return { sizeBytes: stat.size, schemaVersion, path: resolvedPath };
    } catch (error) {
        if (error instanceof Error && /ORCODE|backup|SQLite|saved data/.test(error.message)) throw error;
        throw new Error('The selected file could not be opened as an ORCODE backup.', {
            cause: new Error(`${error.message} (${resolvedPath})`, { cause: error })
        });
    } finally {
        candidate?.close();
    }
}

async function uniqueBackupPath(directory, label) {
    await fs.mkdir(directory, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const suffix = attempt ? `-${attempt}` : '';
        const candidate = path.join(directory, `orcode-${label}-${stamp}${suffix}.orcode-backup`);
        if (!(await fileExists(candidate))) return candidate;
    }
    throw new Error('ORCODE could not create a unique backup file name.');
}

async function fileExists(filePath) {
    try {
        await fs.access(filePath);
        return true;
    } catch (error) {
        if (error && error.code === 'ENOENT') return false;
        throw error;
    }
}

async function createVerifiedBackup(sourcePath, backupDirectory, timestamp) {
    if (!(await fileExists(sourcePath))) return undefined;
    await fs.mkdir(backupDirectory, { recursive: true });
    const stamp = timestamp.toISOString().replace(/[:.]/g, '-');
    let backupPath;
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const suffix = attempt ? `-${attempt}` : '';
        backupPath = path.join(backupDirectory, `orcode-device-state.pre-sqlite-${stamp}${suffix}.json`);
        try {
            await fs.copyFile(sourcePath, backupPath, fsConstants.COPYFILE_EXCL);
            break;
        } catch (error) {
            if (!error || error.code !== 'EEXIST' || attempt === 99) throw error;
        }
    }

    const [source, backup] = await Promise.all([fs.readFile(sourcePath), fs.readFile(backupPath)]);
    if (!source.equals(backup)) throw new Error('The JSON migration backup could not be verified; the local store was not changed.');
    const handle = await fs.open(backupPath, 'r+');
    try {
        await handle.sync();
    } finally {
        await handle.close();
    }
    return backupPath;
}

function isMigrationApplied(database, version) {
    return Boolean(database.prepare('SELECT 1 AS applied FROM orcode_migrations WHERE version = ?').get(version));
}

function recordMigration(database, version, name, timestamp) {
    database.prepare('INSERT INTO orcode_migrations (version, name, applied_at) VALUES (?, ?, ?)')
        .run(version, name, timestamp.toISOString());
}

/** Opens the one local storage adapter and imports the previous JSON file without overwriting it. */
async function openDeviceStorage(options) {
    let database = new Database(options.databasePath, { timeout: 5000 });
    try {
        configureDatabase(database);
        database.exec('CREATE TABLE IF NOT EXISTS orcode_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)');

        if (!isMigrationApplied(database, 1)) {
            database.transaction(() => {
                database.exec(`
                    CREATE TABLE IF NOT EXISTS orcode_storage (
                        key TEXT PRIMARY KEY NOT NULL CHECK (length(key) BETWEEN 1 AND 128),
                        value_json TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    ) STRICT
                `);
                recordMigration(database, 1, 'device-local-key-value-storage', new Date());
            })();
        }

        if (!isMigrationApplied(database, 2)) {
            let legacyText;
            try {
                legacyText = await fs.readFile(options.legacyFilePath, 'utf8');
            } catch (error) {
                if (!error || error.code !== 'ENOENT') throw error;
            }
            const legacyData = resolveDeviceData(legacyText).data;
            if (legacyText !== undefined) {
                await createVerifiedBackup(options.legacyFilePath, options.backupsDirectory, new Date());
            }

            const insert = database.prepare('INSERT INTO orcode_storage (key, value_json, updated_at) VALUES (?, ?, ?)');
            const importedAt = new Date().toISOString();
            database.transaction(() => {
                for (const [key, value] of Object.entries(legacyData.entries)) {
                    if (!isSafeDeviceDataKey(key)) {
                        throw new Error('The saved JSON data has a key that cannot be migrated safely.');
                    }
                    const encoded = JSON.stringify(value);
                    if (encoded === undefined) throw new Error(`The saved JSON value for "${key}" cannot be migrated.`);
                    insert.run(key, encoded, importedAt);
                }
                recordMigration(database, 2, 'backup-first-json-device-data-import', new Date());
            })();
        }

        if (!isMigrationApplied(database, 3)) {
            const currentRow = database.prepare('SELECT value_json FROM orcode_storage WHERE key = ?').get(CORE_STATE_KEY);
            const legacyRow = database.prepare('SELECT value_json FROM orcode_storage WHERE key = ?').get(LEGACY_CORE_STATE_KEY);
            const storedCore = currentRow ? JSON.parse(currentRow.value_json)
                : legacyRow ? JSON.parse(legacyRow.value_json)
                    : undefined;
            const coreState = storedCore === undefined ? emptyOrcodeCoreState() : assertOrcodeCoreState(storedCore);

            if (storedCore !== undefined) {
                const snapshotPath = await uniqueBackupPath(options.backupsDirectory, 'pre-normalization');
                await createVerifiedSqliteSnapshot(database, snapshotPath);
            }

            const migrateCore = database.transaction(() => {
                database.exec(`
                    CREATE TABLE IF NOT EXISTS orcode_sources (
                        position INTEGER NOT NULL UNIQUE CHECK (position >= 0),
                        id TEXT NOT NULL,
                        version TEXT NOT NULL,
                        kind TEXT NOT NULL CHECK (kind IN ('verified', 'user-file', 'external')),
                        title TEXT NOT NULL,
                        uri TEXT NOT NULL,
                        imported_at TEXT NOT NULL,
                        content_hash TEXT,
                        PRIMARY KEY (id, version)
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_conversations (
                        position INTEGER NOT NULL UNIQUE CHECK (position >= 0),
                        id TEXT PRIMARY KEY NOT NULL,
                        title TEXT NOT NULL,
                        mode TEXT NOT NULL CHECK (mode IN ('chat', 'research', 'journey')),
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_messages (
                        conversation_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        id TEXT NOT NULL,
                        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
                        content TEXT NOT NULL,
                        created_at TEXT NOT NULL,
                        PRIMARY KEY (conversation_id, id),
                        UNIQUE (conversation_id, position),
                        FOREIGN KEY (conversation_id) REFERENCES orcode_conversations(id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_message_citations (
                        conversation_id TEXT NOT NULL,
                        message_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        source_id TEXT NOT NULL,
                        source_version TEXT NOT NULL,
                        locator TEXT NOT NULL,
                        excerpt TEXT,
                        PRIMARY KEY (conversation_id, message_id, position),
                        FOREIGN KEY (conversation_id, message_id)
                            REFERENCES orcode_messages(conversation_id, id) ON DELETE CASCADE,
                        FOREIGN KEY (source_id, source_version)
                            REFERENCES orcode_sources(id, version) ON DELETE RESTRICT
                    ) STRICT;
                    CREATE INDEX IF NOT EXISTS orcode_conversations_updated
                        ON orcode_conversations(updated_at DESC);
                    CREATE INDEX IF NOT EXISTS orcode_messages_conversation_order
                        ON orcode_messages(conversation_id, position);
                `);
                replaceNormalizedCoreState(database, coreState, new Date().toISOString());
                recordMigration(database, 3, 'normalized-conversations-sources-and-citations', new Date());
            });
            migrateCore();
        }

        if (!isMigrationApplied(database, 4)) {
            const coreState = readNormalizedCoreStateV3(database);
            if (coreState.journeys.length || coreState.planningSessions.length) {
                const snapshotPath = await uniqueBackupPath(options.backupsDirectory, 'prejourney');
                await createVerifiedSqliteSnapshot(database, snapshotPath);
            }

            const migrateJourneys = database.transaction(() => {
                database.exec(`
                    CREATE TABLE IF NOT EXISTS orcode_planning_sessions (
                        position INTEGER NOT NULL UNIQUE CHECK (position >= 0),
                        id TEXT PRIMARY KEY NOT NULL,
                        conversation_id TEXT NOT NULL,
                        status TEXT NOT NULL CHECK (status IN ('clarifying', 'ready', 'draft-ready', 'accepted', 'cancelled')),
                        topic TEXT NOT NULL,
                        desired_outcome TEXT NOT NULL,
                        prior_experience TEXT CHECK (prior_experience IS NULL OR prior_experience IN ('new', 'basic', 'intermediate', 'advanced')),
                        target_level TEXT CHECK (target_level IS NULL OR target_level IN ('orientation', 'practical', 'independent', 'deep-mastery')),
                        weekly_minutes INTEGER CHECK (weekly_minutes IS NULL OR weekly_minutes BETWEEN 1 AND 10080),
                        preferred_approach TEXT CHECK (preferred_approach IS NULL OR preferred_approach IN ('examples', 'projects', 'balanced', 'reading')),
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL,
                        FOREIGN KEY (conversation_id) REFERENCES orcode_conversations(id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_planning_questions (
                        session_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        id TEXT NOT NULL,
                        question TEXT NOT NULL,
                        purpose TEXT,
                        answer TEXT,
                        skipped INTEGER NOT NULL CHECK (skipped IN (0, 1)),
                        asked_at TEXT NOT NULL,
                        answered_at TEXT,
                        PRIMARY KEY (session_id, id),
                        UNIQUE (session_id, position),
                        FOREIGN KEY (session_id) REFERENCES orcode_planning_sessions(id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_planning_assumptions (
                        session_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        value TEXT NOT NULL,
                        PRIMARY KEY (session_id, position),
                        FOREIGN KEY (session_id) REFERENCES orcode_planning_sessions(id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_journeys (
                        position INTEGER NOT NULL UNIQUE CHECK (position >= 0),
                        id TEXT PRIMARY KEY NOT NULL,
                        title TEXT NOT NULL,
                        objective TEXT NOT NULL,
                        status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'archived')),
                        revision INTEGER NOT NULL CHECK (revision >= 1),
                        created_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL,
                        accepted_at TEXT,
                        source_conversation_id TEXT,
                        parent_journey_id TEXT,
                        planning_session_id TEXT UNIQUE,
                        target_mastery TEXT CHECK (target_mastery IS NULL OR target_mastery IN ('orientation', 'practical', 'independent', 'deep-mastery')),
                        estimated_hours REAL CHECK (estimated_hours IS NULL OR estimated_hours > 0),
                        has_outcomes INTEGER NOT NULL CHECK (has_outcomes IN (0, 1)),
                        FOREIGN KEY (source_conversation_id) REFERENCES orcode_conversations(id) ON DELETE CASCADE,
                        FOREIGN KEY (parent_journey_id) REFERENCES orcode_journeys(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
                        FOREIGN KEY (planning_session_id) REFERENCES orcode_planning_sessions(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_journey_outcomes (
                        journey_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        value TEXT NOT NULL,
                        PRIMARY KEY (journey_id, position),
                        FOREIGN KEY (journey_id) REFERENCES orcode_journeys(id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_journey_steps (
                        journey_id TEXT NOT NULL,
                        id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        title TEXT NOT NULL,
                        objective TEXT NOT NULL,
                        kind TEXT NOT NULL CHECK (kind IN ('concept', 'practice', 'project', 'reflection')),
                        explanation TEXT,
                        estimated_minutes INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes BETWEEN 1 AND 10080),
                        has_prerequisites INTEGER NOT NULL CHECK (has_prerequisites IN (0, 1)),
                        has_mastery_criteria INTEGER NOT NULL CHECK (has_mastery_criteria IN (0, 1)),
                        has_activities INTEGER NOT NULL CHECK (has_activities IN (0, 1)),
                        PRIMARY KEY (journey_id, id),
                        UNIQUE (journey_id, position),
                        FOREIGN KEY (journey_id) REFERENCES orcode_journeys(id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_journey_prerequisites (
                        journey_id TEXT NOT NULL,
                        step_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        value TEXT NOT NULL,
                        PRIMARY KEY (journey_id, step_id, position),
                        FOREIGN KEY (journey_id, step_id) REFERENCES orcode_journey_steps(journey_id, id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_journey_mastery_criteria (
                        journey_id TEXT NOT NULL,
                        step_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        value TEXT NOT NULL,
                        PRIMARY KEY (journey_id, step_id, position),
                        FOREIGN KEY (journey_id, step_id) REFERENCES orcode_journey_steps(journey_id, id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_journey_step_citations (
                        journey_id TEXT NOT NULL,
                        step_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        source_id TEXT NOT NULL,
                        source_version TEXT NOT NULL,
                        locator TEXT NOT NULL,
                        excerpt TEXT,
                        PRIMARY KEY (journey_id, step_id, position),
                        FOREIGN KEY (journey_id, step_id) REFERENCES orcode_journey_steps(journey_id, id) ON DELETE CASCADE,
                        FOREIGN KEY (source_id, source_version) REFERENCES orcode_sources(id, version) ON DELETE RESTRICT
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_journey_activities (
                        journey_id TEXT NOT NULL,
                        step_id TEXT NOT NULL,
                        id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        kind TEXT NOT NULL CHECK (kind IN ('lesson', 'guided-practice', 'code-challenge', 'project', 'reflection', 'checkpoint')),
                        title TEXT NOT NULL,
                        instructions TEXT NOT NULL,
                        estimated_minutes INTEGER NOT NULL CHECK (estimated_minutes BETWEEN 1 AND 10080),
                        PRIMARY KEY (journey_id, step_id, id),
                        UNIQUE (journey_id, step_id, position),
                        FOREIGN KEY (journey_id, step_id) REFERENCES orcode_journey_steps(journey_id, id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_journey_activity_criteria (
                        journey_id TEXT NOT NULL,
                        step_id TEXT NOT NULL,
                        activity_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        value TEXT NOT NULL,
                        PRIMARY KEY (journey_id, step_id, activity_id, position),
                        FOREIGN KEY (journey_id, step_id, activity_id)
                            REFERENCES orcode_journey_activities(journey_id, step_id, id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE TABLE IF NOT EXISTS orcode_journey_edges (
                        journey_id TEXT NOT NULL,
                        position INTEGER NOT NULL CHECK (position >= 0),
                        from_step_id TEXT NOT NULL,
                        to_step_id TEXT NOT NULL,
                        label TEXT,
                        PRIMARY KEY (journey_id, position),
                        FOREIGN KEY (journey_id, from_step_id) REFERENCES orcode_journey_steps(journey_id, id) ON DELETE CASCADE,
                        FOREIGN KEY (journey_id, to_step_id) REFERENCES orcode_journey_steps(journey_id, id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE INDEX IF NOT EXISTS orcode_planning_sessions_conversation
                        ON orcode_planning_sessions(conversation_id, position);
                    CREATE INDEX IF NOT EXISTS orcode_journeys_updated
                        ON orcode_journeys(updated_at DESC);
                `);
                replaceNormalizedJourneyState(database, coreState);
                database.prepare('DELETE FROM orcode_storage WHERE key IN (?, ?)').run(CORE_STATE_KEY, LEGACY_CORE_STATE_KEY);
                recordMigration(database, 4, 'normalized-learning-journeys-and-planning-sessions', new Date());
            });
            migrateJourneys();
        }

        if (!isMigrationApplied(database, 5)) {
            const migrateJourneyProgress = database.transaction(() => {
                database.exec(`
                    CREATE TABLE IF NOT EXISTS orcode_journey_step_progress (
                        journey_id TEXT NOT NULL,
                        step_id TEXT NOT NULL,
                        status TEXT NOT NULL CHECK (status IN ('in-progress', 'completed')),
                        started_at TEXT NOT NULL,
                        updated_at TEXT NOT NULL,
                        completed_at TEXT,
                        CHECK ((status = 'in-progress' AND completed_at IS NULL)
                            OR (status = 'completed' AND completed_at IS NOT NULL)),
                        PRIMARY KEY (journey_id, step_id),
                        FOREIGN KEY (journey_id, step_id)
                            REFERENCES orcode_journey_steps(journey_id, id) ON DELETE CASCADE
                    ) STRICT;
                    CREATE INDEX IF NOT EXISTS orcode_journey_progress_status
                        ON orcode_journey_step_progress(journey_id, status, updated_at DESC);
                `);
                recordMigration(database, 5, 'persisted-learning-journey-stage-progress', new Date());
            });
            migrateJourneyProgress();
        }

        if (!isMigrationApplied(database, 6)) {
            const migrateJourneyRevisionHistory = database.transaction(() => {
                database.exec(`
                    CREATE TABLE IF NOT EXISTS orcode_journey_revision_history (
                        journey_id TEXT NOT NULL,
                        revision INTEGER NOT NULL CHECK (revision >= 1),
                        saved_at TEXT NOT NULL,
                        snapshot_json TEXT NOT NULL CHECK (json_valid(snapshot_json)),
                        PRIMARY KEY (journey_id, revision)
                    ) STRICT;
                    CREATE INDEX IF NOT EXISTS orcode_journey_revision_saved
                        ON orcode_journey_revision_history(journey_id, saved_at DESC);
                `);
                recordMigration(database, 6, 'append-only-learning-journey-revision-history', new Date());
            });
            migrateJourneyRevisionHistory();
        }

        if (!isMigrationApplied(database, 7)) {
            const migrateJourneyPauseState = database.transaction(() => {
                database.exec('ALTER TABLE orcode_journey_step_progress ADD COLUMN paused_at TEXT');
                recordMigration(database, 7, 'persisted-journey-stage-pause-state', new Date());
            });
            migrateJourneyPauseState();
        }

        if (!isMigrationApplied(database, 8)) {
            const migrateSourcePassages = database.transaction(() => {
                database.exec(`
                    CREATE TABLE IF NOT EXISTS orcode_source_passages (
                        source_id TEXT NOT NULL,
                        source_version TEXT NOT NULL,
                        locator TEXT NOT NULL,
                        text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 2400),
                        position INTEGER NOT NULL CHECK (position >= 0),
                        PRIMARY KEY (source_id, source_version, locator),
                        UNIQUE (source_id, source_version, position)
                    ) STRICT;
                    CREATE INDEX IF NOT EXISTS orcode_source_passage_version
                        ON orcode_source_passages(source_id, source_version, position);
                `);
                recordMigration(database, 8, 'device-local-versioned-source-passages', new Date());
            });
            migrateSourcePassages();
        }

        if (!isMigrationApplied(database, 9)) {
            const migrateSourcePassageSearch = database.transaction(() => {
                database.exec(`
                    CREATE VIRTUAL TABLE IF NOT EXISTS orcode_source_passages_fts
                        USING fts5(text, content='orcode_source_passages', content_rowid='rowid', tokenize='unicode61');
                    CREATE TRIGGER IF NOT EXISTS orcode_source_passages_fts_insert
                    AFTER INSERT ON orcode_source_passages BEGIN
                        INSERT INTO orcode_source_passages_fts(rowid, text) VALUES (new.rowid, new.text);
                    END;
                    CREATE TRIGGER IF NOT EXISTS orcode_source_passages_fts_delete
                    AFTER DELETE ON orcode_source_passages BEGIN
                        INSERT INTO orcode_source_passages_fts(orcode_source_passages_fts, rowid, text)
                        VALUES ('delete', old.rowid, old.text);
                    END;
                    INSERT INTO orcode_source_passages_fts(orcode_source_passages_fts) VALUES ('rebuild');
                `);
                recordMigration(database, 9, 'device-local-full-text-source-search', new Date());
            });
            migrateSourcePassageSearch();
        }

        if (!isMigrationApplied(database, 10)) {
            const migrateJourneyCompletion = database.transaction(() => {
                database.exec(`
                    CREATE TABLE IF NOT EXISTS orcode_journey_completion (
                        journey_id TEXT PRIMARY KEY NOT NULL,
                        completed_at TEXT NOT NULL,
                        FOREIGN KEY (journey_id) REFERENCES orcode_journeys(id) ON DELETE CASCADE
                    ) STRICT;
                `);
                recordMigration(database, 10, 'persisted-learning-journey-completion', new Date());
            });
            migrateJourneyCompletion();
        }

        if (!isMigrationApplied(database, 11)) {
            const hasJourneys = database.prepare('SELECT 1 AS present FROM orcode_journeys LIMIT 1').get();
            if (hasJourneys) {
                const snapshotPath = await uniqueBackupPath(options.backupsDirectory, 'pre-mini-code');
                await createVerifiedSqliteSnapshot(database, snapshotPath);
            }
            const migrateJourneyMiniCodeExercises = database.transaction(() => {
                database.exec(`
                    ALTER TABLE orcode_journey_activities
                    ADD COLUMN code_exercise_json TEXT CHECK (
                        code_exercise_json IS NULL OR (
                            json_valid(code_exercise_json) AND json_type(code_exercise_json) = 'object'
                        )
                    )
                `);
                recordMigration(database, 11, 'versioned-journey-mini-code-exercises', new Date());
            });
            migrateJourneyMiniCodeExercises();
        }

        const integrity = database.pragma('integrity_check', { simple: true });
        if (integrity !== 'ok') throw new Error(`The local SQLite database did not pass its integrity check: ${integrity}`);

        async function inspectBackup(sourcePath) {
            if (typeof sourcePath !== 'string' || !path.isAbsolute(sourcePath)
                || path.extname(sourcePath).toLowerCase() !== '.orcode-backup') {
                throw new Error('Select an ORCODE backup file.');
            }
            const resolvedSource = await fs.realpath(sourcePath);
            const resolvedDatabase = await fs.realpath(options.databasePath);
            if (resolvedSource.toLowerCase() === resolvedDatabase.toLowerCase()) {
                throw new Error('The active database cannot be restored as a backup.');
            }
            const metadata = await verifyDeviceDatabase(resolvedSource);
            return {
                path: resolvedSource,
                sizeBytes: metadata.sizeBytes,
                schemaVersion: metadata.schemaVersion,
                sha256: await hashFile(resolvedSource)
            };
        }

        async function backupTo(destinationPath) {
            if (typeof destinationPath !== 'string' || !path.isAbsolute(destinationPath)
                || path.extname(destinationPath).toLowerCase() !== '.orcode-backup') {
                throw new Error('Choose an absolute file path ending in .orcode-backup.');
            }
            const resolvedDestination = path.resolve(destinationPath);
            if (resolvedDestination.toLowerCase() === path.resolve(options.databasePath).toLowerCase()) {
                throw new Error('The active ORCODE database cannot be used as its own backup.');
            }
            if (await fileExists(resolvedDestination)) throw new Error('A file already exists at the selected backup path. Choose a new name.');
            await fs.access(path.dirname(resolvedDestination));
            return {
                ...await createVerifiedSqliteSnapshot(database, resolvedDestination),
                createdAt: new Date().toISOString()
            };
        }

        async function restoreFrom(sourcePath) {
            const source = await inspectBackup(sourcePath);
            const resolvedSource = source.path;
            const resolvedDatabase = path.resolve(options.databasePath);
            const sourceMetadata = { sizeBytes: source.sizeBytes };
            const sourceHash = source.sha256;
            const safetyBackupPath = await uniqueBackupPath(options.backupsDirectory, 'pre-restore');
            const safetyBackup = await backupTo(safetyBackupPath);
            const stagingPath = `${resolvedDatabase}.${process.pid}.${crypto.randomUUID()}.restore-tmp`;
            try {
                await fs.copyFile(resolvedSource, stagingPath, fsConstants.COPYFILE_EXCL);
                await syncFile(stagingPath);
                const stagedMetadata = await verifyDeviceDatabase(stagingPath);
                if (await hashFile(stagingPath) !== sourceHash || stagedMetadata.sizeBytes !== sourceMetadata.sizeBytes) {
                    throw new Error('The selected backup changed while it was being prepared. Current data was not replaced.');
                }

                database.pragma('wal_checkpoint(TRUNCATE)');
                database.close();
                await fs.rm(`${resolvedDatabase}-wal`, { force: true });
                await fs.rm(`${resolvedDatabase}-shm`, { force: true });
                await fs.rename(stagingPath, resolvedDatabase);

                database = new Database(resolvedDatabase, { timeout: 5000 });
                configureDatabase(database);
                const restoredIntegrity = database.pragma('integrity_check', { simple: true });
                if (restoredIntegrity !== 'ok') throw new Error('The restored database failed its final integrity check.');
                const restoredMetadata = await verifyDeviceDatabase(resolvedDatabase);
                return {
                    path: resolvedSource,
                    safetyBackupPath: safetyBackup.path,
                    sizeBytes: restoredMetadata.sizeBytes,
                    schemaVersion: restoredMetadata.schemaVersion,
                    sha256: sourceHash,
                    restoredAt: new Date().toISOString(),
                    requiresReload: true
                };
            } catch (error) {
                if (database?.open) database.close();
                try {
                    database = new Database(resolvedDatabase, { timeout: 5000 });
                    configureDatabase(database);
                    if (database.pragma('integrity_check', { simple: true }) !== 'ok') throw new Error('The previous local database failed its integrity check.');
                } catch {
                    if (database?.open) database.close();
                    const recoveryPath = `${resolvedDatabase}.${process.pid}.${crypto.randomUUID()}.recovery-tmp`;
                    await fs.copyFile(safetyBackup.path, recoveryPath, fsConstants.COPYFILE_EXCL);
                    await syncFile(recoveryPath);
                    await verifyDeviceDatabase(recoveryPath);
                    await fs.rename(recoveryPath, resolvedDatabase);
                    database = new Database(resolvedDatabase, { timeout: 5000 });
                    configureDatabase(database);
                    if (database.pragma('integrity_check', { simple: true }) !== 'ok') {
                        throw new Error('ORCODE recovered the pre-restore backup but could not verify the database. Keep the safety backup and restart ORCODE.');
                    }
                }
                throw error;
            } finally {
                await fs.rm(stagingPath, { force: true }).catch(() => undefined);
            }
        }

        return {
            get(key, defaultValue) {
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 10)) return readNormalizedCoreStateV10(database);
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 8)) return readNormalizedCoreStateV8(database);
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 7)) return readNormalizedCoreStateV7(database);
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 6)) return readNormalizedCoreStateV6(database);
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 5)) return readNormalizedCoreStateV5(database);
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 4)) return readNormalizedCoreStateV4(database);
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 3)) return readNormalizedCoreStateV3(database);
                const row = database.prepare('SELECT value_json FROM orcode_storage WHERE key = ?').get(key);
                return row ? JSON.parse(row.value_json) : defaultValue;
            },
            set(key, value) {
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 10)) {
                    database.transaction(() => replaceNormalizedCoreStateV10(database, value))();
                    return;
                }
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 8)) {
                    database.transaction(() => replaceNormalizedCoreStateV8(database, value))();
                    return;
                }
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 7)) {
                    database.transaction(() => replaceNormalizedCoreStateV7(database, value))();
                    return;
                }
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 6)) {
                    database.transaction(() => replaceNormalizedCoreStateV6(database, value))();
                    return;
                }
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 5)) {
                    database.transaction(() => replaceNormalizedCoreStateV5(database, value))();
                    return;
                }
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 4)) {
                    database.transaction(() => replaceNormalizedCoreStateV4(database, value))();
                    return;
                }
                if (key === CORE_STATE_KEY && isMigrationApplied(database, 3)) {
                    database.transaction(() => replaceNormalizedCoreState(database, value))();
                    return;
                }
                if (value === undefined) {
                    database.prepare('DELETE FROM orcode_storage WHERE key = ?').run(key);
                    return;
                }
                const encoded = JSON.stringify(value);
                if (encoded === undefined) throw new Error('This ORCODE value cannot be stored as JSON.');
                database.prepare(`
                    INSERT INTO orcode_storage (key, value_json, updated_at) VALUES (?, ?, ?)
                    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
                `).run(key, encoded, new Date().toISOString());
            },
            indexSourcePassages(source, passages) {
                return database.transaction(() => indexSourcePassages(database, source, passages))();
            },
            searchKnowledge(query, limit = 6) {
                if (typeof query !== 'string' || !query.trim() || query.length > 2000
                    || !Number.isInteger(limit) || limit < 1 || limit > 10) {
                    throw new Error('The local knowledge search request is invalid.');
                }
                return searchKnowledge(database, query.trim(), limit);
            },
            backupTo,
            inspectBackup,
            restoreFrom,
            close() {
                if (!database.open) return;
                database.pragma('wal_checkpoint(TRUNCATE)');
                database.close();
            }
        };
    } catch (error) {
        if (database.open) database.close();
        throw error;
    }
}

module.exports = { openDeviceStorage };
