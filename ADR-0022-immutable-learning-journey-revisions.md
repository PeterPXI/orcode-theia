# ADR-0022: Immutable Learning Journey draft revisions

- Status: Accepted and implemented
- Date: 2026-12-04
- Decision owners: ORCODE product and engineering

## Context

The Journey planner can generate a useful draft, but learners need to refine the plan without losing what the model or learner previously proposed. Accepted learning records must also remain stable so edits cannot silently change a learner's active Journey or past progress. The UI and local SQLite adapter need one consistent revision rule.

## Decision

- Allow direct revisions only while a Journey is a draft. Once accepted, the Journey stays unchanged; changes are explored by creating a branch with its own Journey identity and progress.
- Before a valid draft edit is committed, save the complete current Journey as an immutable snapshot keyed by `(journeyId, revision)`, with its save timestamp. Then update the current Journey projection and increment its revision in the same repository write.
- Restore a saved snapshot by applying its content as a new current revision. Never replace or delete the version being restored from, and preserve source conversation, planning-session, citations, activities, and graph relationships.
- Reject invalid graphs, stale source citations, changed Journey origins, and edits to accepted Journeys before updating the state. Repository mutations and SQLite writes remain atomic.
- Add SQLite migration 6 with `orcode_journey_revision_history(journey_id, revision, saved_at, snapshot_json)`. The adapter verifies that previously stored snapshots are present and byte-for-byte equivalent on regular writes, and only appends new snapshots. This table deliberately has no cascading foreign key to the mutable Journey projection: the existing full-state adapter replaces normalized Journey rows on each write, so a cascade would erase history. The domain validator checks that each history record belongs to an existing Journey and precedes the current revision.
- Keep `OrcodeCoreState` at schema version 2 and default missing `journeyRevisions` to an empty collection for older local records. Preserve existing backup compatibility; schema-6 backups include the revision table.
- Provide a Tailwind editor for draft title, objective, outcomes, stages, and activities. Learners can add/remove/reorder stages; edit stage text/criteria; add/remove/reorder activities; and edit activity type, title, instructions, time estimate, and success criteria. Stage ordering keeps graph edges attached to stable stage IDs; removing a stage also removes only its attached edges. Activities must retain at least one success criterion. Source citations, planning/conversation identity, and other stage fields are carried through unchanged. Evidence-based completion remains a future extension.

## Consequences

- Learners can refine an unaccepted Journey and review or restore earlier drafts without overwriting historical proposals.
- An accepted Journey and its recorded progress are protected; experimentation creates a branch.
- History snapshots are device-local and included in the existing verified backup/restore workflow.
- Version history is append-only during ordinary repository writes. A whole-state reset remains an explicit storage operation outside the Journey edit workflow.
- Stage and activity content is not yet independently version-pinned for assessment because submissions and evidence are not implemented.

## Verification

- Core tests cover edit version increments, stage reorder with prerequisite-edge preservation, activity content changes, snapshot fidelity, invalid-edit rollback, restore-as-new-revision, source/planning identity preservation, accepted-Journey edit rejection, and restart persistence.
- SQLite tests cover append-only enforcement, migration-6 round-trip, restart, schema-6 backup/restore, and integrity checks.
- `npm.cmd --prefix orcode-learning run test`
- `node scripts/test-device-sqlite-migration.cjs`
- `npm.cmd run build:desktop`
