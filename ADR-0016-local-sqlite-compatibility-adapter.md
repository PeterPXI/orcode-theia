# ADR-0016: Local SQLite compatibility adapter

**Status:** Accepted and implemented as the V1 persistence bridge
**Date:** 2026-12-04

## Context

ORCODE V1 is a single-device desktop application. Its learner records currently use a versioned JSON device store behind a renderer-to-main IPC contract. Moving data directly into normalized domain tables before proving the native driver and migration path would put existing conversations, Journeys, source metadata, and Academy progress at risk.

## Decision

- Use better-sqlite3 13.2.0 as a production dependency, loaded only in Electron main.
- Keep SQLite SQL inside orcode-shell/device-storage.cjs. Renderer code continues to use typed IPC; domain code does not receive a database handle.
- Use SQLite's bundled file database at Electron userData/orcode.sqlite, with WAL, full synchronous writes, foreign-key enforcement, a busy timeout, and an integrity check on open.
- Track schema changes in orcode_migrations. Migration 1 creates the generic orcode_storage compatibility table. Migration 2 imports the existing JSON entries. Migration 3 normalizes conversations, messages, source versions, and message citations. Migration 4 normalizes Journey and planning-session structures. Migration 5 adds learner Journey stage progress. Migration 6 adds append-only Journey revision snapshots. Migration 7 adds the optional stage pause timestamp while unrelated legacy aggregates remain on the compatibility bridge.
- Before JSON import, copy the source bytes to a timestamped file under userData/backups, verify exact byte equality, and sync the backup. Leave the original JSON untouched. Import all entries and record migration 2 in one transaction.
- Keep the key/value table as a compatibility bridge while repository ports and remaining normalized domain migrations are implemented. Do not delete it or the legacy JSON until backup/restore and staged record migration are accepted.
- Before migrations 3 and 4 move core records, make a verified online SQLite snapshot. Perform normalized writes, compatibility-key cleanup, and migration record in one transaction.
- Keep SQLite's temporary snapshot path in the OS temporary directory to avoid deep destination paths exceeding Windows/SQLite path limits; copy the verified snapshot to the selected backup directory only after integrity validation.
- Do not add an ORM at this stage. The adapter has seven additive migrations and a narrow get/set contract; domain logic still receives a complete validated core state through its existing port.

## Driver evidence

The prebuilt N-API driver was tested in Electron 45.1.0 (Node 24.22.1, N-API 10), and created/read a SQLite table successfully. This avoided requiring a machine-local Python/node-gyp toolchain. The reusable data migration check runs in Node against isolated temporary directories and verifies backup, idempotency, integrity, and malformed-source recovery.

## Consequences

- Local persistence no longer requires an external database service and continues to work offline.
- A native package is part of the production dependency tree, so each supported packaged target must be checked before distribution.
- The compatibility table is transitional; conversations/messages/source versions/citations and Journey/planning/progress/revision-history/pause-state structures are normalized in migrations 3-7. Older Academy state and future project/assessment records still need explicit migration slices.
- The original JSON backup protects the pre-SQLite data. Verified SQLite backup/restore is implemented; packaged installer verification, interrupted-process recovery acceptance, and retention policy remain open.
- Device-local data is not automatically synchronized or portable to another installation.
- If multi-device concurrent writes become a product requirement, add a PostgreSQL adapter behind the same repository contracts rather than exposing SQLite SQL to the domain.

## Verification

- npm run test:sqlite-migration
- Electron runtime smoke: Electron 45.1.0 / Node 24.22.1 / N-API 10
- npm run test:sqlite-migration (migration-4 rollback, restore, and re-migration coverage)
- node --check orcode-shell/device-storage.cjs
