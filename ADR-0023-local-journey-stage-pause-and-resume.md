# ADR-0023: Local Journey stage pause and resume

- Status: Accepted and implemented
- Date: 2026-12-04
- Decision owners: ORCODE product and engineering

## Context

Learners need to stop working on a stage and return later without losing the stage they started. The existing progress state had only `in-progress` and `completed`; a pause should remain separate from completion, preserve prerequisite behavior, and avoid claiming that it can stop a Theia process.

## Decision

- Keep the persisted progress status as `in-progress` while paused and add an optional `pausedAt` marker. The read model exposes `paused` when this marker is present.
- Permit pausing only on an active Journey stage that is currently in progress. Permit resuming only when that stage has a pause marker. Completing a paused stage and starting it again are rejected until resume.
- Preserve the original `startedAt` timestamp. Resume clears the current pause marker and updates `updatedAt`; the stage remains in progress and can later be paused again.
- Keep prerequisite gating based on completed predecessors. Pausing never unlocks a dependent stage, deletes progress, or marks mastery. A Journey branch still starts with independent, empty progress.
- Add SQLite migration 7 to add nullable `paused_at` to `orcode_journey_step_progress`. Existing records remain unchanged and older schema-5/6 backups acquire the new column during migration. Include pause state in schema-7 local backups.
- Keep the control scoped to learning progress. It does not pause, cancel, or otherwise control code running in Theia.

## Consequences

- Learners can pause and resume progress across application restarts without losing the original stage start time.
- Existing progress queries remain compatible: a paused stage is still backed by an in-progress record and cannot be completed until resumed.
- A paused timestamp represents current state, not a complete pause-event audit log. Detailed study-time analytics can add a separate event history later if required.
- The change does not implement Journey-wide suspension, task execution control, assessment attempts, or evidence-derived mastery.

## Verification

- Core tests cover allowed and rejected transitions, preserved start time, restart persistence, prerequisite gating, and pause state distinct from completion.
- SQLite tests cover schema-7 round-trip, restart, backup/restore, migration from a schema-5 database, and integrity checks.
- `npm.cmd --prefix orcode-learning run test`
- `node scripts/test-device-sqlite-migration.cjs`
- `npm.cmd run build:desktop`
