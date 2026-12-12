import {
    JourneyActivityKind,
    JourneyCodeExercise,
    JourneyLearnerProfile,
    JourneyTargetLevel,
    JourneyStepKind,
    OrcodeCoreRepository,
    LearningJourney
} from './orcode-core';
import { LocalModelPort } from './orcode-local-model-contract';

export type ConversationTurnResult =
    | { kind: 'chat' }
    | { kind: 'clarification'; planningSessionId: string }
    | { kind: 'journey-draft'; journeyId: string }
    | { kind: 'journey-accepted'; journeyId: string };

interface JourneyPlanningControl {
    topic: string;
    desiredOutcome: string;
    summary: string;
    profile: JourneyLearnerProfile;
    assumptions: string[];
    restartCurrent?: boolean;
    action: 'clarify' | 'outline' | 'draft';
    question?: { text: string; purpose?: string; options?: string[] };
    plan?: {
        title: string;
        objective: string;
        targetMastery: JourneyTargetLevel;
        estimatedHours: number;
        outcomes: string[];
        steps: Array<{
            title: string;
            objective: string;
            kind: JourneyStepKind;
            explanation: string;
            prerequisites: string[];
            masteryCriteria: string[];
            estimatedMinutes: number;
            sourceRefs: number[];
            activities: Array<{
                kind: JourneyActivityKind;
                title: string;
                instructions: string;
                successCriteria: string[];
                estimatedMinutes: number;
                codeExercise?: JourneyCodeExercise;
            }>;
        }>;
        edges: Array<{ from: number; to: number; label?: string }>;
    };
    outline?: JourneyPlanOutline;
}

interface JourneyPlanOutline {
    title: string;
    objective: string;
    targetMastery: JourneyTargetLevel;
    estimatedHours: number;
    outcomes: string[];
    steps: Array<{
        title: string;
        objective: string;
        kind: JourneyStepKind;
        prerequisites: string[];
        masteryCriteria: string[];
        estimatedMinutes: number;
        sourceRefs: number[];
    }>;
    edges: Array<{ from: number; to: number; label?: string }>;
}

const JOURNEY_PLANNING_SYSTEM = [
    'You are ORCODE, an on-device learning companion. Respond in the learner\'s language.',
    'For ordinary questions, give a helpful normal answer in plain text. Do not output JSON unless the learner is clearly asking to create or substantially redesign a complete learning Journey. Recognize common spellings such as "journy", "jurney", and "جورني" as Journey requests.',
    'For a Journey request, help the learner shape a personalized mastery path. Clarify scope (the whole tool or a particular capability), desired result, current experience, pace, and learning approach only when those details materially change the plan and are not already clear. Ask at most one important clarification question per turn and no more than four in total. If the learner says to choose, proceed using clearly stated assumptions. Once ready, return a compact curriculum outline using action="outline"; ORCODE will create lesson content and practice in separate bounded generation passes.',
    'For Journey planning, output ONLY one valid JSON object using the contract below. Do not wrap it in markdown.',
    'Shared shape: {"orcodeControl":"journey","action":"clarify|outline","restartCurrent":false,"topic":"...","desiredOutcome":"...","summary":"...","profile":{"priorExperience":"new|basic|intermediate|advanced","targetLevel":"orientation|practical|independent|deep-mastery","weeklyMinutes":120,"preferredApproach":"examples|projects|balanced|reading"},"assumptions":["..."]}. Include only known profile fields. Set restartCurrent=true only when the learner clearly abandons the current Journey goal and asks for a different one.',
    'Clarify shape adds "question":{"text":"one focused question","purpose":"why it changes the plan","options":["short selectable answer 1","short selectable answer 2","short selectable answer 3"]}. Provide 2 to 6 concise, mutually distinct options in the learner\'s language. These options are shown as buttons and selected answers are sent automatically. The learner can still type a different answer.',
    'Outline shape adds "plan":{"title":"...","objective":"...","targetMastery":"orientation|practical|independent|deep-mastery","estimatedHours":8,"outcomes":["measurable result"],"steps":[{"title":"...","objective":"...","kind":"concept|practice|project|reflection","prerequisites":[],"masteryCriteria":["observable evidence"],"estimatedMinutes":40,"sourceRefs":["S1"]}],"edges":[{"from":1,"to":2,"label":"..."}]}. Do not include lesson explanations or activities in this pass.',
    'Prerequisites are optional. Use only knowledge genuinely required before a stage; each item must be a short non-empty string of at most 300 characters. Use an empty array when a stage has none.',
    'Create only the compact curriculum outline in this call. Use 5 or 6 logically ordered stages by default; use 7 or 8 for broad topics and 9 to 12 for comprehensive mastery when asked. Make objectives cumulative, include recall checkpoints and a practical capstone where appropriate, and keep every mastery criterion observable. Never exceed 12 stages. Do not generate explanations, activities, code, or markdown in this pass. Edge indices are 1-based and must form a directed acyclic graph.',
    'When local source passages are provided in the system context, use only their supported facts and attach optional sourceRefs to each Journey stage that relies on them. sourceRefs must contain only the exact available marker names such as "S1"; do not invent markers. If sources are not relevant, leave sourceRefs empty.',
    'If the learner requests code help while planning, explain or scaffold it as an activity. Never claim that code execution or assessment is available unless a real connected tool did it.',
    'Current planning state is supplied in a separate system message. Treat saved answers and preferences as authoritative; do not ask them again. If an unanswered clarification exists, the next learner message may be an answer/skip or an unrelated side question: use a Journey JSON action only for an answer/skip or a clear request to proceed, and answer a side question as ordinary text without resolving the pending question. If the learner clearly abandons the current topic for a different Journey, set restartCurrent=true so ORCODE closes the old planning session and starts a new one without reusing its answers.'
].join('\n');

const enumValues = {
    experience: ['new', 'basic', 'intermediate', 'advanced'],
    mastery: ['orientation', 'practical', 'independent', 'deep-mastery'],
    approach: ['examples', 'projects', 'balanced', 'reading'],
    step: ['concept', 'practice', 'project', 'reflection'],
    activity: ['lesson', 'guided-practice', 'code-challenge', 'project', 'reflection', 'checkpoint']
} as const;

function cleanText(value: unknown, label: string, max: number): string {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(`${label} is missing or too long.`);
    return value.trim();
}

function cleanTextList(value: unknown, label: string, maxItems: number, itemMax: number, allowEmpty = false): string[] {
    if (!Array.isArray(value) || value.length > maxItems || (!allowEmpty && value.length === 0)) throw new Error(`${label} is invalid.`);
    return value.map((item, index) => cleanText(item, `${label} ${index + 1}`, itemMax));
}

function cleanOptionalTextList(value: unknown, maxItems: number, itemMax: number): string[] {
    if (!Array.isArray(value)) return [];
    return value
        .slice(0, maxItems)
        .filter((item): item is string => typeof item === 'string')
        .map(item => item.trim())
        .filter(item => item.length > 0 && item.length <= itemMax);
}

function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
    return typeof value === 'string' && values.includes(value as T);
}

function parseModelObject(raw: string, label: string): Record<string, unknown> {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
    const jsonText = fenced ?? raw.match(/\{[\s\S]*\}/)?.[0];
    if (!jsonText) throw new Error(`The model returned no ${label} JSON. Your message is saved; retry to continue.`);
    try {
        const value: unknown = JSON.parse(jsonText);
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
        return value as Record<string, unknown>;
    } catch {
        throw new Error(`The model returned an incomplete ${label}. Your message is saved; retry to continue or choose another model.`);
    }
}

function parsePlanningProfile(value: unknown): JourneyLearnerProfile {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('The Journey learner profile is invalid.');
    const input = value as Record<string, unknown>;
    const profile: JourneyLearnerProfile = {};
    if (input.priorExperience !== undefined) {
        if (!isOneOf(input.priorExperience, enumValues.experience)) throw new Error('The learner experience level is invalid.');
        profile.priorExperience = input.priorExperience;
    }
    if (input.targetLevel !== undefined) {
        if (!isOneOf(input.targetLevel, enumValues.mastery)) throw new Error('The learner target level is invalid.');
        profile.targetLevel = input.targetLevel;
    }
    if (input.weeklyMinutes !== undefined) {
        if (!Number.isInteger(input.weeklyMinutes) || Number(input.weeklyMinutes) < 1 || Number(input.weeklyMinutes) > 10080) throw new Error('The weekly time budget is invalid.');
        profile.weeklyMinutes = Number(input.weeklyMinutes);
    }
    if (input.preferredApproach !== undefined) {
        if (!isOneOf(input.preferredApproach, enumValues.approach)) throw new Error('The learner preferred approach is invalid.');
        profile.preferredApproach = input.preferredApproach;
    }
    return profile;
}

function parseJourneyControl(raw: string, sourceCount = 0): JourneyPlanningControl | undefined {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
    const jsonText = fenced ?? raw.match(/\{[\s\S]*\}/)?.[0];
    if (!jsonText || !/"orcodeControl"\s*:\s*"journey"/.test(jsonText)) return undefined;
    let value: unknown;
    try { value = JSON.parse(jsonText); }
    catch { throw new Error('The model stopped before returning valid Journey JSON. Your message is saved; retry, shorten the Journey request, or choose another model with a larger output limit.'); }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('The model returned an invalid Journey response.');
    const input = value as Record<string, unknown>;
    if (input.orcodeControl !== 'journey' || (input.action !== 'clarify' && input.action !== 'outline' && input.action !== 'draft')) throw new Error('The model returned an unsupported Journey action.');
    const assumptions = cleanTextList(input.assumptions ?? [], 'Planning assumptions', 8, 500, true);
    const profile = parsePlanningProfile(input.profile ?? {});
    const control: JourneyPlanningControl = {
        action: input.action,
        topic: cleanText(input.topic, 'Journey topic', 300),
        desiredOutcome: cleanText(input.desiredOutcome, 'Journey outcome', 2000),
        summary: cleanText(input.summary, 'Journey summary', 1800),
        assumptions,
        profile
    };
    if (input.restartCurrent !== undefined) {
        if (typeof input.restartCurrent !== 'boolean') throw new Error('The Journey restart instruction is invalid.');
        control.restartCurrent = input.restartCurrent;
    }
    if (input.action === 'clarify') {
        if (!input.question || typeof input.question !== 'object' || Array.isArray(input.question)) throw new Error('The model did not provide a clarification question.');
        const question = input.question as Record<string, unknown>;
        control.question = {
            text: cleanText(question.text, 'Clarification question', 1000),
            ...(question.purpose === undefined ? {} : { purpose: cleanText(question.purpose, 'Question purpose', 300) }),
            ...(question.options === undefined ? {} : { options: cleanTextList(question.options, 'Clarification options', 6, 200) })
        };
        return control;
    }

    if (input.action === 'outline') {
        if (!input.plan || typeof input.plan !== 'object' || Array.isArray(input.plan)) throw new Error('The model did not provide a Journey outline.');
        const plan = input.plan as Record<string, unknown>;
        if (!isOneOf(plan.targetMastery, enumValues.mastery)) throw new Error('The Journey target level is invalid.');
        if (typeof plan.estimatedHours !== 'number' || !Number.isFinite(plan.estimatedHours) || plan.estimatedHours <= 0 || plan.estimatedHours > 10000) throw new Error('The Journey time estimate is invalid.');
        if (!Array.isArray(plan.steps) || plan.steps.length < 3 || plan.steps.length > 12) throw new Error('A mastery Journey must contain 3 to 12 stages.');
        const steps = plan.steps.map((entry, index) => {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Journey stage ${index + 1} is invalid.`);
            const step = entry as Record<string, unknown>;
            if (!isOneOf(step.kind, enumValues.step)) throw new Error(`Journey stage ${index + 1} type is invalid.`);
            if (typeof step.estimatedMinutes !== 'number' || !Number.isInteger(step.estimatedMinutes) || step.estimatedMinutes < 1 || step.estimatedMinutes > 100000) throw new Error(`Journey stage ${index + 1} time estimate is invalid.`);
            const sourceRefs = step.sourceRefs === undefined ? [] : (() => {
                if (!Array.isArray(step.sourceRefs) || step.sourceRefs.length > sourceCount) throw new Error(`Journey stage ${index + 1} source references are invalid.`);
                return step.sourceRefs.map(reference => {
                    if (typeof reference !== 'string' || !/^S[1-9]\d*$/.test(reference)) throw new Error(`Journey stage ${index + 1} source references are invalid.`);
                    const sourceIndex = Number(reference.slice(1));
                    if (sourceIndex > sourceCount) throw new Error(`Journey stage ${index + 1} refers to a missing source passage.`);
                    return sourceIndex;
                });
            })();
            if (new Set(sourceRefs).size !== sourceRefs.length) throw new Error(`Journey stage ${index + 1} source references must be unique.`);
            return {
                title: cleanText(step.title, `Journey stage ${index + 1} title`, 200),
                objective: cleanText(step.objective, `Journey stage ${index + 1} objective`, 2000),
                kind: step.kind,
                prerequisites: cleanOptionalTextList(step.prerequisites, 12, 300),
                masteryCriteria: cleanTextList(step.masteryCriteria, 'Stage mastery criteria', 12, 500),
                estimatedMinutes: step.estimatedMinutes,
                sourceRefs
            };
        });
        const edges = plan.edges === undefined ? [] : (() => {
            if (!Array.isArray(plan.edges) || plan.edges.length > 32) throw new Error('Journey stage connections are invalid.');
            return plan.edges.map((entry, index) => {
                if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Journey connection ${index + 1} is invalid.`);
                const edge = entry as Record<string, unknown>;
                if (!Number.isInteger(edge.from) || !Number.isInteger(edge.to) || Number(edge.from) < 1 || Number(edge.to) < 1 || Number(edge.from) > steps.length || Number(edge.to) > steps.length) throw new Error(`Journey connection ${index + 1} points to a missing stage.`);
                if (edge.label !== undefined && typeof edge.label !== 'string') throw new Error(`Journey connection ${index + 1} label is invalid.`);
                return { from: Number(edge.from), to: Number(edge.to), ...(typeof edge.label === 'string' && edge.label.trim() ? { label: edge.label.trim().slice(0, 120) } : {}) };
            });
        })();
        control.outline = {
            title: cleanText(plan.title, 'Journey title', 200),
            objective: cleanText(plan.objective, 'Journey objective', 2000),
            targetMastery: plan.targetMastery,
            estimatedHours: plan.estimatedHours,
            outcomes: cleanTextList(plan.outcomes, 'Journey outcomes', 12, 500),
            steps,
            edges
        };
        return control;
    }

    if (!input.plan || typeof input.plan !== 'object' || Array.isArray(input.plan)) throw new Error('The model did not provide a complete Journey draft.');
    const plan = input.plan as Record<string, unknown>;
    if (!isOneOf(plan.targetMastery, enumValues.mastery)) throw new Error('The Journey target level is invalid.');
    if (typeof plan.estimatedHours !== 'number' || !Number.isFinite(plan.estimatedHours) || plan.estimatedHours <= 0 || plan.estimatedHours > 10000) throw new Error('The Journey time estimate is invalid.');
    if (!Array.isArray(plan.steps) || plan.steps.length < 3 || plan.steps.length > 12) throw new Error('A mastery Journey must contain 3 to 12 stages.');
    const steps = plan.steps.map((entry, index) => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Journey stage ${index + 1} is invalid.`);
        const step = entry as Record<string, unknown>;
        if (!isOneOf(step.kind, enumValues.step)) throw new Error(`Journey stage ${index + 1} type is invalid.`);
        if (typeof step.estimatedMinutes !== 'number' || !Number.isInteger(step.estimatedMinutes) || step.estimatedMinutes < 1 || step.estimatedMinutes > 100000) throw new Error(`Journey stage ${index + 1} time estimate is invalid.`);
        if (!Array.isArray(step.activities) || step.activities.length < 1 || step.activities.length > 10) throw new Error(`Journey stage ${index + 1} needs a valid activity.`);
        const sourceRefs = step.sourceRefs === undefined ? [] : (() => {
            if (!Array.isArray(step.sourceRefs) || step.sourceRefs.length > sourceCount) throw new Error(`Journey stage ${index + 1} source references are invalid.`);
            const refs = step.sourceRefs.map(reference => {
                if (typeof reference !== 'string' || !/^S[1-9]\d*$/.test(reference)) throw new Error(`Journey stage ${index + 1} source references are invalid.`);
                const sourceIndex = Number(reference.slice(1));
                if (sourceIndex > sourceCount) throw new Error(`Journey stage ${index + 1} refers to a missing source passage.`);
                return sourceIndex;
            });
            if (new Set(refs).size !== refs.length) throw new Error(`Journey stage ${index + 1} source references must be unique.`);
            return refs;
        })();
        const activities = step.activities.map((activityValue, activityIndex) => {
            if (!activityValue || typeof activityValue !== 'object' || Array.isArray(activityValue)) throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} is invalid.`);
            const activity = activityValue as Record<string, unknown>;
            if (!isOneOf(activity.kind, enumValues.activity)) throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} type is invalid.`);
            if (typeof activity.estimatedMinutes !== 'number' || !Number.isInteger(activity.estimatedMinutes) || activity.estimatedMinutes < 1 || activity.estimatedMinutes > 100000) throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} time estimate is invalid.`);
            let codeExercise: JourneyCodeExercise | undefined;
            if (activity.codeExercise !== undefined) {
                if (!activity.codeExercise || typeof activity.codeExercise !== 'object' || Array.isArray(activity.codeExercise)) throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} code exercise is invalid.`);
                const exercise = activity.codeExercise as Record<string, unknown>;
                if (!isOneOf(exercise.language, ['javascript', 'python'] as const)) throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} code language is invalid.`);
                codeExercise = {
                    language: exercise.language,
                    starterCode: typeof exercise.starterCode === 'string' && exercise.starterCode.length <= 12000 ? exercise.starterCode : (() => { throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} starter code is invalid.`); })(),
                    expectedOutput: typeof exercise.expectedOutput === 'string' && exercise.expectedOutput.length <= 4000 ? exercise.expectedOutput : (() => { throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} expected output is invalid.`); })(),
                    ...(exercise.workedExample === undefined ? {} : (() => {
                        if (!exercise.workedExample || typeof exercise.workedExample !== 'object' || Array.isArray(exercise.workedExample)) throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} worked example is invalid.`);
                        const example = exercise.workedExample as Record<string, unknown>;
                        return { workedExample: {
                            code: typeof example.code === 'string' && example.code.trim() && example.code.length <= 12000 ? example.code : (() => { throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} worked example code is invalid.`); })(),
                            expectedOutput: typeof example.expectedOutput === 'string' && example.expectedOutput.length <= 4000 ? example.expectedOutput : (() => { throw new Error(`Journey activity ${index + 1}.${activityIndex + 1} worked example output is invalid.`); })(),
                            walkthrough: cleanTextList(example.walkthrough, 'Worked example walkthrough', 8, 700)
                        } };
                    })()),
                    ...(exercise.hints === undefined ? {} : { hints: cleanTextList(exercise.hints, 'Exercise hints', 5, 500) })
                };
            }
            return {
                kind: activity.kind,
                title: cleanText(activity.title, 'Activity title', 200),
                instructions: cleanText(activity.instructions, 'Activity instructions', 4000),
                successCriteria: cleanTextList(activity.successCriteria, 'Activity success criteria', 12, 500),
                estimatedMinutes: activity.estimatedMinutes,
                ...(codeExercise ? { codeExercise } : {})
            };
        });
        return {
            title: cleanText(step.title, `Journey stage ${index + 1} title`, 200),
            objective: cleanText(step.objective, `Journey stage ${index + 1} objective`, 2000),
            kind: step.kind,
            explanation: cleanText(step.explanation, `Journey stage ${index + 1} explanation`, 8000),
            // Prerequisites are optional model-generated hints. A malformed hint must not invalidate an otherwise usable Journey.
            prerequisites: cleanOptionalTextList(step.prerequisites, 12, 300),
            masteryCriteria: cleanTextList(step.masteryCriteria, 'Stage mastery criteria', 12, 500),
            estimatedMinutes: step.estimatedMinutes,
            sourceRefs,
            activities
        };
    });
    const outcomes = cleanTextList(plan.outcomes, 'Journey outcomes', 12, 500);
    const edges = plan.edges === undefined ? [] : (() => {
        if (!Array.isArray(plan.edges) || plan.edges.length > 32) throw new Error('Journey stage connections are invalid.');
        return plan.edges.map((entry, index) => {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Journey connection ${index + 1} is invalid.`);
            const edge = entry as Record<string, unknown>;
            if (!Number.isInteger(edge.from) || !Number.isInteger(edge.to) || Number(edge.from) < 1 || Number(edge.to) < 1 || Number(edge.from) > steps.length || Number(edge.to) > steps.length) throw new Error(`Journey connection ${index + 1} points to a missing stage.`);
            if (edge.label !== undefined && typeof edge.label !== 'string') throw new Error(`Journey connection ${index + 1} label is invalid.`);
            return { from: Number(edge.from), to: Number(edge.to), ...(typeof edge.label === 'string' && edge.label.trim() ? { label: edge.label.trim().slice(0, 120) } : {}) };
        });
    })();
    control.plan = {
        title: cleanText(plan.title, 'Journey title', 200),
        objective: cleanText(plan.objective, 'Journey objective', 2000),
        targetMastery: plan.targetMastery,
        estimatedHours: plan.estimatedHours,
        outcomes,
        steps,
        edges
    };
    return control;
}

function isSkipAnswer(value: string): boolean {
    return /^(skip|pass|choose for me|your choice|doesn't matter|continue|skip this|تخطى|تخطي|عدي|اختر انت|اختار انت|مش فارق|مش مهم|كمل|براحتك)[.!؟ ]*$/i.test(value.trim());
}

function isAcceptDraft(value: string): boolean {
    return /^(accept|accept it|start|begin|yes|looks good|let's go|اعتمد|اعتمد الرحلة|ابدأ|ابدا|موافق|نفذها|امشي عليها)[.!؟ ]*$/i.test(value.trim());
}

function isCancelPlanning(value: string): boolean {
    return /^(cancel|cancel planning|stop planning|leave this journey|الغاء|إلغاء|الغاء الرحلة|إلغاء الرحلة|وقف التخطيط|وقف الرحلة)[.!؟ ]*$/i.test(value.trim());
}

function isExplicitJourneyIntent(value: string): boolean {
    return /\b(?:journe?y|jurney|learning path|mastery path|mastery plan)\b/i.test(value)
        || /(?:\u0631\u062D\u0644\u0629|\u062C\u0648\u0631\u0646\u064A|\u0645\u0633\u0627\u0631\s+\u062A\u0639\u0644\u0645|\u0627\u062A\u0642\u0627\u0646)/i.test(value);
}

const savedSourceResearchPrefix = 'Research using my saved sources: ';

function savedSourceResearchQuery(value: string): string | undefined {
    return value.startsWith(savedSourceResearchPrefix) ? value.slice(savedSourceResearchPrefix.length).trim() : undefined;
}

export interface JourneyFromGoalRequest {
    title: string;
    objective: string;
    model: string;
}

export interface JourneyFromGoalResult {
    journey: LearningJourney;
    conversationId: string;
}

/**
 * ORCODE's application kernel coordinates cross-system workflows.
 * Domain rules remain in their owning services and the kernel owns no records.
 */
export class OrcodeKernel {
    constructor(
        private readonly core: OrcodeCoreRepository,
        private readonly models: LocalModelPort
    ) {}

    listLocalModels(): Promise<string[]> {
        return this.models.listModels();
    }

    private async expandJourneyOutline(
        model: string,
        outline: JourneyPlanOutline,
        session: { topic: string; desiredOutcome: string; profile: JourneyLearnerProfile; questions: Array<{ question: string; answer?: string; skipped: boolean }>; assumptions: string[] },
        sourceContext: string,
        sourceCount: number
    ): Promise<NonNullable<JourneyPlanningControl['plan']>> {
        const expandedByNumber = new Map<number, Record<string, unknown>>();
        const batchSize = 2;
        for (let offset = 0; offset < outline.steps.length; offset += batchSize) {
            const batch = outline.steps.slice(offset, offset + batchSize).map((step, index) => ({ number: offset + index + 1, ...step }));
            const system = [
                'You are ORCODE’s learning designer. Write high-quality, learner-facing lessons and executable practice in the learner’s language. This is content generation, not course-map planning.',
                'Return only one valid JSON object with shape: {"stages":[{"number":1,"explanation":"...","activities":[{"kind":"lesson|guided-practice|code-challenge|project|reflection|checkpoint","title":"...","instructions":"...","successCriteria":["..."],"estimatedMinutes":20,"codeExercise":{"language":"javascript|python","starterCode":"...","expectedOutput":"...","workedExample":{"code":"...","expectedOutput":"...","walkthrough":["..."]},"hints":["..."]}}]}]}. No markdown fences and no extra keys are needed.',
                'Expand exactly the requested stage numbers, without changing their sequence or scope. Each stage must get a clear explanation, 2 or 3 distinct activities, and at least one observable mastery criterion. Include a short retrieval question or recall activity and sequence practice from supported example toward independent work. Write concrete steps, not generic advice.',
                'For a programming Journey, every stage must include a guided-practice activity with a tiny JavaScript or Python codeExercise, plus one code-challenge or project whose handoff opens in ORCODE’s embedded Theia task workspace. Give the code exercise a complete workedExample (code, exact stdout, and 2–5 line-by-line walkthrough bullets), an editable starterCode, exact expectedOutput, and 2–4 progressive hints. Keep both programs dependency-free, runnable in a few seconds, and aligned to that stage objective. The starter should leave the learner meaningful work without being syntactically broken. Never claim code was run or that the check assesses mastery. Do not add hidden tests.',
                'For non-programming topics, do not force coding activities. Include a lesson, retrieval practice, application activity, and a checkpoint where appropriate.',
                'Use each stage’s existing sourceRefs only; do not add, alter, or invent citations. Keep the explanation about 250–500 words, with a plain-language concept, why it matters, a worked-example interpretation, and one common misconception. Keep activity text concise and actionable. No grading claims.'
            ].join('\n');
            const request = JSON.stringify({
                journey: { title: outline.title, objective: outline.objective.slice(0, 700), outcomes: outline.outcomes.slice(0, 6).map(item => item.slice(0, 180)), targetMastery: outline.targetMastery },
                learner: { ...session.profile, topic: session.topic.slice(0, 180), desiredOutcome: session.desiredOutcome.slice(0, 500), answers: session.questions.filter(item => item.answer || item.skipped).map(item => ({ question: item.question.slice(0, 180), answer: item.answer?.slice(0, 350), skipped: item.skipped })), assumptions: session.assumptions.slice(0, 4).map(item => item.slice(0, 160)) },
                stages: batch.map(stage => ({
                    number: stage.number, title: stage.title, objective: stage.objective.slice(0, 700), kind: stage.kind,
                    prerequisites: stage.prerequisites.slice(0, 4).map(item => item.slice(0, 160)),
                    masteryCriteria: stage.masteryCriteria.slice(0, 4).map(item => item.slice(0, 220)),
                    estimatedMinutes: stage.estimatedMinutes, sourceRefs: stage.sourceRefs
                })),
                availableSources: sourceContext.slice(0, 3000)
            });
            const raw = await this.models.complete(model, [
                { role: 'system', content: system },
                { role: 'user', content: request }
            ], { maxOutputTokens: 9000, purpose: 'journey' });
            const response = parseModelObject(raw, `lesson content for stages ${offset + 1}–${offset + batch.length}`);
            if (!Array.isArray(response.stages) || response.stages.length !== batch.length) throw new Error(`The model did not finish all lesson content for stages ${offset + 1}–${offset + batch.length}. Your message is saved; retry to continue.`);
            for (const item of response.stages) {
                if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('The model returned an invalid Journey lesson stage.');
                const stage = item as Record<string, unknown>;
                if (!Number.isInteger(stage.number) || Number(stage.number) < offset + 1 || Number(stage.number) > offset + batch.length || expandedByNumber.has(Number(stage.number))) throw new Error('The model returned a duplicate or unexpected Journey stage number.');
                expandedByNumber.set(Number(stage.number), stage);
            }
        }
        const steps = outline.steps.map((step, index) => {
            const expanded = expandedByNumber.get(index + 1);
            if (!expanded || !Array.isArray(expanded.activities)) throw new Error(`Lesson content for stage ${index + 1} is missing. Your message is saved; retry to continue.`);
            return {
                ...step,
                explanation: expanded.explanation,
                activities: expanded.activities,
                sourceRefs: step.sourceRefs.map(sourceIndex => `S${sourceIndex}`)
            };
        });
        const validated = parseJourneyControl(JSON.stringify({
            orcodeControl: 'journey', action: 'draft', topic: session.topic, desiredOutcome: session.desiredOutcome,
            summary: 'The curriculum map is expanded into lesson explanations, worked examples, practice, and workspace tasks.',
            profile: session.profile, assumptions: session.assumptions,
            plan: { ...outline, steps }
        }), sourceCount);
        if (!validated?.plan) throw new Error('ORCODE could not validate the expanded Journey content. Your message is saved; retry to continue.');
        return validated.plan;
    }

    async completeConversationTurn(conversationId: string, model: string): Promise<ConversationTurnResult> {
        let conversation = await this.core.getConversation(conversationId);
        if (!conversation) throw new Error('Conversation was not found.');
        const last = conversation.messages[conversation.messages.length - 1];
        if (!last || last.role !== 'user') throw new Error('A learner message is required before requesting a reply.');

        let planningSession = await this.core.getActiveJourneyPlanningSession(conversationId);
        const sourceResearchQuery = savedSourceResearchQuery(last.content);
        if ((conversation.mode === 'research' || sourceResearchQuery !== undefined) && !isExplicitJourneyIntent(last.content)) {
            await this.completeResearchTurn(conversationId, model, sourceResearchQuery ?? last.content);
            return { kind: 'chat' };
        }
        if (planningSession && ['clarifying', 'ready'].includes(planningSession.status) && isCancelPlanning(last.content)) {
            await this.core.cancelJourneyPlanning(planningSession.id);
            await this.core.appendMessage(conversationId, 'assistant', 'Journey planning stopped. Your conversation and saved answers remain on this device.');
            return { kind: 'chat' };
        }
        if (planningSession?.status === 'draft-ready' && isAcceptDraft(last.content) && planningSession.journeyId) {
            const journey = (await this.core.listJourneys()).find(item => item.id === planningSession?.journeyId);
            if (!journey) throw new Error('The Journey draft linked to this conversation could not be found.');
            const accepted = await this.core.acceptJourney(journey.id);
            await this.core.appendMessage(conversationId, 'assistant', `Journey accepted: ${accepted.title}. It is now active in Learning Journeys.`);
            return { kind: 'journey-accepted', journeyId: accepted.id };
        }
        // A completed draft remains immutable. A new Journey request in this conversation starts another planning session.
        if (planningSession?.status === 'draft-ready') planningSession = undefined;

        const conversationHistory = conversation.messages.slice(-22).map(message => ({
            role: message.role,
            content: message.content.length > 11000 ? message.content.slice(-11000) : message.content
        }));
        const sessionContext = planningSession
            ? `Saved Journey planning state:\n${JSON.stringify({
                status: planningSession.status,
                topic: planningSession.topic.slice(0, 250),
                desiredOutcome: planningSession.desiredOutcome.slice(0, 800),
                profile: planningSession.profile,
                questions: planningSession.questions.map(question => ({
                    question: question.question.slice(0, 250),
                    purpose: question.purpose?.slice(0, 100),
                    answer: question.answer?.slice(0, 400),
                    skipped: question.skipped
                })),
                assumptions: planningSession.assumptions.map(assumption => assumption.slice(0, 200))
            })}`
            : 'There is no active Journey planning session for this conversation.';
        const sourceQuery = planningSession
            ? [planningSession.topic, planningSession.desiredOutcome, ...planningSession.questions.map(question => question.answer ?? ''), last.content].join('\n').slice(0, 2000)
            : last.content;
        const journeySources = planningSession || isExplicitJourneyIntent(last.content)
            ? await this.core.searchKnowledge(sourceQuery, 6)
            : [];
        const sourceContext = journeySources.length
            ? `Relevant passages from saved sources (use exact sourceRefs such as S1 only when a Journey stage is supported by that passage):\n\n${journeySources.map((result, index) => [
                `[S${index + 1}] ${result.source.title} (${result.source.kind}; version ${result.source.version}; ${result.citation.locator})`,
                result.text
            ].join('\n')).join('\n\n---\n\n')}`
            : 'No matching local source passages were found for this Journey request; do not claim source-based support.';
        const system = `${JOURNEY_PLANNING_SYSTEM}\n\n${sessionContext}\n\n${sourceContext}`;
        const historyBudget = Math.max(0, 31800 - system.length);
        while (conversationHistory.length > 1 && conversationHistory.reduce((total, message) => total + message.content.length, 0) > historyBudget) {
            conversationHistory.shift();
        }
        if (conversationHistory.length === 1 && conversationHistory[0].content.length > historyBudget) {
            conversationHistory[0].content = conversationHistory[0].content.slice(-historyBudget);
        }
        const journeyOutput = Boolean(planningSession || isExplicitJourneyIntent(last.content));
        const raw = await this.models.complete(model, [{ role: 'system', content: system }, ...conversationHistory], {
            maxOutputTokens: journeyOutput ? 6000 : 2048,
            purpose: journeyOutput ? 'journey' : 'chat'
        });
        const control = parseJourneyControl(raw, journeySources.length);
        if (!control) {
            await this.core.appendMessage(conversationId, 'assistant', raw.trim());
            return { kind: 'chat' };
        }

        if (control.restartCurrent && planningSession && ['clarifying', 'ready'].includes(planningSession.status)) {
            await this.core.cancelJourneyPlanning(planningSession.id);
            planningSession = undefined;
        }
        planningSession ??= await this.core.startJourneyPlanning(conversationId, control.topic, control.desiredOutcome);
        if (planningSession.status !== 'clarifying'
            && !(planningSession.status === 'ready' && (control.action === 'draft' || control.action === 'outline'))) {
            throw new Error('This Journey planning session is already complete. Start a new Journey from the chat.');
        }
        if (planningSession.status === 'clarifying') {
            const unanswered = planningSession.questions.find(question => !question.answeredAt);
            if (unanswered) {
                await this.core.answerJourneyPlanningQuestion(
                    planningSession.id,
                    unanswered.id,
                    isSkipAnswer(last.content) ? undefined : cleanText(last.content, 'Clarification answer', 2000)
                );
                planningSession = await this.core.getJourneyPlanningSession(planningSession.id);
                if (!planningSession) throw new Error('The Journey planning session could not be reloaded.');
            }
        }
        if (planningSession.status === 'clarifying') {
            await this.core.updateJourneyLearnerProfile(planningSession.id, control.profile);
            await this.core.updateJourneyPlanningAssumptions(planningSession.id, control.assumptions);
        }
        if (control.action === 'clarify') {
            if (planningSession.status !== 'clarifying') throw new Error('A ready Journey plan cannot accept more clarification questions.');
            if (!control.question) throw new Error('The model did not provide a clarification question.');
            if (planningSession.questions.length >= 4) throw new Error('The plan has reached its clarification limit. Ask ORCODE to continue with the saved assumptions.');
            await this.core.addJourneyPlanningQuestion(planningSession.id, control.question.text, control.question.purpose, control.question.options);
            const message = `${control.summary}\n\n${control.question.text}\n\nYou can answer, or say “choose for me” to continue with a reasonable assumption.`;
            await this.core.appendMessage(conversationId, 'assistant', message);
            return { kind: 'clarification', planningSessionId: planningSession.id };
        }

        const readySession = planningSession.status === 'ready'
            ? planningSession
            : await this.core.markJourneyPlanningReady(planningSession.id, control.assumptions);
        if (control.action === 'outline') {
            if (!control.outline) throw new Error('The model did not provide a Journey outline.');
            control.plan = await this.expandJourneyOutline(model, control.outline, readySession, sourceContext, journeySources.length);
        }
        if (!control.plan) throw new Error('The model did not provide a Journey draft.');
        const stepIds = control.plan.steps.map((_, index) => `${readySession.id}-stage-${index + 1}`);
        const steps = control.plan.steps.map((step, index) => {
            const { sourceRefs, ...content } = step;
            return {
                id: stepIds[index],
                ...content,
                activities: step.activities.map((activity, activityIndex) => ({ ...activity, id: `${stepIds[index]}-activity-${activityIndex + 1}` })),
                sourceCitations: sourceRefs.map(sourceIndex => journeySources[sourceIndex - 1].citation)
            };
        });
        const edges = control.plan.edges.length
            ? control.plan.edges.map(edge => ({
                fromStepId: stepIds[edge.from - 1],
                toStepId: stepIds[edge.to - 1],
                ...(edge.label ? { label: edge.label } : {})
            }))
            : stepIds.slice(1).map((id, index) => ({ fromStepId: stepIds[index], toStepId: id }));
        const journey = await this.core.createJourneyDraft({
            title: control.plan.title,
            objective: control.plan.objective,
            sourceConversationId: conversationId,
            planningSessionId: readySession.id,
            targetMastery: control.plan.targetMastery,
            estimatedHours: control.plan.estimatedHours,
            outcomes: control.plan.outcomes,
            steps,
            edges
        });
        const outcomeLines = journey.outcomes?.map(outcome => `• ${outcome}`).join('\n') ?? '';
        const assumptions = readySession.assumptions.length
            ? `\n\nAssumptions used: ${readySession.assumptions.join('; ')}`
            : '';
        await this.core.appendMessage(conversationId, 'assistant', [
            `Journey draft ready: ${journey.title}`,
            journey.objective,
            `Target: ${journey.targetMastery} · Estimated time: ${journey.estimatedHours} hours · ${journey.steps.length} stages`,
            `Outcomes:\n${outcomeLines}`,
            `${control.summary}${assumptions}`,
            'Open Learning Journeys to review the lessons, activities, and mastery criteria. Nothing runs or gets submitted until its workspace and assessment integrations are connected.'
        ].join('\n\n'));
        return { kind: 'journey-draft', journeyId: journey.id };
    }

    async createJourneyFromGoal(request: JourneyFromGoalRequest): Promise<JourneyFromGoalResult> {
        const title = this.requiredText(request.title, 'Journey title', 200);
        const objective = this.requiredText(request.objective, 'Learning goal', 1800);
        const model = this.requiredText(request.model, 'Local model', 120);
        const conversation = await this.core.createConversation('journey', `Journey planning: ${title}`);
        const prompt = [
            'Create a practical programming Learning Journey for the learner.',
            'Return only valid JSON, without markdown fences, using this shape:',
            '{"title":"...","objective":"...","steps":[{"title":"...","objective":"...","kind":"concept|practice|project|reflection"}],"edges":[{"from":1,"to":2,"label":"..."}]}',
            'Use 5 or 6 steps by default, up to 8 for broad topics, or up to 12 for comprehensive mastery, with step numbers starting at 1. Edges may branch but must form a directed acyclic graph.',
            'Use the learner language. Make the path cumulative and objectives specific and achievable.',
            `Requested Journey title: ${title}`,
            `Learner objective: ${objective}`
        ].join('\n');

        await this.core.appendMessage(conversation.id, 'user', prompt);
        const raw = await this.models.complete(model, [{ role: 'user', content: prompt }], { maxOutputTokens: 32768, purpose: 'journey' });
        await this.core.appendMessage(conversation.id, 'assistant', raw);
        const generated = this.parseJourney(raw);
        const ids = generated.steps.map((_, index) => `${conversation.id}-step-${index + 1}`);
        const steps = generated.steps.map((step, index) => ({
            id: ids[index],
            title: step.title,
            objective: step.objective,
            kind: step.kind,
            sourceCitations: []
        }));
        const edges = generated.edges.length
            ? generated.edges.map(edge => ({
                fromStepId: ids[edge.from - 1],
                toStepId: ids[edge.to - 1],
                ...(edge.label ? { label: edge.label } : {})
            }))
            : ids.slice(1).map((id, index) => ({ fromStepId: ids[index], toStepId: id }));

        const journey = await this.core.createJourneyDraft({
            title: generated.title || title,
            objective: generated.objective || objective,
            sourceConversationId: conversation.id,
            steps,
            edges
        });
        return { journey, conversationId: conversation.id };
    }

    private async completeResearchTurn(conversationId: string, model: string, query: string): Promise<void> {
        const results = await this.core.searchKnowledge(query, 6);
        const conversation = await this.core.getConversation(conversationId);
        if (!conversation) throw new Error('Conversation was not found.');
        const history = conversation.messages.slice(-12).map(message => ({
            role: message.role,
            content: message.content.length > 9000 ? message.content.slice(-9000) : message.content
        }));
        const sourceContext = results.length
            ? results.map((result, index) => [
                `[S${index + 1}] ${result.source.title} (${result.source.kind}; version ${result.source.version}; ${result.citation.locator})`,
                result.text
            ].join('\n')).join('\n\n---\n\n')
            : 'No imported local source passage matched the current question.';
        const system = [
            'You are ORCODE Research, an on-device research assistant. Respond in the learner\'s language and do not claim to have accessed the internet.',
            'Use the provided source passages as the only evidence for source-grounded factual claims. Cite every sourced claim with its exact marker such as [S1]. Never invent or alter a source marker. Separate conclusions from direct source statements, and say when the provided passages do not support an answer.',
            results.length
                ? 'At least one local passage matched the question. Answer using only supported passages, include citation markers close to claims, and identify source material as user-provided unless its recorded kind explicitly says verified.'
                : 'No local passage matched. Give a useful general answer if possible, but do not imply it is researched or verified; explicitly say that no imported local source matched and that the answer is general model knowledge.',
            'Do not output JSON or fabricate links.',
            `Retrieved local source passages:\n${sourceContext}`
        ].join('\n\n');
        const raw = await this.models.complete(model, [{ role: 'system', content: system }, ...history], { maxOutputTokens: 4096, purpose: 'research' });
        const cited = new Set<number>();
        const content = raw.trim().replace(/\[S(\d+)\]/g, (marker, value: string) => {
            const index = Number(value);
            if (!Number.isInteger(index) || index < 1 || index > results.length) return '';
            cited.add(index);
            return marker;
        }).trim();
        if (!content) throw new Error('The local model returned an empty research reply. Your message has been saved.');
        const citations = [...cited].sort((a, b) => a - b).map(index => results[index - 1].citation);
        const response = results.length && citations.length === 0
            ? `I found related local passages, but this reply did not cite one, so treat it as unverified.\n\n${content}`
            : !results.length
                ? `General model answer — no imported local source matched; this is not verified against your library.\n\n${content}`
                : content;
        await this.core.appendMessage(conversationId, 'assistant', response, citations);
    }

    private requiredText(value: unknown, label: string, limit: number): string {
        if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) {
            throw new Error(`${label} must be between 1 and ${limit} characters.`);
        }
        return value.trim();
    }

    private parseJourney(raw: string): {
        title: string;
        objective: string;
        steps: Array<{ title: string; objective: string; kind: 'concept' | 'practice' | 'project' | 'reflection' }>;
        edges: Array<{ from: number; to: number; label?: string }>;
    } {
        const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
        const jsonText = fenced ?? raw.match(/\{[\s\S]*\}/)?.[0] ?? raw;
        let value: unknown;
        try { value = JSON.parse(jsonText); }
        catch { throw new Error('The model reply was saved, but it was not valid Journey JSON. Review the conversation and try again.'); }
        if (!value || typeof value !== 'object') throw new Error('The model reply was saved, but its Journey data is invalid.');
        const candidate = value as {
            title?: unknown;
            objective?: unknown;
            steps?: unknown;
            edges?: unknown;
        };
        if (!Array.isArray(candidate.steps) || candidate.steps.length < 1 || candidate.steps.length > 12) {
            throw new Error('The model reply was saved, but the Journey must have 1 to 12 steps.');
        }
        const steps = candidate.steps.map((entry, index) => {
            if (!entry || typeof entry !== 'object') throw new Error(`Journey step ${index + 1} is invalid.`);
            const step = entry as { title?: unknown; objective?: unknown; kind?: unknown };
            const kinds = ['concept', 'practice', 'project', 'reflection'] as const;
            const kind = kinds.includes(step.kind as typeof kinds[number]) ? step.kind as typeof kinds[number] : 'practice';
            return {
                title: this.requiredText(step.title, `Journey step ${index + 1} title`, 200),
                objective: this.requiredText(step.objective, `Journey step ${index + 1} objective`, 2000),
                kind
            };
        });
        const edges = Array.isArray(candidate.edges) ? candidate.edges.map((entry, index) => {
            if (!entry || typeof entry !== 'object') throw new Error(`Journey link ${index + 1} is invalid.`);
            const edge = entry as { from?: unknown; to?: unknown; label?: unknown };
            const from = Number(edge.from);
            const to = Number(edge.to);
            if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < 1 || from > steps.length || to > steps.length) {
                throw new Error(`Journey link ${index + 1} points to a missing step.`);
            }
            if (edge.label !== undefined && typeof edge.label !== 'string') throw new Error(`Journey link ${index + 1} has an invalid label.`);
            return { from, to, ...(typeof edge.label === 'string' && edge.label.trim() ? { label: edge.label.trim().slice(0, 120) } : {}) };
        }) : [];
        return {
            title: candidate.title === undefined ? '' : this.requiredText(candidate.title, 'Generated Journey title', 200),
            objective: candidate.objective === undefined ? '' : this.requiredText(candidate.objective, 'Generated Journey objective', 2000),
            steps,
            edges
        };
    }
}
