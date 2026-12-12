# ADR-0024: Revision-pinned Journey activity handoff

- Status: Accepted and implemented in the domain contract
- Date: 2026-12-04
- Decision owners: ORCODE product and engineering

## Context

Theia will eventually open code activities from a Journey and report task outcomes to ORCODE. A task reference that only contains a stage or activity ID can resolve to newer content after the Journey is revised, causing a task and its eventual assessment evidence to refer to different instructions. Journey revisions already store complete immutable snapshots, and citations already name exact source versions.

## Decision

- Identify a task handoff with `{ journeyId, journeyRevision, stepId, activityId }`.
- Treat the parent Journey revision as the activity content version. The immutable snapshot pins the activity title, kind, instructions, time estimate, success criteria, stage objective, prerequisite graph, and source citations together.
- Resolve current content only when `journeyRevision` equals the current Journey revision. Otherwise resolve the matching immutable history snapshot. Never substitute the latest revision for a missing requested version.
- Return the stage's source citations with the resolved activity. Each citation retains `{ sourceId, sourceVersion, locator }` and must point to an exact stored source version.
- Require future workspace and assessment callbacks to return the same activity reference so that files, runs, submissions, rubric results, and evidence remain attributable to the task the learner actually received.
- Implement `resolveJourneyActivity(reference)` in the local Journey repository. Keep this boundary independent of Theia APIs. Source file import and passage retrieval remain pending, but the version relationship is already represented and validated.

## Consequences

- Existing Journey and source data provide the versioned content without a duplicate activity-version store or new database migration.
- Historical activities remain resolvable after later draft edits or restores.
- A reference to a deleted/missing stage or activity fails clearly instead of drifting to another task version.
- Theia integration and assessment are not complete; they must adopt this reference before those workflows are considered integrated.

## Verification

- Core tests resolve one activity from two revisions with different instructions, retain exact source-version citations, reject a mismatched activity reference, and continue resolving an earlier revision after restoring another revision.
- `npm.cmd --prefix orcode-learning run test`
- `npm.cmd run build:desktop`
