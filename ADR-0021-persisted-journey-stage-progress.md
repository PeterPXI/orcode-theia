# ADR-0021: Persisted learner progress through Journey stages

- Status: Accepted and implemented
- Date: 2026-12-04
- Decision owners: ORCODE product and engineering

## Context

ORCODE can generate, validate, accept, and display multi-stage Learning Journeys, but a learner could not record where they had started or completed and resume that state after restarting the desktop app. Journey dependency edges already describe directed stage relationships. Progress must be stored as learner-owned activity state, preserve those dependency rules, and remain distinct from assessment and official mastery.

## Decision

- Extend the existing core repository contract with per-stage progress records while keeping the schema-2 domain port and one local modular application.
- Add SQLite migration 5 and `orcode_journey_step_progress`, keyed by `(journey_id, step_id)` and constrained by a foreign key to the exact normalized Journey stage. Store `in-progress` or `completed` plus start, update, and completion timestamps.
- Compute stage availability from Journey graph edges: a stage with no incoming edges is ready; a dependent stage becomes ready only after every incoming predecessor is completed; started and completed states override computed readiness.
- Permit progress writes only for active Journeys. A learner starts a ready stage and can then mark it complete; validation rejects unknown stages, blocked starts, duplicate progress rows, and transitions that skip an incomplete predecessor.
- Branches copy Journey content with new Journey and stage IDs, but start without progress rows. Progress remains scoped to the Journey identity and cannot leak from parent to branch.
- Display progress and controls in the Learning Journey detail view using Tailwind classes. Keep learner stage completion as a personal progress marker. Do not treat it as a grade, a passed code task, or evidence-derived mastery.
- When restoring a supported older backup, Electron reopens the storage adapter and runs pending migrations before reloading the renderer, so data writes use the current schema immediately.

## Consequences

- Learners can resume interrupted Journeys, see completion status, and follow graph prerequisites after application restart.
- At this ADR's adoption, pause/resume, Journey edit history, code submissions, assessment attempts, rubric results, and evidence-derived mastery were not implemented. Draft edit history was added later by ADR-0022 and pause/resume by ADR-0023; the remaining assessment and evidence systems are future work.
- Branching preserves the parent's progress while giving the new branch independent progress.
- The repository replaces normalized Journey/progress records in one SQLite transaction; relational foreign keys keep stage state aligned with the selected Journey content.

## Verification

- Core tests cover readiness, prerequisite gating, invalid transitions, start/complete, restart persistence, and branch isolation.
- SQLite tests cover migration-5 round-trip, restart, current-schema backup/restore, integrity, and the existing old-backup migration paths. Migrations 6 and 7 later extended the progress store with Journey revision history and pause state.
- `npm.cmd --prefix orcode-learning run test`
- `node scripts/test-device-sqlite-migration.cjs`
- `npm.cmd run build:desktop`
