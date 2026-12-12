# ADR-0029: Local Journey Task Execution and Self-Check Evidence

**Status:** Accepted for the V1 desktop experiment  
**Date:** 2026-12-07

## Context

Journey coding activities already resolve to an exact accepted Journey revision and open in the embedded Theia workspace. Learners need a way to edit and run their task, keep a restart-safe attempt history, submit what they actually ran, and return to Journey progression. ORCODE must keep task state and academic progress authoritative, local, revision-pinned, and distinct from a grade. V1 does not yet have an OS sandbox, trusted grader, or assessment service.

## Decision

- Keep Chat, Research, Journey planning, activity identity, progress, attempts, and submission records owned by ORCODE. Theia owns file editing only. Electron main validates the active task and operates on the bounded task workspace; the single renderer-owned `OrcodeCoreRepository` writes Journey state to avoid competing cached writers.
- Carry `{ journeyId, journeyRevision, stepId, activityId }` from the selected activity through file/run/submission operations. Reject inactive or stale Journeys, unavailable stages, unsupported activity kinds, and operations outside the active task folder.
- Provide a fixed local runtime allowlist for JavaScript (`.js`, `.cjs`, `.mjs`), Python (`.py`), and PHP (`.php`). Require the learner to choose one explicit entry file; use `shell:false`; cap discovered sources, per-file/aggregate size and nesting; default to a 10-second timeout with a 60-second maximum; support cancellation; and cap captured stdout/stderr at 64 KiB. Starter creation never overwrites an existing file.
- Persist every run with outcome, exit status, duration, bounded output, the exact Journey activity reference, selected entry file, and SHA-256 hashes of supported task sources. Only a successful run can be submitted. Recompute the complete supported-source manifest before submission and reject the submission if it differs from the successful run. Require the learner to acknowledge every activity criterion; record a separate self-check submission that references that run, manifest, criteria, and optional note.
- A code-bearing stage cannot be marked complete until each code/project activity has a submission for that Journey revision. Final-stage completion records a Journey completion time. These are learner-progress and self-attestation records, not automatic grades, verified skill evidence, or mastery claims.
- Preserve `orcode.core.state.v2` as the SQLite adapter's recognized storage key while storing additive `OrcodeCoreState` schema version 3. Store Journey completion timestamps through additive SQLite migration 10. Do not change normalized adapter ownership of conversations, Journeys, or progress.
- Display an explicit notice that the local runner executes code as the learner's Windows user. This bounded process wrapper is not an OS sandbox and must not be represented as safe for untrusted code.

## Alternatives considered

- **Only show task instructions:** rejected because learners need a continuous activity-to-edit-run-submit progression and the Journey needs durable evidence of what was run.
- **Execute an arbitrary shell command:** rejected because shell expansion and user-controlled command construction unnecessarily widen the execution contract.
- **Treat process exit code or checked criteria as an assessment score:** rejected because neither verifies learning or rubric correctness.
- **Write Journey records in Electron main and the renderer:** rejected because separate cached repository instances can overwrite newer state.
- **Move state to cloud or a server database:** rejected for this device-local V1; task files, prompts, attempts, and progress remain on the device.

## Consequences and limits

- A learner can complete the first integrated coding-task loop without leaving the ORCODE window: exact Journey activity → embedded workspace → edit/run/cancel → self-check submission → Journey return → gated stage completion.
- Bounded inputs/time/output reduce accidental resource usage, but do **not** isolate memory, CPU, network, filesystem access, or child processes. A malicious program can act with the learner's account permissions. Do not enable arbitrary untrusted execution as a safety claim until OS-level isolation and Windows process-tree controls are implemented and tested.
- Node, Python, and PHP must already be installed and available on the device for their respective programs. Runtime start errors remain retryable and must not create a ready submission.
- The task folder is deterministic and per-activity but not yet a durable named-project registry with user-selected roots, project lifecycle, or explicit per-file access grants. Quick code remains copy-only; Full IDE work does not automatically count as Journey evidence.
- Attempts and self-checks live in Journey aggregate compatibility state; completion timestamps use normalized migration 10. This is an additive persistence step, not a complete normalized Assessment schema.
- Desktop GUI acceptance, packaged recovery, a live generated Journey, and OS-isolated execution are still release gates; passing unit suites and a build alone does not prove the complete product workflow.

## Validation

- Unit tests cover starter non-overwrite, successful/failed execution, source manifest changes, timeout, cancellation, output caps, unsupported files, path traversal, and (when Windows permissions allow symlink creation) symlink rejection.
- Journey domain tests cover failed-run rejection, criterion requirements, exact revision/hash matching, persisted attempts/submissions after a new repository instance, task-gated stage completion, and final completion.
- Task handoff tests cover revision and stage access, deterministic workspace/guide creation, failure without progress changes, and start-after-editor-open behavior.
- SQLite migration tests cover Journey completion round-trip and verified schema-10 backup/restore.
- The complete desktop UI acceptance plan is in `ORCODE_EDITOR_EXPERIENCE_PLAN.md`; perform it in an AppContainer-readable build location before claiming interactive or production readiness.
