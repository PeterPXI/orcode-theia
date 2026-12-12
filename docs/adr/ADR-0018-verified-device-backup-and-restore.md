# ADR-0018: Verified device-local backup and restore

- Status: Accepted
- Date: 2026-12-04
- Decision owners: ORCODE product and engineering

## Context

ORCODE V1 stores conversations, Journeys, sources, and learner state on one device in Electron's SQLite database. The previous JSON source has a verified import backup, but users also need a portable snapshot and a recoverable way to restore it. Backup must remain local, avoid partial copies of a live database, and never silently replace user data.

## Decision

- Use SQLite's online backup API from Electron main to create a transactionally consistent snapshot. Do not copy the live SQLite file directly while it may have WAL activity.
- Store user-exported snapshots as `.orcode-backup` files. Validate SQLite integrity, the supported ORCODE migration range, expected data table/key shapes, and saved JSON values before offering a restore.
- Surface native save/open dialogs through a narrow typed preload contract. The renderer does not receive filesystem or SQLite access.
- Never overwrite an existing user-selected backup file. Report its path, byte size, schema version, and SHA-256 after verifying it.
- Before restore, present the selected file's path, size, and hash and require an explicit user action. Revalidate after confirmation, stage the restore beside the active database, and compare the staged hash and size with the selected backup.
- Before replacing the active database, create and verify a separate automatic pre-restore safety backup. Checkpoint and close SQLite, replace the file, reopen it, and run integrity/schema validation. Recover the safety copy if replacement leaves an invalid active database.
- Reload the ORCODE renderer after successful restore so in-memory repositories use the restored state.
- Keep backup encryption, automated schedules, retention policy, and packaged-installer recovery acceptance as future decisions. Backups are private local data files in this release.

## Consequences

- Users can create a portable database snapshot and restore a verified snapshot without a cloud service.
- Restore may require space for both the selected file and a safety copy. It briefly closes the local database and reloads the renderer.
- The adapter currently stores a compatibility key/value schema. Backups retain that schema and must not be treated as a substitute for normalized-domain migrations or installer-level recovery validation.
- Exported files contain the local database contents; users must protect them as they would other private learning data.

## Acceptance evidence

- The isolated SQLite migration check verifies snapshot contents/hash, no-overwrite behavior, restore equality, safety-copy contents, rejection of a malformed snapshot, and unchanged active data after rejection.
- Packaged Windows restart/recovery behavior remains a Phase 1 release gate.
