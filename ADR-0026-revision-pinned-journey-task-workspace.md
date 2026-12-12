# ADR-0026: Revision-pinned Journey task workspace handoff

- Status: Accepted and implemented for the first local vertical slice
- Date: 2026-12-05
- Decision owners: ORCODE product and engineering

## Context

Journey activities were stored and displayed by ORCODE, while Theia opened a generic workspace with an explicitly unlinked task panel. Learners could not take a coding activity into the editor, and the task mode could fall back to the ORCODE source checkout. The V1 must keep Journey ownership and learning records in ORCODE, keep files on the device, and avoid claiming code execution or assessment before those systems exist.

## Decision

- Launch a Journey coding activity through the stable reference `{ journeyId, journeyRevision, stepId, activityId }`. Electron main resolves that exact revision from the ORCODE repository; it never asks Theia to find the latest activity content.
- Only an accepted active Journey's `code-challenge` or `project` activity can open Task mode. A locked or paused stage cannot launch. A ready stage is marked in progress only after Theia successfully opens the workspace.
- Derive the local task folder from the validated Journey, revision, stage, and activity IDs under `userData/workspaces/journey-tasks`. If Task mode opens without an activity, use `userData/workspaces/tasks/unlinked`; never default Task mode to the ORCODE source checkout or a Full IDE's previously selected path.
- Create `ORCODE_TASK.md` once with the pinned activity's instructions and success criteria. Never overwrite it when reopening the task. ORCODE displays the same resolved context in its Task panel.
- Keep Journey and assessment records owned by ORCODE. Theia receives only the task folder to edit. This first slice does not execute code, submit attempts, assess work, or treat folder separation as an OS sandbox.

## Consequences

- An accepted coding activity can be followed from its Journey card into an activity-specific Theia workspace without leaving the ORCODE window.
- Historical activity versions resolve to their exact content; reopening an earlier revision uses its own stable local folder.
- This does not yet create a durable named-project registry or explicit allowed-file scope. Those remain Workspace & Projects work in E1.
- Code execution, run output, submissions, versioned assessment, and evidence-derived progress require later bounded local runner and Assessment contracts.

## Verification

- Task-workspace tests cover stable per-revision folders, one-time task guide creation, safe ID validation, exact-reference resolution, gate checks, Theia-open-before-progress ordering, and no progress update when Theia fails.
- `npm.cmd run test:journey-workspace`
- `npm.cmd --prefix orcode-learning run test`
- `npm.cmd run build:desktop`
