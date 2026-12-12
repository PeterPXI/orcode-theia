'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

function safeSegment(value, label) {
    if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,160}$/.test(value)) {
        throw new Error(`The Journey ${label} is invalid for a local task workspace.`);
    }
    return value;
}

function validateResolvedActivity(resolved) {
    if (!resolved || typeof resolved !== 'object' || Array.isArray(resolved)) throw new Error('The Journey activity could not be resolved.');
    safeSegment(resolved.journeyId, 'identifier');
    safeSegment(resolved.stepId, 'stage identifier');
    safeSegment(resolved.activityId, 'activity identifier');
    if (!Number.isInteger(resolved.journeyRevision) || resolved.journeyRevision < 1) throw new Error('The Journey revision is invalid.');
    if (typeof resolved.journeyTitle !== 'string' || typeof resolved.stepTitle !== 'string'
        || !resolved.activity || typeof resolved.activity !== 'object'
        || typeof resolved.activity.title !== 'string' || typeof resolved.activity.instructions !== 'string'
        || !Array.isArray(resolved.activity.successCriteria)
        || resolved.activity.successCriteria.some(item => typeof item !== 'string')) {
        throw new Error('The resolved Journey activity is incomplete.');
    }
}

function renderTaskGuide(resolved) {
    const { activity } = resolved;
    return [
        `# ${activity.title}`,
        '',
        `Journey: ${resolved.journeyTitle} (revision ${resolved.journeyRevision})`,
        `Stage: ${resolved.stepTitle}`,
        `Activity ID: ${resolved.activityId}`,
        '',
        '## Stage objective',
        '',
        resolved.stepObjective,
        ...(resolved.stepExplanation ? ['', '## Lesson context', '', resolved.stepExplanation] : []),
        ...(activity.codeExercise?.workedExample ? [
            '', '## Worked code example', '',
            `Language: ${activity.codeExercise.language}`, '',
            '```' + activity.codeExercise.language, activity.codeExercise.workedExample.code, '```', '',
            'Expected output:', '', '```text', activity.codeExercise.workedExample.expectedOutput, '```', '',
            ...activity.codeExercise.workedExample.walkthrough.map((item, index) => `${index + 1}. ${item}`)
        ] : []),
        '',
        '## Instructions',
        '',
        activity.instructions,
        '',
        '## Success criteria',
        '',
        ...activity.successCriteria.map(item => `- [ ] ${item}`),
        '',
        '> This task guide is an initial snapshot. ORCODE keeps the authoritative activity and revision in the local Journey record.',
        ''
    ].join('\n');
}

async function prepareJourneyTaskWorkspace(workspacesRoot, resolved, fileSystem = fs) {
    validateResolvedActivity(resolved);
    const root = path.resolve(workspacesRoot);
    const workspacePath = path.resolve(
        root,
        `journey-${resolved.journeyId}`,
        `revision-${resolved.journeyRevision}`,
        `stage-${resolved.stepId}`,
        `activity-${resolved.activityId}`
    );
    const relativePath = path.relative(root, workspacePath);
    if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
        throw new Error('The Journey task workspace escaped its local workspace directory.');
    }

    await fileSystem.mkdir(workspacePath, { recursive: true });
    const taskGuidePath = path.join(workspacePath, 'ORCODE_TASK.md');
    try {
        await fileSystem.writeFile(taskGuidePath, renderTaskGuide(resolved), { encoding: 'utf8', flag: 'wx' });
    } catch (error) {
        if (error?.code !== 'EEXIST') throw error;
    }

    return { workspacePath, taskGuidePath };
}

async function launchJourneyTask({ repository, reference, workspacesRoot, openCodingWorkspace }) {
    const journey = (await repository.listJourneys()).find(item => item.id === reference?.journeyId);
    if (!journey || journey.status !== 'active') throw new Error('Accept this Journey before opening its coding activities.');
    const activity = await repository.resolveJourneyActivity(reference);
    if (activity.activity.kind !== 'code-challenge' && activity.activity.kind !== 'project') {
        throw new Error('Only code challenges and projects can open a Task Workspace.');
    }
    const stage = (await repository.getJourneyProgress(journey.id)).find(item => item.stepId === activity.stepId);
    if (!stage || !['ready', 'in-progress', 'completed'].includes(stage.status)) {
        throw new Error(stage?.status === 'paused'
            ? 'Resume this Journey stage before opening its task.'
            : 'Complete the prerequisite Journey stages before opening this task.');
    }

    const { workspacePath, taskGuidePath } = await prepareJourneyTaskWorkspace(workspacesRoot, activity);
    const workspace = await openCodingWorkspace('task', workspacePath);
    // The renderer owns Journey writes; report the pre-open status so it can start progress
    // after the workspace handoff succeeds without introducing a second repository writer.
    return { ...activity, workspacePath, taskGuidePath, stageStatus: stage.status, workspace };
}

module.exports = { launchJourneyTask, prepareJourneyTaskWorkspace, renderTaskGuide, validateResolvedActivity };
