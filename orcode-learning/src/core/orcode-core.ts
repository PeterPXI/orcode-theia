export type ConversationMode = 'chat' | 'research' | 'journey';
export type ConversationRole = 'user' | 'assistant';
export type SourceKind = 'verified' | 'user-file' | 'external';
export type JourneyStatus = 'draft' | 'active' | 'completed' | 'archived';
export type JourneyStepKind = 'concept' | 'practice' | 'project' | 'reflection';
export type JourneyActivityKind = 'lesson' | 'guided-practice' | 'code-challenge' | 'project' | 'reflection' | 'checkpoint';
export type JourneyPlanningStatus = 'clarifying' | 'ready' | 'draft-ready' | 'accepted' | 'cancelled';
export type JourneyTargetLevel = 'orientation' | 'practical' | 'independent' | 'deep-mastery';
export type JourneyStepProgressState = 'in-progress' | 'completed';
export type JourneyStepAvailability = 'locked' | 'ready' | 'paused' | JourneyStepProgressState;

export interface SourceCitation {
    sourceId: string;
    sourceVersion: string;
    locator: string;
    excerpt?: string;
}

export interface ConversationMessage {
    id: string;
    role: ConversationRole;
    content: string;
    createdAt: string;
    citations: SourceCitation[];
}

export interface Conversation {
    id: string;
    title: string;
    mode: ConversationMode;
    createdAt: string;
    updatedAt: string;
    messages: ConversationMessage[];
    /** Retains Journey provenance after the learner removes a chat and its contents. */
    deletedAt?: string;
}

export interface KnowledgeSource {
    id: string;
    kind: SourceKind;
    title: string;
    uri: string;
    version: string;
    importedAt: string;
    contentHash?: string;
}

/** A fixed, citation-addressable excerpt stored with the exact source version it came from. */
export interface StoredSourcePassage {
    sourceId: string;
    sourceVersion: string;
    locator: string;
    text: string;
    position: number;
}

export interface KnowledgeSearchResult {
    source: KnowledgeSource;
    citation: SourceCitation;
    text: string;
    score: number;
}

export interface LearningJourneyStep {
    id: string;
    title: string;
    objective: string;
    kind: JourneyStepKind;
    sourceCitations: SourceCitation[];
    explanation?: string;
    prerequisites?: string[];
    masteryCriteria?: string[];
    estimatedMinutes?: number;
    activities?: LearningActivity[];
}

export interface LearningActivity {
    id: string;
    kind: JourneyActivityKind;
    title: string;
    instructions: string;
    successCriteria: string[];
    estimatedMinutes: number;
    codeExercise?: JourneyCodeExercise;
}

export interface JourneyCodeExercise {
    language: 'javascript' | 'python';
    starterCode: string;
    expectedOutput: string;
    workedExample?: {
        code: string;
        expectedOutput: string;
        walkthrough: string[];
    };
    hints?: string[];
}

export interface JourneyLearnerProfile {
    priorExperience?: 'new' | 'basic' | 'intermediate' | 'advanced';
    targetLevel?: JourneyTargetLevel;
    weeklyMinutes?: number;
    preferredApproach?: 'examples' | 'projects' | 'balanced' | 'reading';
}

export interface JourneyPlanningQuestion {
    id: string;
    question: string;
    purpose?: string;
    options?: string[];
    answer?: string;
    skipped: boolean;
    askedAt: string;
    answeredAt?: string;
}

export interface JourneyPlanningSession {
    id: string;
    conversationId: string;
    status: JourneyPlanningStatus;
    topic: string;
    desiredOutcome: string;
    profile: JourneyLearnerProfile;
    questions: JourneyPlanningQuestion[];
    assumptions: string[];
    journeyId?: string;
    createdAt: string;
    updatedAt: string;
}

export interface LearningJourneyEdge {
    fromStepId: string;
    toStepId: string;
    label?: string;
}

export interface LearningJourney {
    id: string;
    title: string;
    objective: string;
    status: JourneyStatus;
    revision: number;
    createdAt: string;
    updatedAt: string;
    acceptedAt?: string;
    completedAt?: string;
    sourceConversationId?: string;
    parentJourneyId?: string;
    planningSessionId?: string;
    targetMastery?: JourneyTargetLevel;
    estimatedHours?: number;
    outcomes?: string[];
    steps: LearningJourneyStep[];
    edges: LearningJourneyEdge[];
}

export interface LearningJourneyRevisionRecord {
    journeyId: string;
    revision: number;
    savedAt: string;
    snapshot: LearningJourney;
}

/** Stable handoff key for an activity whose exact content is pinned to a Journey revision. */
export interface JourneyActivityReference {
    journeyId: string;
    journeyRevision: number;
    stepId: string;
    activityId: string;
}

export interface ResolvedJourneyActivity extends JourneyActivityReference {
    journeyTitle: string;
    stepTitle: string;
    stepObjective: string;
    stepExplanation?: string;
    sourceCitations: SourceCitation[];
    activity: LearningActivity;
}

export interface LearningJourneyStepProgress {
    journeyId: string;
    stepId: string;
    status: JourneyStepProgressState;
    startedAt: string;
    pausedAt?: string;
    updatedAt: string;
    completedAt?: string;
}

export interface LearningJourneyStepProgressView {
    journeyId: string;
    stepId: string;
    status: JourneyStepAvailability;
    startedAt?: string;
    pausedAt?: string;
    updatedAt?: string;
    completedAt?: string;
}

export type JourneyTaskRuntime = 'node' | 'python' | 'php';
export type JourneyTaskRunOutcome = 'succeeded' | 'failed' | 'timed-out' | 'cancelled' | 'output-limited';

export interface JourneyTaskSourceFile {
    path: string;
    sha256: string;
}

/** A bounded local execution record tied to the exact accepted activity revision. */
export interface JourneyTaskRunAttempt extends JourneyActivityReference {
    id: string;
    entryPath: string;
    runtime: JourneyTaskRuntime;
    sourceFiles: JourneyTaskSourceFile[];
    sourceHash: string;
    outcome: JourneyTaskRunOutcome;
    exitCode: number | null;
    stdout: string;
    stderr: string;
    outputTruncated: boolean;
    startedAt: string;
    finishedAt: string;
    durationMs: number;
}

/** A learner-reviewed snapshot. It records self-attestation, not a score or mastery verdict. */
export interface JourneyTaskSubmission extends JourneyActivityReference {
    id: string;
    runAttemptId: string;
    entryPath: string;
    sourceFiles: JourneyTaskSourceFile[];
    sourceHash: string;
    acknowledgedCriteria: string[];
    learnerNote?: string;
    submittedAt: string;
}

export interface JourneyTaskEvidence {
    runs: JourneyTaskRunAttempt[];
    submissions: JourneyTaskSubmission[];
}

export interface JourneyActivityTaskEvidence extends JourneyActivityReference, JourneyTaskEvidence {}

export interface OrcodeCoreState {
    schemaVersion: 3;
    conversations: Conversation[];
    sources: KnowledgeSource[];
    journeys: LearningJourney[];
    planningSessions: JourneyPlanningSession[];
    journeyProgress: LearningJourneyStepProgress[];
    journeyRevisions: LearningJourneyRevisionRecord[];
    journeyTaskRuns: JourneyTaskRunAttempt[];
    journeyTaskSubmissions: JourneyTaskSubmission[];
}

export interface LocalStoragePort {
    getData<T>(key: string, defaultValue?: T): Promise<T | undefined>;
    setData<T>(key: string, value?: T): Promise<void>;
    indexSourcePassages?(source: KnowledgeSource, passages: StoredSourcePassage[]): Promise<void>;
    searchKnowledge?(query: string, limit: number): Promise<KnowledgeSearchResult[]>;
}

export interface JourneyDraft {
    title: string;
    objective: string;
    sourceConversationId?: string;
    planningSessionId?: string;
    targetMastery?: JourneyTargetLevel;
    estimatedHours?: number;
    outcomes?: string[];
    steps: Array<Omit<LearningJourneyStep, 'id'> & { id?: string }>;
    edges: LearningJourneyEdge[];
}

// Keep the v2 key used by the normalized SQLite adapter; the value schema is now v3.
const CORE_STATE_KEY = 'orcode.core.state.v2';
const LEGACY_CORE_STATE_KEY = 'orcode.core.state.v1';
const MAX_MESSAGE_LENGTH = 24000;
const MAX_JOURNEY_STEPS = 200;

function defaultId(): string {
    return 'oc-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

function requiredText(value: unknown, label: string, maxLength: number): string {
    if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
        throw new Error(label + ' must be a non-empty string no longer than ' + maxLength + ' characters.');
    }
    return value.trim();
}

function cloneCitation(citation: SourceCitation): SourceCitation {
    return { ...citation };
}

function cloneConversation(conversation: Conversation): Conversation {
    return { ...conversation, messages: conversation.messages.map(message => ({
        ...message,
        citations: message.citations.map(cloneCitation)
    })) };
}

function cloneJourney(journey: LearningJourney): LearningJourney {
    return {
        ...journey,
        outcomes: [...(journey.outcomes ?? [])],
        steps: journey.steps.map(step => ({
            ...step,
            prerequisites: [...(step.prerequisites ?? [])],
            masteryCriteria: [...(step.masteryCriteria ?? [])],
            activities: (step.activities ?? []).map(activity => ({
                ...activity,
                successCriteria: [...activity.successCriteria],
                ...(activity.codeExercise ? { codeExercise: {
                    ...activity.codeExercise,
                    ...(activity.codeExercise.workedExample ? { workedExample: {
                        ...activity.codeExercise.workedExample,
                        walkthrough: [...activity.codeExercise.workedExample.walkthrough]
                    } } : {}),
                    ...(activity.codeExercise.hints ? { hints: [...activity.codeExercise.hints] } : {})
                } } : {})
            })),
            sourceCitations: step.sourceCitations.map(cloneCitation)
        })),
        edges: journey.edges.map(edge => ({ ...edge }))
    };
}

function clonePlanningSession(session: JourneyPlanningSession): JourneyPlanningSession {
    return {
        ...session,
        profile: { ...session.profile },
        questions: session.questions.map(question => ({ ...question })),
        assumptions: [...session.assumptions]
    };
}

function cloneState(state: OrcodeCoreState): OrcodeCoreState {
    return {
        schemaVersion: 3,
        conversations: state.conversations.map(cloneConversation),
        sources: state.sources.map(source => ({ ...source })),
        journeys: state.journeys.map(cloneJourney),
        planningSessions: (state.planningSessions ?? []).map(clonePlanningSession),
        journeyProgress: (state.journeyProgress ?? []).map(progress => ({ ...progress })),
        journeyRevisions: (state.journeyRevisions ?? []).map(record => ({
            ...record,
            snapshot: cloneJourney(record.snapshot)
        })),
        journeyTaskRuns: (state.journeyTaskRuns ?? []).map(run => ({
            ...run,
            sourceFiles: run.sourceFiles.map(file => ({ ...file }))
        })),
        journeyTaskSubmissions: (state.journeyTaskSubmissions ?? []).map(submission => ({
            ...submission,
            sourceFiles: submission.sourceFiles.map(file => ({ ...file })),
            acknowledgedCriteria: [...submission.acknowledgedCriteria]
        }))
    };
}

function isCitation(value: unknown): value is SourceCitation {
    if (!value || typeof value !== 'object') return false;
    const citation = value as Partial<SourceCitation>;
    return typeof citation.sourceId === 'string'
        && typeof citation.sourceVersion === 'string'
        && typeof citation.locator === 'string'
        && (citation.excerpt === undefined || typeof citation.excerpt === 'string');
}

function isLearningActivity(value: unknown): value is LearningActivity {
    if (!value || typeof value !== 'object') return false;
    const activity = value as Partial<LearningActivity>;
    return typeof activity.id === 'string' && Boolean(activity.id)
        && typeof activity.kind === 'string'
        && ['lesson', 'guided-practice', 'code-challenge', 'project', 'reflection', 'checkpoint'].includes(activity.kind)
        && typeof activity.title === 'string' && Boolean(activity.title.trim())
        && typeof activity.instructions === 'string' && Boolean(activity.instructions.trim())
        && Array.isArray(activity.successCriteria)
        && activity.successCriteria.every(item => typeof item === 'string' && Boolean(item.trim()))
        && Number.isInteger(activity.estimatedMinutes)
        && Number(activity.estimatedMinutes) > 0 && Number(activity.estimatedMinutes) <= 10080
        && (activity.codeExercise === undefined || isJourneyCodeExercise(activity.codeExercise));
}

function isJourneyCodeExercise(value: unknown): value is JourneyCodeExercise {
    if (!value || typeof value !== 'object') return false;
    const exercise = value as Partial<JourneyCodeExercise>;
    const workedExample = exercise.workedExample;
    const validWorkedExample = workedExample === undefined || Boolean(workedExample && typeof workedExample === 'object'
        && typeof workedExample.code === 'string' && workedExample.code.trim() && workedExample.code.length <= 12000
        && typeof workedExample.expectedOutput === 'string' && workedExample.expectedOutput.length <= 4000
        && Array.isArray(workedExample.walkthrough) && workedExample.walkthrough.length <= 8
        && workedExample.walkthrough.every(item => typeof item === 'string' && Boolean(item.trim()) && item.length <= 700));
    const validHints = exercise.hints === undefined || (Array.isArray(exercise.hints) && exercise.hints.length <= 5
        && exercise.hints.every(item => typeof item === 'string' && Boolean(item.trim()) && item.length <= 500));
    return (exercise.language === 'javascript' || exercise.language === 'python')
        && typeof exercise.starterCode === 'string' && exercise.starterCode.length <= 12000
        && typeof exercise.expectedOutput === 'string' && exercise.expectedOutput.length <= 4000
        && validWorkedExample && validHints;
}

function citationKey(sourceId: string, sourceVersion: string): string {
    return sourceId + String.fromCharCode(0) + sourceVersion;
}

export function tokenizeKnowledgeText(value: string): string[] {
    const stopWords = new Set([
        'a', 'an', 'the', 'and', 'or', 'for', 'of', 'to', 'in', 'on', 'at', 'by', 'with', 'is', 'are', 'was', 'were',
        'be', 'been', 'being', 'do', 'does', 'did', 'how', 'what', 'why', 'when', 'where', 'who', 'which', 'can',
        'could', 'would', 'should', 'please', 'explain', 'tell', 'me', 'my', 'your', 'i', 'we', 'you', 'it', 'this',
        'that', 'about', 'want', 'like', 'help', 'complete', 'full', 'learn', 'learning', 'journey', 'path', 'mastery', 'plan', 'ما', 'ماذا', 'كيف', 'هل',
        'اريد', 'أريد', 'اعرف', 'أعرف', 'هي', 'هو', 'في', 'من', 'عن', 'على', 'الى', 'إلى'
    ]);
    return (value.normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}_-]{2,}/gu) ?? []).filter(term => !stopWords.has(term));
}

function splitSourceIntoPassages(sourceId: string, sourceVersion: string, content: string): StoredSourcePassage[] {
    const maximum = 1200;
    const passages: StoredSourcePassage[] = [];
    let buffer: string[] = [];
    let startLine = 1;
    let endLine = 1;
    const push = (text: string, locator: string): void => {
        if (!text.trim()) return;
        passages.push({ sourceId, sourceVersion, locator, text: text.trim(), position: passages.length });
    };
    const flush = (): void => {
        if (!buffer.length) return;
        push(buffer.join('\n'), `lines:${startLine}-${endLine}`);
        buffer = [];
    };
    content.split('\n').forEach((line, index) => {
        const lineNumber = index + 1;
        if (line.length > maximum) {
            flush();
            const characters = Array.from(line);
            for (let offset = 0, part = 1; offset < characters.length; offset += maximum, part++) {
                push(characters.slice(offset, offset + maximum).join(''), `line:${lineNumber}#part:${part}`);
            }
            return;
        }
        const candidate = buffer.length ? `${buffer.join('\n')}\n${line}` : line;
        if (candidate.length > maximum) flush();
        if (!buffer.length) startLine = lineNumber;
        buffer.push(line);
        endLine = lineNumber;
    });
    flush();
    return passages;
}

function assertJourneyGraph(steps: LearningJourneyStep[], edges: LearningJourneyEdge[]): void {
    if (!steps.length || steps.length > MAX_JOURNEY_STEPS) {
        throw new Error('A Journey must contain between 1 and ' + MAX_JOURNEY_STEPS + ' steps.');
    }
    const ids = new Set<string>();
    for (const step of steps) {
        if (!step.id || ids.has(step.id)) throw new Error('Journey step IDs must be unique and non-empty.');
        ids.add(step.id);
        requiredText(step.title, 'Journey step title', 200);
        requiredText(step.objective, 'Journey step objective', 2000);
    }
    const adjacency = new Map<string, string[]>();
    for (const edge of edges) {
        if (!ids.has(edge.fromStepId) || !ids.has(edge.toStepId) || edge.fromStepId === edge.toStepId) {
            throw new Error('Journey links must connect two different existing steps.');
        }
        adjacency.set(edge.fromStepId, [...(adjacency.get(edge.fromStepId) ?? []), edge.toStepId]);
    }
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const visit = (id: string): void => {
        if (visiting.has(id)) throw new Error('Journey links cannot contain cycles.');
        if (visited.has(id)) return;
        visiting.add(id);
        for (const next of adjacency.get(id) ?? []) visit(next);
        visiting.delete(id);
        visited.add(id);
    };
    for (const id of ids) visit(id);
}

export function emptyOrcodeCoreState(): OrcodeCoreState {
    return {
        schemaVersion: 3,
        conversations: [], sources: [], journeys: [], planningSessions: [], journeyProgress: [], journeyRevisions: [],
        journeyTaskRuns: [], journeyTaskSubmissions: []
    };
}

export function assertOrcodeCoreState(value: unknown): OrcodeCoreState {
    if (!value || typeof value !== 'object') throw new Error('Saved ORCODE data has an unsupported format.');
    const record = value as Record<string, unknown>;
    const isLegacyState = record.schemaVersion === 1;
    const isPreviousState = record.schemaVersion === 2;
    const isCurrentState = record.schemaVersion === 3;
    if ((!isLegacyState && !isPreviousState && !isCurrentState) || !Array.isArray(record.conversations)
        || !Array.isArray(record.sources) || !Array.isArray(record.journeys)
        || (!isLegacyState && !Array.isArray(record.planningSessions))) {
        throw new Error('Saved ORCODE data has an unsupported format.');
    }
    const state = record as unknown as {
        schemaVersion: number;
        conversations: Conversation[];
        sources: KnowledgeSource[];
        journeys: LearningJourney[];
        planningSessions?: JourneyPlanningSession[];
        journeyProgress?: LearningJourneyStepProgress[];
        journeyRevisions?: LearningJourneyRevisionRecord[];
        journeyTaskRuns?: JourneyTaskRunAttempt[];
        journeyTaskSubmissions?: JourneyTaskSubmission[];
    };
    const planningSessions = state.planningSessions ?? [];
    const sourceVersions = new Set<string>();
    for (const source of state.sources) {
        if (!source || typeof source.id !== 'string' || !source.id || typeof source.title !== 'string' || !source.title
            || !['verified', 'user-file', 'external'].includes(source.kind)
            || typeof source.uri !== 'string' || !source.uri || typeof source.version !== 'string' || !source.version
            || typeof source.importedAt !== 'string' || !source.importedAt) {
            throw new Error('Saved source data is invalid.');
        }
        sourceVersions.add(citationKey(source.id, source.version));
    }
    for (const conversation of state.conversations) {
        if (!conversation || typeof conversation.id !== 'string' || !conversation.id
            || typeof conversation.title !== 'string' || !conversation.title
            || typeof conversation.createdAt !== 'string' || typeof conversation.updatedAt !== 'string'
            || !['chat', 'research', 'journey'].includes(conversation.mode)
            || (conversation.deletedAt !== undefined && (typeof conversation.deletedAt !== 'string' || !conversation.deletedAt))
            || !Array.isArray(conversation.messages)) throw new Error('Saved conversation data is invalid.');
        for (const message of conversation.messages) {
            if (!message || typeof message.id !== 'string' || !['user', 'assistant'].includes(message.role)
                || typeof message.content !== 'string' || typeof message.createdAt !== 'string'
                || !Array.isArray(message.citations) || !message.citations.every(isCitation)
                || message.citations.some(citation => !sourceVersions.has(citationKey(citation.sourceId, citation.sourceVersion)))) {
                throw new Error('Saved message data is invalid or references an unknown source version.');
            }
        }
    }
    for (const journey of state.journeys) {
        if (!journey || typeof journey.id !== 'string' || !journey.id
            || typeof journey.title !== 'string' || !journey.title
            || typeof journey.objective !== 'string' || !journey.objective
            || !['draft', 'active', 'completed', 'archived'].includes(journey.status)
            || !Number.isInteger(journey.revision) || journey.revision < 1
            || typeof journey.createdAt !== 'string' || typeof journey.updatedAt !== 'string'
            || (journey.acceptedAt !== undefined && (typeof journey.acceptedAt !== 'string' || !journey.acceptedAt))
            || (journey.completedAt !== undefined && (typeof journey.completedAt !== 'string' || !journey.completedAt))
            || (journey.status === 'completed' && (!journey.completedAt || !journey.acceptedAt))
            || (journey.status !== 'completed' && journey.completedAt !== undefined)
            || !Array.isArray(journey.steps) || !Array.isArray(journey.edges)) {
            throw new Error('Saved Journey data is invalid.');
        }
        if (journey.sourceConversationId && !state.conversations.some(item => item.id === journey.sourceConversationId)) {
            throw new Error('Saved Journey references an unknown conversation.');
        }
        for (const step of journey.steps) {
            if (!step || !['concept', 'practice', 'project', 'reflection'].includes(step.kind)
                || !Array.isArray(step.sourceCitations) || !step.sourceCitations.every(isCitation)
                || step.sourceCitations.some(citation => !sourceVersions.has(citationKey(citation.sourceId, citation.sourceVersion)))
                || (step.explanation !== undefined && typeof step.explanation !== 'string')
                || (step.prerequisites !== undefined && (!Array.isArray(step.prerequisites) || !step.prerequisites.every(item => typeof item === 'string')))
                || (step.masteryCriteria !== undefined && (!Array.isArray(step.masteryCriteria) || !step.masteryCriteria.every(item => typeof item === 'string')))
                || (step.estimatedMinutes !== undefined && (!Number.isInteger(step.estimatedMinutes) || step.estimatedMinutes < 1 || step.estimatedMinutes > 10080))
                || (step.activities !== undefined && (!Array.isArray(step.activities) || !step.activities.every(isLearningActivity)))) {
                throw new Error('Saved Journey step has invalid source citations.');
            }
        }
        if (journey.targetMastery !== undefined && !['orientation', 'practical', 'independent', 'deep-mastery'].includes(journey.targetMastery)) {
            throw new Error('Saved Journey target mastery is invalid.');
        }
        if (journey.estimatedHours !== undefined && (!Number.isFinite(journey.estimatedHours) || journey.estimatedHours <= 0 || journey.estimatedHours > 10000)) {
            throw new Error('Saved Journey time estimate is invalid.');
        }
        if (journey.outcomes !== undefined && (!Array.isArray(journey.outcomes) || !journey.outcomes.every(item => typeof item === 'string' && item.trim()))) {
            throw new Error('Saved Journey outcomes are invalid.');
        }
        if (journey.planningSessionId && !planningSessions.some(session => session.id === journey.planningSessionId)) {
            throw new Error('Saved Journey references an unknown planning session.');
        }
        assertJourneyGraph(journey.steps, journey.edges);
    }

    for (const session of planningSessions) {
        if (!session || typeof session.id !== 'string' || !session.id
            || typeof session.conversationId !== 'string' || !state.conversations.some(item => item.id === session.conversationId)
            || !['clarifying', 'ready', 'draft-ready', 'accepted', 'cancelled'].includes(session.status)
            || typeof session.topic !== 'string' || !session.topic.trim() || session.topic.length > 300
            || typeof session.desiredOutcome !== 'string' || !session.desiredOutcome.trim() || session.desiredOutcome.length > 2000
            || !session.profile || typeof session.profile !== 'object'
            || !Array.isArray(session.questions) || !Array.isArray(session.assumptions)
            || !session.assumptions.every(item => typeof item === 'string' && item.trim())
            || typeof session.createdAt !== 'string' || typeof session.updatedAt !== 'string') {
            throw new Error('Saved Journey planning session is invalid.');
        }
        const profile = session.profile;
        if ((profile.priorExperience !== undefined && !['new', 'basic', 'intermediate', 'advanced'].includes(profile.priorExperience))
            || (profile.targetLevel !== undefined && !['orientation', 'practical', 'independent', 'deep-mastery'].includes(profile.targetLevel))
            || (profile.weeklyMinutes !== undefined && (!Number.isInteger(profile.weeklyMinutes) || profile.weeklyMinutes < 1 || profile.weeklyMinutes > 10080))
            || (profile.preferredApproach !== undefined && !['examples', 'projects', 'balanced', 'reading'].includes(profile.preferredApproach))) {
            throw new Error('Saved Journey learner preferences are invalid.');
        }
        const questionIds = new Set<string>();
        for (const question of session.questions) {
            if (!question || typeof question.id !== 'string' || !question.id || questionIds.has(question.id)
                || typeof question.question !== 'string' || !question.question.trim() || question.question.length > 1000
                || (question.purpose !== undefined && (typeof question.purpose !== 'string' || question.purpose.length > 300))
                || (question.options !== undefined && (!Array.isArray(question.options) || question.options.length > 6 || question.options.some(option => typeof option !== 'string' || !option.trim() || option.length > 200)))
                || (question.answer !== undefined && (typeof question.answer !== 'string' || question.answer.length > 2000))
                || typeof question.skipped !== 'boolean' || typeof question.askedAt !== 'string'
                || (question.answeredAt !== undefined && typeof question.answeredAt !== 'string')
                || (question.skipped && question.answer !== undefined)) {
                throw new Error('Saved Journey clarification is invalid.');
            }
            questionIds.add(question.id);
        }
        if (session.journeyId && !state.journeys.some(journey => journey.id === session.journeyId && journey.planningSessionId === session.id)) {
            throw new Error('Saved Journey planning session is linked to an unknown Journey.');
        }
    }
    const journeyProgress = state.journeyProgress ?? [];
    if (!Array.isArray(journeyProgress)) throw new Error('Saved Journey progress is invalid.');
    const progressKeys = new Set<string>();
    for (const progress of journeyProgress) {
        const journey = state.journeys.find(item => item.id === progress?.journeyId);
        if (!progress || !journey || !journey.steps.some(step => step.id === progress.stepId)
            || !['in-progress', 'completed'].includes(progress.status)
            || typeof progress.startedAt !== 'string' || !progress.startedAt
            || typeof progress.updatedAt !== 'string' || !progress.updatedAt
            || (progress.status === 'completed' && (typeof progress.completedAt !== 'string' || !progress.completedAt || progress.pausedAt !== undefined))
            || (progress.status === 'in-progress' && (progress.completedAt !== undefined
                || (progress.pausedAt !== undefined && (typeof progress.pausedAt !== 'string' || !progress.pausedAt))))) {
            throw new Error('Saved Journey step progress is invalid.');
        }
        const key = `${progress.journeyId}\u0000${progress.stepId}`;
        if (progressKeys.has(key)) throw new Error('Journey step progress entries must be unique.');
        progressKeys.add(key);
    }
    const progressByKey = new Map(journeyProgress.map(progress => [`${progress.journeyId}\u0000${progress.stepId}`, progress]));
    for (const progress of journeyProgress) {
        const journey = state.journeys.find(item => item.id === progress.journeyId)!;
        if (journey.edges.filter(edge => edge.toStepId === progress.stepId)
            .some(edge => progressByKey.get(`${journey.id}\u0000${edge.fromStepId}`)?.status !== 'completed')) {
            throw new Error('Journey progress cannot skip an incomplete prerequisite stage.');
        }
    }
    const journeyRevisions = state.journeyRevisions ?? [];
    if (!Array.isArray(journeyRevisions)) throw new Error('Saved Journey revision history is invalid.');
    const revisionKeys = new Set<string>();
    for (const record of journeyRevisions) {
        const current = state.journeys.find(journey => journey.id === record?.journeyId);
        const snapshot = record?.snapshot;
        if (!record || !current || !Number.isInteger(record.revision) || record.revision < 1
            || record.revision >= current.revision || typeof record.savedAt !== 'string' || !record.savedAt
            || !snapshot || snapshot.id !== current.id || snapshot.revision !== record.revision
            || snapshot.status !== 'draft' || typeof snapshot.title !== 'string' || !snapshot.title.trim()
            || typeof snapshot.objective !== 'string' || !snapshot.objective.trim()
            || !Array.isArray(snapshot.steps) || !Array.isArray(snapshot.edges)) {
            throw new Error('Saved Journey revision history is invalid.');
        }
        if (snapshot.sourceConversationId && !state.conversations.some(item => item.id === snapshot.sourceConversationId)) {
            throw new Error('Saved Journey revision references an unknown conversation.');
        }
        if (snapshot.planningSessionId && !planningSessions.some(item => item.id === snapshot.planningSessionId)) {
            throw new Error('Saved Journey revision references an unknown planning session.');
        }
        for (const step of snapshot.steps) {
            if (!step || !['concept', 'practice', 'project', 'reflection'].includes(step.kind)
                || !Array.isArray(step.sourceCitations) || !step.sourceCitations.every(isCitation)
                || step.sourceCitations.some(citation => !sourceVersions.has(citationKey(citation.sourceId, citation.sourceVersion)))
                || (step.activities !== undefined && (!Array.isArray(step.activities) || !step.activities.every(isLearningActivity)))) {
                throw new Error('Saved Journey revision content or source pins are invalid.');
            }
        }
        assertJourneyGraph(snapshot.steps, snapshot.edges);
        const key = `${record.journeyId}\u0000${record.revision}`;
        if (revisionKeys.has(key)) throw new Error('Journey revision history entries must be unique.');
        revisionKeys.add(key);
    }
    const journeyTaskRuns = state.journeyTaskRuns ?? [];
    const journeyTaskSubmissions = state.journeyTaskSubmissions ?? [];
    if (!Array.isArray(journeyTaskRuns) || !Array.isArray(journeyTaskSubmissions)
        || (isCurrentState && (!Array.isArray(state.journeyTaskRuns) || !Array.isArray(state.journeyTaskSubmissions)))) {
        throw new Error('Saved Journey task evidence is invalid.');
    }
    const resolveStoredTask = (reference: JourneyActivityReference): { activity: LearningActivity; journey: LearningJourney } | undefined => {
        const journey = state.journeys.find(item => item.id === reference?.journeyId);
        if (!journey) return undefined;
        const version = journey.revision === reference.journeyRevision
            ? journey
            : journeyRevisions.find(item => item.journeyId === journey.id && item.revision === reference.journeyRevision)?.snapshot;
        const activity = version?.steps.find(item => item.id === reference.stepId)?.activities?.find(item => item.id === reference.activityId);
        return activity ? { activity, journey } : undefined;
    };
    const validTaskPath = (value: unknown): value is string => typeof value === 'string' && value.length <= 512
        && !value.startsWith('/') && !/^[A-Za-z]:/.test(value) && !value.includes('\\')
        && !value.split('/').some(part => !part || part === '.' || part === '..');
    const validSourceFiles = (value: unknown): value is JourneyTaskSourceFile[] => Array.isArray(value)
        && value.length >= 1 && value.length <= 100
        && value.every(file => file && validTaskPath(file.path) && /^[a-f0-9]{64}$/.test(file.sha256))
        && new Set(value.map(file => file.path)).size === value.length;
    const taskRunIds = new Set<string>();
    for (const run of journeyTaskRuns) {
        const resolved = resolveStoredTask(run);
        const extension = typeof run?.entryPath === 'string' ? run.entryPath.slice(run.entryPath.lastIndexOf('.')).toLowerCase() : '';
        const runtimeByExtension: Record<string, JourneyTaskRuntime> = { '.js': 'node', '.cjs': 'node', '.mjs': 'node', '.py': 'python', '.php': 'php' };
        if (!run || typeof run.id !== 'string' || !run.id || taskRunIds.has(run.id)
            || !resolved || !['code-challenge', 'project'].includes(resolved.activity.kind)
            || !validTaskPath(run.entryPath) || !validSourceFiles(run.sourceFiles)
            || !run.sourceFiles.some(file => file.path === run.entryPath)
            || runtimeByExtension[extension] !== run.runtime
            || !/^[a-f0-9]{64}$/.test(run.sourceHash)
            || !['succeeded', 'failed', 'timed-out', 'cancelled', 'output-limited'].includes(run.outcome)
            || (run.exitCode !== null && (!Number.isInteger(run.exitCode) || run.exitCode < -255 || run.exitCode > 255))
            || (run.outcome === 'succeeded' && run.exitCode !== 0)
            || (run.outcome === 'failed' && (run.exitCode === null || run.exitCode === 0))
            || typeof run.stdout !== 'string' || typeof run.stderr !== 'string' || run.stdout.length + run.stderr.length > 65_536
            || typeof run.outputTruncated !== 'boolean'
            || typeof run.startedAt !== 'string' || !run.startedAt || typeof run.finishedAt !== 'string' || !run.finishedAt
            || !Number.isInteger(run.durationMs) || run.durationMs < 0 || run.durationMs > 60_000) {
            throw new Error('Saved Journey task run is invalid.');
        }
        taskRunIds.add(run.id);
    }
    const taskSubmissionIds = new Set<string>();
    const submittedRunIds = new Set<string>();
    for (const submission of journeyTaskSubmissions) {
        const resolved = resolveStoredTask(submission);
        const attempt = journeyTaskRuns.find(item => item.id === submission?.runAttemptId);
        if (!submission || typeof submission.id !== 'string' || !submission.id || taskSubmissionIds.has(submission.id)
            || !resolved || !['code-challenge', 'project'].includes(resolved.activity.kind)
            || !attempt || attempt.outcome !== 'succeeded'
            || attempt.journeyId !== submission.journeyId || attempt.journeyRevision !== submission.journeyRevision
            || attempt.stepId !== submission.stepId || attempt.activityId !== submission.activityId
            || attempt.entryPath !== submission.entryPath || attempt.sourceHash !== submission.sourceHash
            || JSON.stringify(attempt.sourceFiles) !== JSON.stringify(submission.sourceFiles)
            || !Array.isArray(submission.acknowledgedCriteria)
            || JSON.stringify(submission.acknowledgedCriteria) !== JSON.stringify(resolved.activity.successCriteria)
            || (submission.learnerNote !== undefined && (typeof submission.learnerNote !== 'string' || submission.learnerNote.length > 2000))
            || typeof submission.submittedAt !== 'string' || !submission.submittedAt
            || submittedRunIds.has(submission.runAttemptId)) {
            throw new Error('Saved Journey task submission is invalid.');
        }
        taskSubmissionIds.add(submission.id);
        submittedRunIds.add(submission.runAttemptId);
    }
    return {
        schemaVersion: 3,
        conversations: state.conversations,
        sources: state.sources,
        journeys: state.journeys,
        planningSessions,
        journeyProgress,
        journeyRevisions,
        journeyTaskRuns,
        journeyTaskSubmissions
    } as OrcodeCoreState;
}

function prepareJourneyContent(
    state: OrcodeCoreState,
    draft: JourneyDraft,
    makeId: () => string
): Pick<LearningJourney, 'title' | 'objective' | 'targetMastery' | 'estimatedHours' | 'outcomes' | 'steps' | 'edges'> {
    const title = requiredText(draft.title, 'Journey title', 200);
    const objective = requiredText(draft.objective, 'Journey objective', 2000);
    const outcomes = (draft.outcomes ?? []).map(item => requiredText(item, 'Journey outcome', 500));
    const planningSession = draft.planningSessionId
        ? state.planningSessions.find(item => item.id === draft.planningSessionId)
        : undefined;
    if (draft.planningSessionId && !planningSession) throw new Error('The Journey planning session was not found.');
    if (draft.planningSessionId && (!draft.targetMastery || !outcomes.length)) {
        throw new Error('A mastery Journey needs a target level and measurable outcomes.');
    }
    if (draft.estimatedHours !== undefined && (!Number.isFinite(draft.estimatedHours) || draft.estimatedHours <= 0 || draft.estimatedHours > 10000)) {
        throw new Error('Journey time estimate must be positive.');
    }
    const steps = draft.steps.map(step => ({
        ...step,
        id: step.id ?? makeId(),
        title: requiredText(step.title, 'Journey step title', 200),
        objective: requiredText(step.objective, 'Journey step objective', 2000),
        explanation: step.explanation === undefined ? undefined : requiredText(step.explanation, 'Journey step explanation', 8000),
        prerequisites: (step.prerequisites ?? []).map(item => requiredText(item, 'Journey prerequisite', 300)),
        masteryCriteria: (step.masteryCriteria ?? []).map(item => requiredText(item, 'Stage mastery criterion', 500)),
        estimatedMinutes: step.estimatedMinutes,
        activities: (step.activities ?? []).map(activity => {
            if (!activity.successCriteria?.length) throw new Error('Each learning activity needs at least one success criterion.');
            return {
                ...activity,
                title: requiredText(activity.title, 'Activity title', 200),
                instructions: requiredText(activity.instructions, 'Activity instructions', 4000),
                successCriteria: activity.successCriteria.map(item => requiredText(item, 'Activity success criterion', 500))
            };
        }),
        sourceCitations: step.sourceCitations.map(cloneCitation)
    }));
    if (planningSession && steps.some(step => !step.explanation || !step.activities?.length || !step.masteryCriteria?.length)) {
        throw new Error('Each mastery Journey stage needs a lesson, at least one activity, and completion criteria.');
    }
    if (steps.some(step => step.sourceCitations.some(citation => !state.sources.some(source => source.id === citation.sourceId && source.version === citation.sourceVersion)))) {
        throw new Error('A Journey citation must reference a stored source version.');
    }
    const edges = draft.edges.map(edge => ({ ...edge }));
    assertJourneyGraph(steps, edges);
    return {
        title,
        objective,
        ...(draft.targetMastery === undefined ? {} : { targetMastery: draft.targetMastery }),
        ...(draft.estimatedHours === undefined ? {} : { estimatedHours: draft.estimatedHours }),
        outcomes,
        steps,
        edges
    };
}

/** ORCODE-owned local domain repository. It deliberately depends only on a storage port. */
export class OrcodeCoreRepository {
    private state?: OrcodeCoreState;
    private loading?: Promise<OrcodeCoreState>;
    private pending: Promise<unknown> = Promise.resolve();

    constructor(
        private readonly storage: LocalStoragePort,
        private readonly makeId: () => string = defaultId,
        private readonly now: () => string = () => new Date().toISOString()
    ) {}

    async listConversations(): Promise<Conversation[]> {
        const state = await this.read();
        return state.conversations.filter(conversation => !conversation.deletedAt)
            .slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(cloneConversation);
    }

    async getConversation(id: string): Promise<Conversation | undefined> {
        const conversation = (await this.read()).conversations.find(item => item.id === id && !item.deletedAt);
        return conversation ? cloneConversation(conversation) : undefined;
    }

    async createConversation(mode: ConversationMode = 'chat', title = 'New conversation'): Promise<Conversation> {
        if (!['chat', 'research', 'journey'].includes(mode)) throw new Error('Unknown conversation mode.');
        const cleanTitle = requiredText(title, 'Conversation title', 120);
        return this.mutate(state => {
            const createdAt = this.now();
            const conversation: Conversation = {
                id: this.makeId(), title: cleanTitle, mode, createdAt, updatedAt: createdAt, messages: []
            };
            state.conversations.push(conversation);
            return cloneConversation(conversation);
        });
    }

    async appendMessage(conversationId: string, role: ConversationRole, content: string, citations: SourceCitation[] = []): Promise<ConversationMessage> {
        const cleanContent = requiredText(content, 'Message', MAX_MESSAGE_LENGTH);
        if (!['user', 'assistant'].includes(role)) throw new Error('Unknown message role.');
        if (!citations.every(isCitation)) throw new Error('Message citations are invalid.');
        return this.mutate(state => {
            const conversation = state.conversations.find(item => item.id === conversationId && !item.deletedAt);
            if (!conversation) throw new Error('Conversation was not found.');
            if (citations.some(citation => !state.sources.some(source => source.id === citation.sourceId && source.version === citation.sourceVersion))) {
                throw new Error('A message citation must reference a stored source version.');
            }
            const message: ConversationMessage = {
                id: this.makeId(),
                role,
                content: cleanContent,
                createdAt: this.now(),
                citations: citations.map(cloneCitation)
            };
            conversation.messages.push(message);
            conversation.updatedAt = message.createdAt;
            if (role === 'user' && conversation.title === 'New conversation') {
                conversation.title = cleanContent.slice(0, 72).trim();
            }
            return { ...message, citations: message.citations.map(cloneCitation) };
        });
    }

    async renameConversation(conversationId: string, title: string): Promise<void> {
        const cleanTitle = requiredText(title, 'Conversation title', 120);
        await this.mutate(state => {
            const conversation = state.conversations.find(item => item.id === conversationId && !item.deletedAt);
            if (!conversation) throw new Error('Conversation was not found.');
            conversation.title = cleanTitle;
            conversation.updatedAt = this.now();
        });
    }

    async deleteConversation(conversationId: string): Promise<void> {
        await this.mutate(state => {
            const conversation = state.conversations.find(item => item.id === conversationId && !item.deletedAt);
            if (!conversation) throw new Error('Conversation was not found.');
            const deletedAt = this.now();
            conversation.title = 'Deleted conversation';
            conversation.messages = [];
            conversation.updatedAt = deletedAt;
            conversation.deletedAt = deletedAt;
        });
    }

    async saveSource(source: KnowledgeSource): Promise<void> {
        const clean = { ...source, title: requiredText(source.title, 'Source title', 300) };
        if (!['verified', 'user-file', 'external'].includes(clean.kind)
            || !clean.id || !clean.uri || !clean.version || !clean.importedAt) throw new Error('Source provenance is incomplete.');
        await this.mutate(state => {
            const existing = state.sources.find(item => item.id === clean.id && item.version === clean.version);
            if (existing) {
                if (JSON.stringify(existing) !== JSON.stringify(clean)) {
                    throw new Error('A source version is immutable; create a new version instead.');
                }
                return;
            }
            state.sources.push(clean);
        });
    }

    async listSources(): Promise<KnowledgeSource[]> {
        return (await this.read()).sources.map(source => ({ ...source }));
    }

    async importSourceDocument(source: KnowledgeSource, content: string): Promise<void> {
        const clean = { ...source, title: requiredText(source.title, 'Source title', 300) };
        if (clean.kind !== 'user-file' || !clean.id || !clean.uri || !clean.version || !clean.importedAt
            || typeof clean.contentHash !== 'string' || !/^[a-f0-9]{64}$/i.test(clean.contentHash)) {
            throw new Error('The local document source metadata is incomplete.');
        }
        if (typeof content !== 'string' || !content.trim() || content.length > 2_097_152) {
            throw new Error('Choose a non-empty text document smaller than 2 MB.');
        }
        if (clean.version !== `sha256:${clean.contentHash.toLowerCase()}`) throw new Error('The source version does not match its content hash.');
        const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
        const actualHash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
        if (actualHash !== clean.contentHash.toLowerCase()) throw new Error('The imported document changed before it could be indexed. Choose it again.');
        const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').normalize('NFC');
        if (!normalized.trim()) throw new Error('The selected document does not contain readable text.');
        const passages = splitSourceIntoPassages(clean.id, clean.version, normalized);
        if (!this.storage.indexSourcePassages) throw new Error('The local source index is unavailable in this ORCODE build.');
        const existing = (await this.listSources()).find(item => item.id === clean.id && item.version === clean.version);
        if (existing) {
            const existingIdentity = { ...existing, importedAt: '' };
            const newIdentity = { ...clean, importedAt: '' };
            if (JSON.stringify(existingIdentity) !== JSON.stringify(newIdentity)) throw new Error('A source version is immutable; import it as a new version instead.');
        } else {
            await this.saveSource(clean);
        }
        await this.storage.indexSourcePassages(clean, passages);
    }

    async searchKnowledge(query: string, limit = 6): Promise<KnowledgeSearchResult[]> {
        const cleanQuery = requiredText(query, 'Search query', 2000);
        if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw new Error('The source search result limit is invalid.');
        if (!this.storage.searchKnowledge) return [];
        return this.storage.searchKnowledge(cleanQuery, limit);
    }

    async listJourneys(): Promise<LearningJourney[]> {
        return (await this.read()).journeys.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(cloneJourney);
    }

    async getJourneyProgress(journeyId: string): Promise<LearningJourneyStepProgressView[]> {
        const state = await this.read();
        const journey = state.journeys.find(item => item.id === journeyId);
        if (!journey) throw new Error('Journey was not found.');
        const progressByStep = new Map(state.journeyProgress
            .filter(item => item.journeyId === journeyId)
            .map(item => [item.stepId, item]));
        const completed = new Set([...progressByStep.values()]
            .filter(item => item.status === 'completed').map(item => item.stepId));
        return journey.steps.map(step => {
            const saved = progressByStep.get(step.id);
            const incoming = journey.edges.filter(edge => edge.toStepId === step.id);
            const unlocked = incoming.every(edge => completed.has(edge.fromStepId));
            return {
                ...(saved ?? { journeyId, stepId: step.id }),
                status: saved?.pausedAt ? 'paused' : saved?.status ?? (unlocked ? 'ready' : 'locked')
            };
        });
    }

    async startJourneyStep(journeyId: string, stepId: string): Promise<LearningJourneyStepProgress> {
        return this.mutate(state => {
            const journey = state.journeys.find(item => item.id === journeyId);
            if (!journey || journey.status !== 'active') throw new Error('Only an active Journey can be continued.');
            if (!journey.steps.some(step => step.id === stepId)) throw new Error('Journey stage was not found.');
            const saved = state.journeyProgress.find(item => item.journeyId === journeyId && item.stepId === stepId);
            if (saved?.status === 'completed') throw new Error('This Journey stage is already complete.');
            if (saved?.pausedAt) throw new Error('This Journey stage is paused; resume it to continue.');
            if (saved) return { ...saved };
            const completed = new Set(state.journeyProgress
                .filter(item => item.journeyId === journeyId && item.status === 'completed').map(item => item.stepId));
            const incoming = journey.edges.filter(edge => edge.toStepId === stepId);
            if (!incoming.every(edge => completed.has(edge.fromStepId))) {
                throw new Error('Complete the prerequisite Journey stages before starting this one.');
            }
            const now = this.now();
            const progress: LearningJourneyStepProgress = {
                journeyId, stepId, status: 'in-progress', startedAt: now, updatedAt: now
            };
            state.journeyProgress.push(progress);
            journey.updatedAt = now;
            return { ...progress };
        });
    }

    async pauseJourneyStep(journeyId: string, stepId: string): Promise<LearningJourneyStepProgress> {
        return this.mutate(state => {
            const journey = state.journeys.find(item => item.id === journeyId);
            if (!journey || journey.status !== 'active') throw new Error('Only an active Journey can be paused.');
            const progress = state.journeyProgress.find(item => item.journeyId === journeyId && item.stepId === stepId);
            if (!progress || progress.status !== 'in-progress') throw new Error('Only an in-progress stage can be paused.');
            if (progress.pausedAt) throw new Error('This Journey stage is already paused.');
            const now = this.now();
            progress.pausedAt = now;
            progress.updatedAt = now;
            journey.updatedAt = now;
            return { ...progress };
        });
    }

    async resumeJourneyStep(journeyId: string, stepId: string): Promise<LearningJourneyStepProgress> {
        return this.mutate(state => {
            const journey = state.journeys.find(item => item.id === journeyId);
            if (!journey || journey.status !== 'active') throw new Error('Only an active Journey can be resumed.');
            const progress = state.journeyProgress.find(item => item.journeyId === journeyId && item.stepId === stepId);
            if (!progress || progress.status !== 'in-progress' || !progress.pausedAt) {
                throw new Error('Only a paused stage can be resumed.');
            }
            const now = this.now();
            delete progress.pausedAt;
            progress.updatedAt = now;
            journey.updatedAt = now;
            return { ...progress };
        });
    }

    async completeJourneyStep(journeyId: string, stepId: string): Promise<LearningJourneyStepProgress> {
        return this.mutate(state => {
            const journey = state.journeys.find(item => item.id === journeyId);
            if (!journey || journey.status !== 'active') throw new Error('Only an active Journey can be continued.');
            const progress = state.journeyProgress.find(item => item.journeyId === journeyId && item.stepId === stepId);
            if (!progress || progress.status !== 'in-progress' || progress.pausedAt) throw new Error('Start this Journey stage first, or resume it if paused.');
            const step = journey.steps.find(item => item.id === stepId);
            const codingActivities = (step?.activities ?? []).filter(activity => activity.kind === 'code-challenge' || activity.kind === 'project');
            const missingTasks = codingActivities.filter(activity => !state.journeyTaskSubmissions.some(submission =>
                submission.journeyId === journeyId && submission.journeyRevision === journey.revision
                && submission.stepId === stepId && submission.activityId === activity.id));
            if (missingTasks.length) {
                throw new Error(`Submit ${missingTasks.length} coding ${missingTasks.length === 1 ? 'activity' : 'activities'} before completing this stage.`);
            }
            const now = this.now();
            progress.status = 'completed';
            progress.completedAt = now;
            progress.updatedAt = now;
            journey.updatedAt = now;
            if (journey.steps.every(item => item.id === stepId || state.journeyProgress.some(candidate =>
                candidate.journeyId === journeyId && candidate.stepId === item.id && candidate.status === 'completed'))) {
                journey.status = 'completed';
                journey.completedAt = now;
            }
            return { ...progress };
        });
    }

    async recordJourneyTaskRun(attempt: JourneyTaskRunAttempt): Promise<JourneyTaskRunAttempt> {
        return this.mutate(state => {
            const journey = state.journeys.find(item => item.id === attempt?.journeyId);
            if (!journey || journey.status !== 'active' || journey.revision !== attempt.journeyRevision) {
                throw new Error('This task run must belong to the current revision of an active Journey.');
            }
            const step = journey.steps.find(item => item.id === attempt.stepId);
            const activity = step?.activities?.find(item => item.id === attempt.activityId);
            if (!step || !activity || !['code-challenge', 'project'].includes(activity.kind)) {
                throw new Error('The run must belong to an active Journey coding activity.');
            }
            const progress = state.journeyProgress.find(item => item.journeyId === journey.id && item.stepId === step.id);
            if (!progress || progress.status !== 'in-progress' || progress.pausedAt) {
                throw new Error('Resume this Journey stage before saving a task run.');
            }
            if (state.journeyTaskRuns.some(item => item.id === attempt.id)) throw new Error('This task run has already been recorded.');
            const stored: JourneyTaskRunAttempt = {
                ...attempt,
                sourceFiles: attempt.sourceFiles.map(file => ({ ...file }))
            };
            state.journeyTaskRuns.push(stored);
            journey.updatedAt = stored.finishedAt;
            return { ...stored, sourceFiles: stored.sourceFiles.map(file => ({ ...file })) };
        });
    }

    async submitJourneyTask(
        reference: JourneyActivityReference,
        runAttemptId: string,
        acknowledgedCriteria: string[],
        learnerNote = ''
    ): Promise<JourneyTaskSubmission> {
        return this.mutate(state => {
            const journey = state.journeys.find(item => item.id === reference?.journeyId);
            if (!journey || journey.status !== 'active' || journey.revision !== reference.journeyRevision) {
                throw new Error('Submit work against the current revision of an active Journey.');
            }
            const step = journey.steps.find(item => item.id === reference.stepId);
            const activity = step?.activities?.find(item => item.id === reference.activityId);
            if (!activity || !['code-challenge', 'project'].includes(activity.kind)) {
                throw new Error('This Journey activity is not a coding task.');
            }
            const progress = state.journeyProgress.find(item => item.journeyId === journey.id && item.stepId === reference.stepId);
            if (!progress || progress.status !== 'in-progress' || progress.pausedAt) {
                throw new Error('Resume this Journey stage before submitting its task.');
            }
            const attempt = state.journeyTaskRuns.find(item => item.id === runAttemptId);
            if (!attempt || attempt.outcome !== 'succeeded'
                || attempt.journeyId !== reference.journeyId || attempt.journeyRevision !== reference.journeyRevision
                || attempt.stepId !== reference.stepId || attempt.activityId !== reference.activityId) {
                throw new Error('Run this exact task successfully before submitting it.');
            }
            if (!Array.isArray(acknowledgedCriteria)
                || JSON.stringify(acknowledgedCriteria) !== JSON.stringify(activity.successCriteria)) {
                throw new Error('Review and acknowledge every task success criterion before submitting.');
            }
            const cleanNote = learnerNote.trim();
            if (cleanNote.length > 2000) throw new Error('The learner note must be 2,000 characters or fewer.');
            if (state.journeyTaskSubmissions.some(item => item.runAttemptId === runAttemptId)) {
                throw new Error('This successful run has already been submitted. Run the task again to create a new submission.');
            }
            const submission: JourneyTaskSubmission = {
                id: this.makeId(),
                ...reference,
                runAttemptId,
                entryPath: attempt.entryPath,
                sourceFiles: attempt.sourceFiles.map(file => ({ ...file })),
                sourceHash: attempt.sourceHash,
                acknowledgedCriteria: [...acknowledgedCriteria],
                ...(cleanNote ? { learnerNote: cleanNote } : {}),
                submittedAt: this.now()
            };
            state.journeyTaskSubmissions.push(submission);
            journey.updatedAt = submission.submittedAt;
            return {
                ...submission,
                sourceFiles: submission.sourceFiles.map(file => ({ ...file })),
                acknowledgedCriteria: [...submission.acknowledgedCriteria]
            };
        });
    }

    async getJourneyTaskEvidence(reference: JourneyActivityReference): Promise<JourneyTaskEvidence> {
        await this.resolveJourneyActivity(reference);
        const state = await this.read();
        const matches = (item: JourneyActivityReference): boolean => item.journeyId === reference.journeyId
            && item.journeyRevision === reference.journeyRevision && item.stepId === reference.stepId && item.activityId === reference.activityId;
        return {
            runs: state.journeyTaskRuns.filter(matches).map(item => ({ ...item, sourceFiles: item.sourceFiles.map(file => ({ ...file })) })),
            submissions: state.journeyTaskSubmissions.filter(matches).map(item => ({
                ...item,
                sourceFiles: item.sourceFiles.map(file => ({ ...file })),
                acknowledgedCriteria: [...item.acknowledgedCriteria]
            }))
        };
    }

    async listJourneyTaskEvidence(journeyId: string): Promise<JourneyActivityTaskEvidence[]> {
        const state = await this.read();
        const journey = state.journeys.find(item => item.id === journeyId);
        if (!journey) throw new Error('Journey was not found.');
        const references = journey.steps.flatMap(step => (step.activities ?? [])
            .filter(activity => activity.kind === 'code-challenge' || activity.kind === 'project')
            .map(activity => ({ journeyId, journeyRevision: journey.revision, stepId: step.id, activityId: activity.id })));
        return references.map(reference => {
            const matches = (item: JourneyActivityReference): boolean => item.journeyId === reference.journeyId
                && item.journeyRevision === reference.journeyRevision && item.stepId === reference.stepId && item.activityId === reference.activityId;
            return {
                ...reference,
                runs: state.journeyTaskRuns.filter(matches).map(item => ({ ...item, sourceFiles: item.sourceFiles.map(file => ({ ...file })) })),
                submissions: state.journeyTaskSubmissions.filter(matches).map(item => ({
                    ...item,
                    sourceFiles: item.sourceFiles.map(file => ({ ...file })),
                    acknowledgedCriteria: [...item.acknowledgedCriteria]
                }))
            };
        });
    }

    async listJourneyPlanningSessions(): Promise<JourneyPlanningSession[]> {
        return (await this.read()).planningSessions.slice()
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            .map(clonePlanningSession);
    }

    async getJourneyPlanningSession(sessionId: string): Promise<JourneyPlanningSession | undefined> {
        const session = (await this.read()).planningSessions.find(item => item.id === sessionId);
        return session ? clonePlanningSession(session) : undefined;
    }

    async getActiveJourneyPlanningSession(conversationId: string): Promise<JourneyPlanningSession | undefined> {
        const session = (await this.read()).planningSessions.find(item =>
            item.conversationId === conversationId && ['clarifying', 'ready', 'draft-ready'].includes(item.status));
        return session ? clonePlanningSession(session) : undefined;
    }

    async startJourneyPlanning(conversationId: string, topic: string, desiredOutcome: string): Promise<JourneyPlanningSession> {
        const cleanTopic = requiredText(topic, 'Journey topic', 300);
        const cleanOutcome = requiredText(desiredOutcome, 'Desired learning outcome', 2000);
        return this.mutate(state => {
            if (!state.conversations.some(item => item.id === conversationId)) {
                throw new Error('The planning conversation was not found.');
            }
            const existing = state.planningSessions.find(item =>
                item.conversationId === conversationId && ['clarifying', 'ready'].includes(item.status));
            if (existing) return clonePlanningSession(existing);
            const createdAt = this.now();
            const session: JourneyPlanningSession = {
                id: this.makeId(),
                conversationId,
                status: 'clarifying',
                topic: cleanTopic,
                desiredOutcome: cleanOutcome,
                profile: {},
                questions: [],
                assumptions: [],
                createdAt,
                updatedAt: createdAt
            };
            state.planningSessions.push(session);
            return clonePlanningSession(session);
        });
    }

    async addJourneyPlanningQuestion(sessionId: string, question: string, purpose?: string, options?: string[]): Promise<JourneyPlanningQuestion> {
        const cleanQuestion = requiredText(question, 'Clarification question', 1000);
        const cleanPurpose = purpose === undefined ? undefined : requiredText(purpose, 'Question purpose', 300);
        const cleanOptions = options?.map((option, index) => requiredText(option, `Clarification option ${index + 1}`, 200));
        if (cleanOptions && (cleanOptions.length < 2 || cleanOptions.length > 6)) throw new Error('Journey clarification options must contain 2 to 6 choices.');
        return this.mutate(state => {
            const session = state.planningSessions.find(item => item.id === sessionId);
            if (!session || session.status !== 'clarifying') throw new Error('This planning session is not accepting questions.');
            const item: JourneyPlanningQuestion = {
                id: this.makeId(),
                question: cleanQuestion,
                ...(cleanPurpose ? { purpose: cleanPurpose } : {}),
                ...(cleanOptions ? { options: cleanOptions } : {}),
                skipped: false,
                askedAt: this.now()
            };
            session.questions.push(item);
            session.updatedAt = item.askedAt;
            return { ...item };
        });
    }

    async answerJourneyPlanningQuestion(sessionId: string, questionId: string, answer?: string): Promise<void> {
        const cleanAnswer = answer === undefined ? undefined : requiredText(answer, 'Clarification answer', 2000);
        await this.mutate(state => {
            const session = state.planningSessions.find(item => item.id === sessionId);
            if (!session || session.status !== 'clarifying') throw new Error('This planning session is not accepting answers.');
            const question = session.questions.find(item => item.id === questionId);
            if (!question) throw new Error('The planning question was not found.');
            if (question.answeredAt || question.skipped) throw new Error('This planning question has already been resolved.');
            question.answer = cleanAnswer;
            question.skipped = cleanAnswer === undefined;
            question.answeredAt = this.now();
            session.updatedAt = question.answeredAt;
        });
    }

    async updateJourneyLearnerProfile(sessionId: string, profile: Partial<JourneyLearnerProfile>): Promise<JourneyPlanningSession> {
        return this.mutate(state => {
            const session = state.planningSessions.find(item => item.id === sessionId);
            if (!session || session.status !== 'clarifying') throw new Error('This planning session is not accepting learner preferences.');
            session.profile = { ...session.profile, ...profile };
            session.updatedAt = this.now();
            return clonePlanningSession(session);
        });
    }

    async updateJourneyPlanningAssumptions(sessionId: string, assumptions: string[]): Promise<JourneyPlanningSession> {
        if (!Array.isArray(assumptions) || assumptions.length > 8) throw new Error('Journey planning assumptions are invalid.');
        const cleanAssumptions = assumptions.map(item => requiredText(item, 'Planning assumption', 500));
        return this.mutate(state => {
            const session = state.planningSessions.find(item => item.id === sessionId);
            if (!session || session.status !== 'clarifying') throw new Error('This planning session is not accepting assumptions.');
            session.assumptions = [...new Set(cleanAssumptions)];
            session.updatedAt = this.now();
            return clonePlanningSession(session);
        });
    }

    async markJourneyPlanningReady(sessionId: string, assumptions: string[] = []): Promise<JourneyPlanningSession> {
        if (!Array.isArray(assumptions) || !assumptions.every(item => typeof item === 'string' && item.trim() && item.length <= 500)) {
            throw new Error('Journey planning assumptions are invalid.');
        }
        return this.mutate(state => {
            const session = state.planningSessions.find(item => item.id === sessionId);
            if (!session || session.status !== 'clarifying') throw new Error('This planning session cannot be completed.');
            if (session.questions.some(item => !item.answeredAt)) {
                throw new Error('Resolve or skip each clarification before drafting the Journey.');
            }
            session.status = 'ready';
            session.assumptions = assumptions.map(item => item.trim());
            session.updatedAt = this.now();
            return clonePlanningSession(session);
        });
    }

    async cancelJourneyPlanning(sessionId: string): Promise<void> {
        await this.mutate(state => {
            const session = state.planningSessions.find(item => item.id === sessionId);
            if (!session || ['draft-ready', 'accepted', 'cancelled'].includes(session.status)) {
                throw new Error('This planning session cannot be cancelled.');
            }
            session.status = 'cancelled';
            session.updatedAt = this.now();
        });
    }

    async createJourneyDraft(draft: JourneyDraft): Promise<LearningJourney> {
        return this.mutate(state => {
            if (draft.sourceConversationId && !state.conversations.some(item => item.id === draft.sourceConversationId)) {
                throw new Error('Journey source conversation was not found.');
            }
            const planningSession = draft.planningSessionId
                ? state.planningSessions.find(item => item.id === draft.planningSessionId)
                : undefined;
            if (draft.planningSessionId && (!planningSession || planningSession.status !== 'ready')) {
                throw new Error('The Journey planning session is not ready for a draft.');
            }
            if (planningSession && (draft.sourceConversationId !== planningSession.conversationId || !draft.targetMastery)) {
                throw new Error('The mastery Journey must retain its planning conversation and target level.');
            }
            const content = prepareJourneyContent(state, draft, this.makeId);
            const createdAt = this.now();
            const journey: LearningJourney = {
                id: this.makeId(), ...content, status: 'draft', revision: 1,
                createdAt, updatedAt: createdAt, sourceConversationId: draft.sourceConversationId,
                planningSessionId: draft.planningSessionId,
            };
            state.journeys.push(journey);
            if (planningSession) {
                planningSession.status = 'draft-ready';
                planningSession.journeyId = journey.id;
                planningSession.updatedAt = createdAt;
            }
            return cloneJourney(journey);
        });
    }

    async listJourneyRevisionHistory(journeyId: string): Promise<LearningJourneyRevisionRecord[]> {
        const state = await this.read();
        if (!state.journeys.some(item => item.id === journeyId)) throw new Error('Journey was not found.');
        return state.journeyRevisions.filter(item => item.journeyId === journeyId)
            .slice().sort((a, b) => b.revision - a.revision)
            .map(item => ({ ...item, snapshot: cloneJourney(item.snapshot) }));
    }

    async resolveJourneyActivity(reference: JourneyActivityReference): Promise<ResolvedJourneyActivity> {
        if (!reference || typeof reference.journeyId !== 'string' || !reference.journeyId
            || !Number.isInteger(reference.journeyRevision) || reference.journeyRevision < 1
            || typeof reference.stepId !== 'string' || !reference.stepId
            || typeof reference.activityId !== 'string' || !reference.activityId) {
            throw new Error('The Journey activity reference is invalid.');
        }
        const state = await this.read();
        const journey = state.journeys.find(item => item.id === reference.journeyId);
        if (!journey) throw new Error('Journey was not found.');
        const version = journey.revision === reference.journeyRevision
            ? journey
            : state.journeyRevisions.find(item => item.journeyId === journey.id && item.revision === reference.journeyRevision)?.snapshot;
        if (!version) throw new Error('The requested Journey revision is unavailable.');
        const step = version.steps.find(item => item.id === reference.stepId);
        if (!step) throw new Error('The requested Journey stage is unavailable in this revision.');
        const activity = step.activities?.find(item => item.id === reference.activityId);
        if (!activity) throw new Error('The requested activity is unavailable in this Journey revision.');
        return {
            ...reference,
            journeyTitle: version.title,
            stepTitle: step.title,
            stepObjective: step.objective,
            ...(step.explanation === undefined ? {} : { stepExplanation: step.explanation }),
            sourceCitations: step.sourceCitations.map(cloneCitation),
            activity: {
                ...activity,
                successCriteria: [...activity.successCriteria],
                ...(activity.codeExercise ? { codeExercise: {
                    ...activity.codeExercise,
                    ...(activity.codeExercise.workedExample ? { workedExample: {
                        ...activity.codeExercise.workedExample,
                        walkthrough: [...activity.codeExercise.workedExample.walkthrough]
                    } } : {}),
                    ...(activity.codeExercise.hints ? { hints: [...activity.codeExercise.hints] } : {})
                } } : {})
            }
        };
    }

    async reviseJourney(journeyId: string, draft: JourneyDraft): Promise<LearningJourney> {
        return this.mutate(state => {
            const journey = state.journeys.find(item => item.id === journeyId);
            if (!journey) throw new Error('Journey was not found.');
            if (journey.status !== 'draft') throw new Error('Only a draft Journey can be edited. Create a branch to explore changes to an active Journey.');
            if (draft.sourceConversationId !== journey.sourceConversationId || draft.planningSessionId !== journey.planningSessionId) {
                throw new Error('A Journey revision must retain its source conversation and planning session.');
            }
            if (draft.sourceConversationId && !state.conversations.some(item => item.id === draft.sourceConversationId)) {
                throw new Error('Journey source conversation was not found.');
            }
            const planningSession = journey.planningSessionId
                ? state.planningSessions.find(item => item.id === journey.planningSessionId)
                : undefined;
            if (journey.planningSessionId && (!planningSession || planningSession.status !== 'draft-ready')) {
                throw new Error('The Journey planning session is no longer editable.');
            }
            if (planningSession && (draft.sourceConversationId !== planningSession.conversationId || !draft.targetMastery)) {
                throw new Error('The mastery Journey must retain its planning conversation and target level.');
            }
            const content = prepareJourneyContent(state, draft, this.makeId);
            const savedAt = this.now();
            if (state.journeyRevisions.some(item => item.journeyId === journeyId && item.revision === journey.revision)) {
                throw new Error('This Journey revision has already been saved to history.');
            }
            state.journeyRevisions.push({
                journeyId,
                revision: journey.revision,
                savedAt,
                snapshot: cloneJourney(journey)
            });
            Object.assign(journey, content, { revision: journey.revision + 1, updatedAt: savedAt });
            return cloneJourney(journey);
        });
    }

    async restoreJourneyRevision(journeyId: string, revision: number): Promise<LearningJourney> {
        const state = await this.read();
        const snapshot = state.journeyRevisions.find(item => item.journeyId === journeyId && item.revision === revision)?.snapshot;
        if (!snapshot) throw new Error('Journey revision was not found.');
        return this.reviseJourney(journeyId, {
            title: snapshot.title,
            objective: snapshot.objective,
            sourceConversationId: snapshot.sourceConversationId,
            planningSessionId: snapshot.planningSessionId,
            targetMastery: snapshot.targetMastery,
            estimatedHours: snapshot.estimatedHours,
            outcomes: snapshot.outcomes,
            steps: snapshot.steps.map(step => ({ ...step })),
            edges: snapshot.edges.map(edge => ({ ...edge }))
        });
    }

    async acceptJourney(journeyId: string): Promise<LearningJourney> {
        return this.mutate(state => {
            const journey = state.journeys.find(item => item.id === journeyId);
            if (!journey) throw new Error('Journey was not found.');
            if (journey.status !== 'draft') throw new Error('Only a draft Journey can be accepted.');
            journey.status = 'active';
            journey.acceptedAt = this.now();
            journey.updatedAt = journey.acceptedAt;
            const planningSession = journey.planningSessionId
                ? state.planningSessions.find(item => item.id === journey.planningSessionId)
                : undefined;
            if (planningSession) {
                planningSession.status = 'accepted';
                planningSession.updatedAt = journey.acceptedAt;
            }
            return cloneJourney(journey);
        });
    }

    async branchJourney(journeyId: string, title: string): Promise<LearningJourney> {
        const cleanTitle = requiredText(title, 'Branch title', 200);
        return this.mutate(state => {
            const parent = state.journeys.find(item => item.id === journeyId);
            if (!parent) throw new Error('Journey was not found.');
            const stepIds = new Map(parent.steps.map(step => [step.id, this.makeId()]));
            const createdAt = this.now();
            const branch: LearningJourney = {
                ...cloneJourney(parent),
                id: this.makeId(),
                title: cleanTitle,
                status: 'draft',
                revision: parent.revision + 1,
                createdAt,
                updatedAt: createdAt,
                acceptedAt: undefined,
                completedAt: undefined,
                parentJourneyId: parent.id,
                steps: parent.steps.map(step => ({ ...step, id: stepIds.get(step.id)!, sourceCitations: step.sourceCitations.map(cloneCitation) })),
                edges: parent.edges.map(edge => ({
                    ...edge,
                    fromStepId: stepIds.get(edge.fromStepId)!,
                    toStepId: stepIds.get(edge.toStepId)!
                }))
            };
            state.journeys.push(branch);
            return cloneJourney(branch);
        });
    }

    private async read(): Promise<OrcodeCoreState> {
        if (this.state) return this.state;
        this.loading ??= (async () => {
            const current = await this.storage.getData<unknown>(CORE_STATE_KEY);
            if (current !== undefined) {
                this.state = cloneState(assertOrcodeCoreState(current));
                if ((current as { schemaVersion?: unknown })?.schemaVersion !== 3) {
                    await this.storage.setData(CORE_STATE_KEY, this.state);
                }
                return this.state;
            }
            const source = await this.storage.getData<unknown>(LEGACY_CORE_STATE_KEY);
            const migrated = cloneState(assertOrcodeCoreState(source ?? emptyOrcodeCoreState()));
            if (source !== undefined) await this.storage.setData(CORE_STATE_KEY, migrated);
            this.state = migrated;
            return migrated;
        })();
        try {
            return await this.loading;
        } catch (error) {
            this.loading = undefined;
            throw error;
        }
    }

    private mutate<T>(operation: (draft: OrcodeCoreState) => T): Promise<T> {
        const result = this.pending.then(async () => {
            const draft = cloneState(await this.read());
            const value = operation(draft);
            assertOrcodeCoreState(draft);
            await this.storage.setData(CORE_STATE_KEY, draft);
            this.state = draft;
            return value;
        });
        this.pending = result.catch(() => undefined);
        return result;
    }
}
