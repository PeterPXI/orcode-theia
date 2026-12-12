# ADR-0019: Staged normalization of conversations and sources

- Status: Accepted
- Date: 2026-12-04
- Decision owners: ORCODE product and engineering

## Context

The device-local core repository currently exposes a complete validated `OrcodeCoreState` through a small storage port. The SQLite compatibility table stores the entire state in one JSON value. That makes conversations, message ordering, source provenance, and exact-version citations opaque to relational integrity checks. Replacing the repository contract wholesale would spread database details into the domain and risk existing records.

## Decision

- Keep the existing `getData`/`setData` repository port and the validated domain aggregate.
- Add SQLite schema migration 3 for `orcode_conversations`, `orcode_messages`, `orcode_sources`, and `orcode_message_citations`.
- Normalize conversation headers/messages, source identity/version rows, and citation rows. Preserve display order explicitly with integer position columns. Citations reference both their parent message and the exact source `(id, version)`.
- Keep Journey and planning-session records in the compatibility row for this increment. The adapter stores only those residual records there; it does not keep a second copy of normalized conversations or sources.
- When an old core row exists, validate it and create a verified online SQLite snapshot before migration. Create tables, write normalized rows, replace the core compatibility row with Journey/planning residual data, delete the prior v1 core key, and record the migration in one SQLite transaction.
- At runtime, Electron main reconstructs the same validated core state from relational rows plus the compatibility residual. A state write validates first and replaces both parts in one transaction. Domain and renderer code never query SQLite directly.
- Reject duplicate conversation/message/source-version identities instead of silently dropping or merging records.

## Consequences

- Message/source provenance and ordering are stored as database records with foreign-key checks while existing domain use cases continue to use one storage contract.
- Existing JSON and compatibility data remain available through verified backups; the residual key/value bridge stays until Journey/planning and other system migrations are complete.
- The current repository replaces the normalized conversation/source collections in one transaction for each state save. That is appropriate for V1's local scale; targeted write APIs can be introduced if measured data volume warrants them.
- Restoring a schema-2 snapshot remains supported. It is readable through the compatibility path and migration 3 is reapplied on the next application start.

## Verification

- Migration tests cover a schema-2 snapshot before conversion, legacy v1 state normalization, exact conversation/message/citation/source round-trip, idempotent reopen, schema-3 backup and restore, and preservation of the pre-restore state in the safety copy.
- Full kernel/core and Academy checks remain required after changes to the adapter.

## Follow-on decision

ADR-0020 extends this staged approach with migration 4 for relational Journey and planning-session records. The compatibility row no longer stores a duplicate of these aggregates after migration 4.
