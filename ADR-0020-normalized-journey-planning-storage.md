# ADR-0020: Normalized Journey and planning-session storage

- Status: Accepted and implemented
- Date: 2026-12-04
- Decision owners: ORCODE product and engineering

## Context

SQLite migrations 1-3 established the device-local database and normalized conversations, messages, sources, source versions, and citations. The existing storage port still returned a complete validated `OrcodeCoreState`, but Journeys and planning sessions were temporarily retained in a JSON compatibility row. That left Journey structure, clarification history, and relationships to conversations and source versions outside relational constraints. The next migration must preserve existing Journey behavior and older backups while moving these records without creating competing sources of truth.

## Decision

- Keep the current validated `OrcodeCoreState` storage port and domain behavior. Electron main remains the only layer that reads or writes SQLite; no renderer feature queries tables directly.
- Add additive SQLite migration 4 for planning sessions, clarification questions and answers, assumptions, Journey roots and ordered children, exact source citations, activities, and directed Journey edges.
- Use dedicated tables: `orcode_planning_sessions`, `orcode_planning_questions`, `orcode_planning_assumptions`, `orcode_journeys`, `orcode_journey_outcomes`, `orcode_journey_steps`, `orcode_journey_prerequisites`, `orcode_journey_mastery_criteria`, `orcode_journey_step_citations`, `orcode_journey_activities`, `orcode_journey_activity_criteria`, and `orcode_journey_edges`.
- Preserve stable ordering with explicit integer positions. Preserve the domain distinction between an omitted optional collection and an explicitly empty collection with presence flags on Journey and step records.
- Enforce uniqueness of planning-session IDs, Journey IDs, activity IDs within their owning step, and the one-to-one session/Journey association. Enforce references to conversations, parent Journeys, steps, activities, and exact source versions with foreign keys. Defer parent/session foreign keys where insertion order requires it; reject missing parents, duplicate IDs, and Journey ancestry cycles before writes.
- Before migrating non-empty Journey/planning data, create and verify a SQLite snapshot. Create tables, normalize the data, remove the compatibility core key, and record migration 4 in one transaction. A failed migration leaves migration 4 unapplied and the pre-migration data recoverable.
- Reconstruct the same domain state from normalized records. `get` and `set` continue to expose the current repository contract, including conversation-to-planning-session-to-Journey links. Restored schema-2 and schema-3 backups remain supported and receive the pending additive migration on the next open.
- Place temporary SQLite snapshot files in the operating-system temporary directory, then copy the verified file to the requested backup folder. This avoids Windows path-length failures in deeply nested destination directories.

## Consequences

- Journey and planning data now has relational ownership and referential integrity without requiring changes to Chat, Journey generation, or repository consumers.
- The compatibility table remains for unrelated records such as Academy progress until their migration slices are ready; it no longer stores a second copy of core conversations, sources, Journeys, or planning sessions.
- At this ADR's adoption, migration 4 stored the current Journey revision number and structure but not revision history. Migration 5 and ADR-0021 later added learner-owned stage progress, separate from assessed evidence; migration 6 and ADR-0022 later added append-only Journey revision snapshots. Attempts and assessment evidence remain unimplemented.
- The current adapter replaces normalized core collections transactionally on a full-state write. Targeted write APIs remain unnecessary until measured local scale requires them.
- Automatic backup and restore preserve the schema version, and old supported backups are migrated forward at application startup.

## Verification

- Migration tests cover full round-trip of planning questions/answers/skips, assumptions, Journey outcomes/steps/prerequisites/criteria/citations/activities/edges, optional-versus-empty semantics, order, and session/Journey relationships.
- Failure tests verify transaction rollback, retained pre-migration snapshot, repaired-state retry, duplicate identity rejection, and no migration-4 marker after failure.
- Backup tests verify schema-2 and schema-3 restore followed by migration, current-schema backup/restore, integrity, and pre-restore safety-copy contents.
- `npm.cmd --prefix orcode-learning run test`
- `npm.cmd run test:sqlite-migration`
- `npm.cmd run build:desktop`
