'use strict';

const assert = require('node:assert/strict');
const { OrcodeCoreRepository } = require('../lib/core/orcode-core');
const { OrcodeKernel } = require('../lib/core/orcode-kernel');
const { attachMemoryKnowledgeIndex } = require('./memory-knowledge-index.cjs');

function createHarness(modelReply) {
    const values = new Map();
    const modelRequests = [];
    let sequence = 0;
    let tick = 0;
    const storage = attachMemoryKnowledgeIndex({
        getData: async (key, fallback) => values.has(key) ? values.get(key) : fallback,
        setData: async (key, value) => { if (value === undefined) values.delete(key); else values.set(key, value); }
    });
    const repository = new OrcodeCoreRepository(
        storage,
        () => `test-${++sequence}`,
        () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)).toISOString()
    );
    const model = {
        listModels: async () => ['test-local-model'],
        complete: async (requestedModel, messages, options) => {
            modelRequests.push({ model: requestedModel, messages, options });
            return typeof modelReply === 'function' ? modelReply(messages) : modelReply;
        }
    };
    return { repository, kernel: new OrcodeKernel(repository, model), storage, modelRequests };
}

function journeyControl(action, overrides = {}) {
    const common = {
        orcodeControl: 'journey',
        topic: 'Tkinter',
        desiredOutcome: 'Build a small desktop app with Tkinter',
        summary: 'I will shape a practical path from interface basics to a complete app.',
        profile: { priorExperience: 'basic', targetLevel: 'independent', weeklyMinutes: 180, preferredApproach: 'projects' },
        assumptions: ['The learner can write basic Python.'],
        action
    };
    if (action === 'clarify') return JSON.stringify({
        ...common,
        question: { text: 'What kind of desktop app would you like to build?', purpose: 'This helps choose the capstone and widget practice.' },
        ...overrides
    });
    const stages = [
        ['Understand the window', 'Explain how the main window and event loop work.', 'Build a window with a title and dimensions.'],
        ['Design the interface', 'Arrange widgets and handle user input.', 'Create a form with labels, inputs, and a button.'],
        ['Complete the capstone', 'Connect the interface to useful behavior.', 'Build and explain a small working desktop tool.']
    ].map(([title, explanation, instructions], index) => ({
        title,
        objective: `Demonstrate stage ${index + 1} with working Python code.`,
        kind: index === 0 ? 'concept' : index === 2 ? 'project' : 'practice',
        explanation,
        prerequisites: index ? [`Complete stage ${index}.`] : [],
        masteryCriteria: [`Explain and demonstrate ${title.toLowerCase()}.`],
        estimatedMinutes: 90,
        activities: [{ kind: index === 2 ? 'project' : 'guided-practice', title: `${title} activity`, instructions, successCriteria: ['The code runs and the learner can explain the result.'], estimatedMinutes: 45, ...(index === 0 ? { codeExercise: { language: 'python', starterCode: 'print("Window ready")', expectedOutput: 'Window ready' } } : {}) }]
    }));
    return JSON.stringify({
        ...common,
        plan: {
            title: 'Master Tkinter by building a desktop app',
            objective: 'Build, explain, and extend a small Tkinter desktop application.',
            targetMastery: 'independent',
            estimatedHours: 12,
            outcomes: ['Build a small desktop app independently.', 'Explain its widgets, event flow, and layout.'],
            steps: stages,
            edges: [{ from: 1, to: 2 }, { from: 2, to: 3 }]
        },
        ...overrides
    });
}

function journeyControlWithStepCount(count) {
    const control = JSON.parse(journeyControl('draft'));
    const templates = control.plan.steps;
    control.plan.steps = Array.from({ length: count }, (_, index) => {
        const template = templates[index % templates.length];
        return {
            ...template,
            title: `Stage ${index + 1}: ${template.title}`,
            objective: `Show measurable progress in stage ${index + 1}.`,
            prerequisites: index ? [`Complete stage ${index}.`] : [],
            masteryCriteria: [`Demonstrate the key skill from stage ${index + 1}.`],
            activities: template.activities.map((activity, activityIndex) => ({
                ...activity,
                title: `Stage ${index + 1}, activity ${activityIndex + 1}`
            }))
        };
    });
    control.plan.edges = Array.from({ length: Math.max(0, count - 1) }, (_, index) => ({ from: index + 1, to: index + 2 }));
    return JSON.stringify(control);
}

async function run() {
    const valid = createHarness(JSON.stringify({
        title: 'Learn arrays',
        objective: 'Use arrays to solve small problems',
        steps: [
            { title: 'Understand arrays', objective: 'Explain indexed values', kind: 'concept' },
            { title: 'Practice indexing', objective: 'Read and update values', kind: 'practice' },
            { title: 'Build a list tool', objective: 'Create a small interactive program', kind: 'project' }
        ],
        edges: [
            { from: 1, to: 2, label: 'Practice the concept' },
            { from: 2, to: 3, label: 'Apply it' }
        ]
    }));
    const generated = await valid.kernel.createJourneyFromGoal({ title: 'Arrays', objective: 'Learn arrays and use them in a small program', model: 'test-local-model' });
    const planningConversation = await valid.repository.getConversation(generated.conversationId);
    assert.ok(planningConversation);
    assert.equal(planningConversation.mode, 'journey');
    assert.deepEqual(planningConversation.messages.map(message => message.role), ['user', 'assistant']);
    assert.equal(generated.journey.status, 'draft');
    assert.equal(generated.journey.sourceConversationId, generated.conversationId);
    assert.equal(generated.journey.steps.length, 3);
    assert.equal(generated.journey.edges.length, 2);

    const invalid = createHarness(JSON.stringify({
        title: 'Cyclic',
        objective: 'Must not be activated',
        steps: [
            { title: 'First', objective: 'First objective', kind: 'concept' },
            { title: 'Second', objective: 'Second objective', kind: 'practice' }
        ],
        edges: [{ from: 1, to: 2 }, { from: 2, to: 1 }]
    }));
    await assert.rejects(
        invalid.kernel.createJourneyFromGoal({ title: 'Cycle', objective: 'Create an invalid cycle', model: 'test-local-model' }),
        /cannot contain cycles/
    );
    const invalidConversation = (await invalid.repository.listConversations())[0];
    assert.deepEqual(invalidConversation.messages.map(message => message.role), ['user', 'assistant']);
    assert.equal((await invalid.repository.listJourneys()).length, 0);

    const unavailable = createHarness(() => { throw new Error('Local runtime unavailable'); });
    await assert.rejects(
        unavailable.kernel.createJourneyFromGoal({ title: 'Saved request', objective: 'Retain this request on failure', model: 'test-local-model' }),
        /Local runtime unavailable/
    );
    const failedGeneration = (await unavailable.repository.listConversations())[0];
    assert.equal(failedGeneration.messages.length, 1);
    assert.equal(failedGeneration.messages[0].role, 'user');

    const replies = ['A normal answer about Tkinter widgets.', journeyControl('clarify'), 'A widget is a visible control in the app window.', journeyControl('draft')];
    const adaptive = createHarness(() => replies.shift());
    const ordinary = await adaptive.repository.createConversation('chat');
    await adaptive.repository.appendMessage(ordinary.id, 'user', 'What is a Tkinter widget?');
    const ordinaryResult = await adaptive.kernel.completeConversationTurn(ordinary.id, 'test-local-model');
    assert.deepEqual(ordinaryResult, { kind: 'chat' });
    assert.equal((await adaptive.repository.getConversation(ordinary.id)).messages.at(-1).content, 'A normal answer about Tkinter widgets.');
    assert.equal((await adaptive.repository.getActiveJourneyPlanningSession(ordinary.id)), undefined);
    assert.equal(adaptive.modelRequests[0].options.maxOutputTokens, 2048);

    const typoJourney = createHarness(journeyControl('draft'));
    const typoJourneyChat = await typoJourney.repository.createConversation('chat');
    await typoJourney.repository.appendMessage(typoJourneyChat.id, 'user', 'عايز journy كاملة لتعلم JavaScript من الصفر.');
    const typoJourneyResult = await typoJourney.kernel.completeConversationTurn(typoJourneyChat.id, 'test-local-model');
    assert.equal(typoJourneyResult.kind, 'journey-draft');
    assert.equal(typoJourney.modelRequests[0].options.maxOutputTokens, 32768);
    assert.equal(typoJourney.modelRequests[0].options.purpose, 'journey');

    const comprehensiveJourney = createHarness(journeyControlWithStepCount(12));
    const comprehensiveChat = await comprehensiveJourney.repository.createConversation('chat');
    await comprehensiveJourney.repository.appendMessage(comprehensiveChat.id, 'user', 'Create a comprehensive mastery Journey for JavaScript.');
    const comprehensiveResult = await comprehensiveJourney.kernel.completeConversationTurn(comprehensiveChat.id, 'test-local-model');
    assert.equal(comprehensiveResult.kind, 'journey-draft');
    assert.equal((await comprehensiveJourney.repository.listJourneys())[0].steps.length, 12);

    let researchPrompt;
    const localGuideText = 'Tkinter grid places widgets in rows and columns.';
    const localGuideHash = require('node:crypto').createHash('sha256').update(localGuideText, 'utf8').digest('hex');
    const research = createHarness(messages => {
        researchPrompt = messages;
        return 'Tkinter uses grid to place widgets in rows and columns [S1].';
    });
    const localGuide = {
        id: 'local-tkinter', kind: 'user-file', title: 'Tkinter notes', uri: 'local://source/local-tkinter',
        version: 'sha256:' + localGuideHash, importedAt: '2026-01-01T00:00:00.000Z', contentHash: localGuideHash
    };
    await research.repository.importSourceDocument(localGuide, localGuideText);
    const researchChat = await research.repository.createConversation('research');
    await research.repository.appendMessage(researchChat.id, 'user', 'How does Tkinter grid place widgets?');
    await research.kernel.completeConversationTurn(researchChat.id, 'test-local-model');
    const researched = (await research.repository.getConversation(researchChat.id)).messages.at(-1);
    assert.deepEqual(researched.citations.map(({ sourceId, sourceVersion }) => ({ sourceId, sourceVersion })), [
        { sourceId: localGuide.id, sourceVersion: localGuide.version }
    ]);
    assert.match(researched.content, /\[S1\]/);
    assert.match(researchPrompt[0].content, /Tkinter notes/);
    assert.match(researchPrompt[0].content, /lines:1-1/);

    const invalidResearch = createHarness(() => 'This answer cites an unknown marker [S9].');
    await invalidResearch.repository.importSourceDocument(localGuide, localGuideText);
    const invalidResearchChat = await invalidResearch.repository.createConversation('research');
    await invalidResearch.repository.appendMessage(invalidResearchChat.id, 'user', 'How does Tkinter grid place widgets?');
    await invalidResearch.kernel.completeConversationTurn(invalidResearchChat.id, 'test-local-model');
    const invalidCitedReply = (await invalidResearch.repository.getConversation(invalidResearchChat.id)).messages.at(-1);
    assert.deepEqual(invalidCitedReply.citations, [], 'fabricated citation identifiers must not be persisted');
    assert.doesNotMatch(invalidCitedReply.content, /\[S9\]/);
    assert.match(invalidCitedReply.content, /unverified/);

    const generalResearch = createHarness(() => 'Tkinter is a Python GUI library.');
    const generalResearchChat = await generalResearch.repository.createConversation('research');
    await generalResearch.repository.appendMessage(generalResearchChat.id, 'user', 'Explain a GUI library.');
    await generalResearch.kernel.completeConversationTurn(generalResearchChat.id, 'test-local-model');
    const generalReply = (await generalResearch.repository.getConversation(generalResearchChat.id)).messages.at(-1);
    assert.deepEqual(generalReply.citations, []);
    assert.match(generalReply.content, /not verified against your library/);

    const integratedResearch = createHarness(() => 'The saved guide says grid arranges widgets by rows and columns [S1].');
    await integratedResearch.repository.importSourceDocument(localGuide, localGuideText);
    const integratedResearchChat = await integratedResearch.repository.createConversation('chat');
    await integratedResearch.repository.appendMessage(integratedResearchChat.id, 'user', 'Research using my saved sources: How does Tkinter grid place widgets?');
    await integratedResearch.kernel.completeConversationTurn(integratedResearchChat.id, 'test-local-model');
    const integratedResearchReply = (await integratedResearch.repository.getConversation(integratedResearchChat.id)).messages.at(-1);
    assert.equal(integratedResearchReply.citations.length, 1, 'source-based research intent should work inside an ordinary Chat conversation');
    assert.match(integratedResearchReply.content, /\[S1\]/);

    let journeyPrompt;
    const groundedPlan = JSON.parse(journeyControl('draft'));
    for (const step of groundedPlan.plan.steps) step.sourceRefs = ['S1'];
    const sourceJourney = createHarness(messages => {
        journeyPrompt = messages;
        return JSON.stringify(groundedPlan);
    });
    await sourceJourney.repository.importSourceDocument(localGuide, localGuideText);
    const sourceJourneyChat = await sourceJourney.repository.createConversation('research');
    await sourceJourney.repository.appendMessage(sourceJourneyChat.id, 'user', 'I want a complete learning Journey for Tkinter.');
    const sourceJourneyResult = await sourceJourney.kernel.completeConversationTurn(sourceJourneyChat.id, 'test-local-model');
    assert.equal(sourceJourneyResult.kind, 'journey-draft', 'Journey intent should remain available from Research mode');
    const sourceJourneyRecord = (await sourceJourney.repository.listJourneys())[0];
    assert.ok(sourceJourneyRecord.steps.every(step => step.sourceCitations.length === 1
        && step.sourceCitations[0].sourceId === localGuide.id
        && step.sourceCitations[0].sourceVersion === localGuide.version),
    'Journey stages should pin the exact passage versions selected by the model');
    assert.match(journeyPrompt[0].content, /Tkinter notes/);

    await adaptive.repository.appendMessage(ordinary.id, 'user', 'I want a complete learning Journey for Tkinter.');
    const clarification = await adaptive.kernel.completeConversationTurn(ordinary.id, 'test-local-model');
    assert.equal(clarification.kind, 'clarification');
    let session = await adaptive.repository.getActiveJourneyPlanningSession(ordinary.id);
    assert.equal(session.status, 'clarifying');
    assert.equal(session.questions.length, 1);
    assert.equal(session.profile.priorExperience, 'basic');
    assert.deepEqual(session.assumptions, ['The learner can write basic Python.']);
    assert.match((await adaptive.repository.getConversation(ordinary.id)).messages.at(-1).content, /What kind of desktop app/);

    await adaptive.repository.appendMessage(ordinary.id, 'user', 'What is a widget?');
    const sideAnswer = await adaptive.kernel.completeConversationTurn(ordinary.id, 'test-local-model');
    assert.deepEqual(sideAnswer, { kind: 'chat' });
    session = await adaptive.repository.getActiveJourneyPlanningSession(ordinary.id);
    assert.equal(session.questions[0].answeredAt, undefined);

    await adaptive.repository.appendMessage(ordinary.id, 'user', 'skip');
    const drafted = await adaptive.kernel.completeConversationTurn(ordinary.id, 'test-local-model');
    assert.equal(drafted.kind, 'journey-draft');
    const journey = (await adaptive.repository.listJourneys()).find(item => item.id === drafted.journeyId);
    assert.ok(journey);
    assert.equal(journey.status, 'draft');
    assert.equal(journey.targetMastery, 'independent');
    assert.equal(journey.estimatedHours, 12);
    assert.equal(journey.outcomes.length, 2);
    assert.equal(journey.steps.length, 3);
    assert.ok(journey.steps.every(step => step.explanation && step.masteryCriteria.length && step.activities.length));
    assert.ok(journey.steps.every(step => step.activities[0].successCriteria.length));
    session = await adaptive.repository.getActiveJourneyPlanningSession(ordinary.id);
    assert.equal(session.status, 'draft-ready');
    assert.equal(session.questions[0].skipped, true);
    assert.equal(session.journeyId, journey.id);

    const JavaScriptQuestion = JSON.parse(journeyControl('clarify'));
    JavaScriptQuestion.topic = 'JavaScript';
    JavaScriptQuestion.desiredOutcome = 'Learn JavaScript fundamentals.';
    JavaScriptQuestion.summary = 'I will focus the learning path on JavaScript basics.';
    JavaScriptQuestion.question = { text: 'Which JavaScript topics should the Journey focus on?', purpose: 'This scopes the learning plan.' };
    const JavaScriptPlan = JSON.parse(journeyControl('draft'));
    JavaScriptPlan.topic = 'JavaScript';
    JavaScriptPlan.desiredOutcome = 'Learn JavaScript fundamentals.';
    JavaScriptPlan.summary = 'A beginner-friendly path through JavaScript basics.';
    JavaScriptPlan.plan.steps[0].prerequisites = ['', 'x'.repeat(301), 'Comfortable using a browser and keyboard.'];
    const basicsReplies = [JSON.stringify(JavaScriptQuestion), JSON.stringify(JavaScriptPlan)];
    const JavaScriptBasics = createHarness(() => basicsReplies.shift());
    const basicsChat = await JavaScriptBasics.repository.createConversation('chat');
    await JavaScriptBasics.repository.appendMessage(basicsChat.id, 'user', 'I want to learn JavaScript.');
    assert.equal((await JavaScriptBasics.kernel.completeConversationTurn(basicsChat.id, 'test-local-model')).kind, 'clarification');
    await JavaScriptBasics.repository.appendMessage(basicsChat.id, 'user', 'اساسيات js بس');
    const basicsDraft = await JavaScriptBasics.kernel.completeConversationTurn(basicsChat.id, 'test-local-model');
    assert.equal(basicsDraft.kind, 'journey-draft', 'an invalid optional prerequisite must not block a valid Journey');
    const fundamentalsJourney = (await JavaScriptBasics.repository.listJourneys()).find(item => item.id === basicsDraft.journeyId);
    assert.deepEqual(fundamentalsJourney.steps[0].prerequisites, ['Comfortable using a browser and keyboard.']);
    assert.deepEqual(fundamentalsJourney.steps[0].activities[0].codeExercise, { language: 'python', starterCode: 'print("Window ready")', expectedOutput: 'Window ready' });
    fundamentalsJourney.steps[0].activities[0].codeExercise.starterCode = 'mutated outside the repository';
    assert.equal((await JavaScriptBasics.repository.listJourneys()).find(item => item.id === basicsDraft.journeyId).steps[0].activities[0].codeExercise.starterCode, 'print("Window ready")', 'code-check content should be cloned with its Journey revision');
    const fundamentalsSession = await JavaScriptBasics.repository.getActiveJourneyPlanningSession(basicsChat.id);
    assert.equal(fundamentalsSession.questions[0].answer, 'اساسيات js بس');

    const restartedRepository = new OrcodeCoreRepository(adaptive.storage);
    const restored = (await restartedRepository.listJourneys()).find(item => item.id === journey.id);
    assert.equal(restored.planningSessionId, session.id);
    assert.equal((await restartedRepository.getJourneyPlanningSession(session.id)).questions[0].skipped, true);

    await adaptive.repository.appendMessage(ordinary.id, 'user', 'اعتمد الرحلة');
    const accepted = await adaptive.kernel.completeConversationTurn(ordinary.id, 'test-local-model');
    assert.deepEqual(accepted, { kind: 'journey-accepted', journeyId: journey.id });
    assert.equal((await adaptive.repository.listJourneys()).find(item => item.id === journey.id).status, 'active');

    const invalidAdaptive = createHarness(JSON.stringify({
        ...JSON.parse(journeyControl('draft')),
        plan: { ...JSON.parse(journeyControl('draft')).plan, steps: JSON.parse(journeyControl('draft')).plan.steps.slice(0, 2) }
    }));
    const invalidChat = await invalidAdaptive.repository.createConversation('chat');
    await invalidAdaptive.repository.appendMessage(invalidChat.id, 'user', 'Build a Journey for Tkinter.');
    await assert.rejects(invalidAdaptive.kernel.completeConversationTurn(invalidChat.id, 'test-local-model'), /3 to 12 stages/);
    assert.equal((await invalidAdaptive.repository.listJourneys()).length, 0);

    const oversizedAdaptive = createHarness(journeyControlWithStepCount(13));
    const oversizedChat = await oversizedAdaptive.repository.createConversation('chat');
    await oversizedAdaptive.repository.appendMessage(oversizedChat.id, 'user', 'Create a Journey with too many stages.');
    await assert.rejects(oversizedAdaptive.kernel.completeConversationTurn(oversizedChat.id, 'test-local-model'), /3 to 12 stages/);
    assert.equal((await oversizedAdaptive.repository.listJourneys()).length, 0);

    const cyclicPlan = JSON.parse(journeyControl('draft'));
    cyclicPlan.plan.edges = [{ from: 1, to: 2 }, { from: 2, to: 1 }];
    const recoveryReplies = [JSON.stringify(cyclicPlan), journeyControl('draft')];
    const recoverable = createHarness(() => recoveryReplies.shift());
    const recoveryChat = await recoverable.repository.createConversation('chat');
    await recoverable.repository.appendMessage(recoveryChat.id, 'user', 'Create a Tkinter mastery Journey.');
    await assert.rejects(recoverable.kernel.completeConversationTurn(recoveryChat.id, 'test-local-model'), /cannot contain cycles/);
    assert.equal((await recoverable.repository.getActiveJourneyPlanningSession(recoveryChat.id)).status, 'ready');
    const recovered = await recoverable.kernel.completeConversationTurn(recoveryChat.id, 'test-local-model');
    assert.equal(recovered.kind, 'journey-draft');
    assert.equal((await recoverable.repository.listJourneys()).length, 1);

    const restartControl = JSON.parse(journeyControl('clarify'));
    restartControl.topic = 'Django';
    restartControl.desiredOutcome = 'Build and deploy a Django website';
    restartControl.restartCurrent = true;
    const restartReplies = [journeyControl('clarify'), JSON.stringify(restartControl)];
    const restartable = createHarness(() => restartReplies.shift());
    const restartChat = await restartable.repository.createConversation('chat');
    await restartable.repository.appendMessage(restartChat.id, 'user', 'Create a Tkinter Journey.');
    await restartable.kernel.completeConversationTurn(restartChat.id, 'test-local-model');
    const firstSession = await restartable.repository.getActiveJourneyPlanningSession(restartChat.id);
    await restartable.repository.appendMessage(restartChat.id, 'user', 'Forget that. I want to learn Django instead.');
    await restartable.kernel.completeConversationTurn(restartChat.id, 'test-local-model');
    assert.equal((await restartable.repository.getJourneyPlanningSession(firstSession.id)).status, 'cancelled');
    const replacementSession = await restartable.repository.getActiveJourneyPlanningSession(restartChat.id);
    assert.equal(replacementSession.topic, 'Django');
    assert.notEqual(replacementSession.id, firstSession.id);

    const cancellable = createHarness(journeyControl('clarify'));
    const cancelChat = await cancellable.repository.createConversation('chat');
    await cancellable.repository.appendMessage(cancelChat.id, 'user', 'Create a Tkinter Journey.');
    await cancellable.kernel.completeConversationTurn(cancelChat.id, 'test-local-model');
    await cancellable.repository.appendMessage(cancelChat.id, 'user', 'stop planning');
    await cancellable.kernel.completeConversationTurn(cancelChat.id, 'test-local-model');
    assert.equal((await cancellable.repository.getActiveJourneyPlanningSession(cancelChat.id)), undefined);
    assert.equal((await cancellable.repository.listJourneyPlanningSessions())[0].status, 'cancelled');

    process.stdout.write('ORCODE kernel Chat-to-Journey workflow passed.\n');
}

run().catch(error => {
    process.stderr.write((error && error.stack) || String(error));
    process.exitCode = 1;
});
