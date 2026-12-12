# ADR-0025: Device-local source import, retrieval, and citations

- Status: Accepted and implemented for the initial text-source slice
- Date: 2026-12-04
- Decision owners: ORCODE product and engineering

## Context

ORCODE's Research and adaptive Journey flows need durable source provenance without sending learner documents to a hosted service. The current product is a local desktop app with an on-device model. Link metadata alone cannot support passage retrieval or exact citations, and a generic generated citation string is not a reliable source relationship.

## Decision

- Import learner-selected `.txt`, `.md`, and `.markdown` files through an Electron native file dialog. Electron main validates that the selection is a non-empty regular UTF-8 text file no larger than 2 MiB, computes SHA-256, and returns only a basename/title, opaque local URI/identity, immutable content version, and text. It never returns the selected absolute path.
- Store user-file source records as `kind = user-file`; do not upgrade their provenance to `verified`. URLs remain metadata-only and are not fetched in this local slice.
- Normalize line endings and Unicode after verifying the original file hash. Split into fixed-size passages with stable line or line-part locators. Bind every passage to `{sourceId, sourceVersion, locator}` and treat source-version passage text as append-only.
- Persist passages in SQLite migration 8 (`orcode_source_passages`) and add an external-content FTS5 index with synchronization triggers in migration 9. Keep passage text outside `OrcodeCoreState`; dedicated typed IPC/index/search methods avoid resending the corpus on every chat save. Validate source/version metadata at the storage boundary and keep passage history append-only; do not couple passage lifetime to replacement of normalized source metadata with a destructive cascade.
- Use lexical local retrieval for Research and explicit Journey planning. Ordinary Chat remains retrieval-free. Research receives at most six excerpts and can persist citation markers only when each marker maps to a passage returned for that turn. Without a match or valid citation, clearly mark the answer as general/unverified.
- Journey planning uses relevant imported passages when the learner explicitly requests a Journey or continues an active planning session. A stage's optional `sourceRefs` must name markers supplied in that exact model request; the kernel maps them to immutable source IDs, versions, and locators before saving the draft. Journey revision snapshots preserve those pins.
- Keep Chat, Research, Journey, and source indexing in one local modular application. Knowledge owns sources/passages; the Kernel coordinates retrieval; the model owns no source identity or citation data.

## Consequences

- Learners can inspect exactly which local source version and passage informed a reply or Journey stage; source updates do not silently rewrite existing citations.
- Imported user documents and passage indexes stay in the device-local database and participate in verified backup/restore. Migrations 8 and 9 are additive for older databases.
- Lexical retrieval is bounded and deterministic, but it is not semantic search. Citation marker validation proves that a marker maps to a retrieved passage; it does not independently prove that the model's full claim is entailed by that passage.
- PDF processing, web fetching, curated ORCODE-verified source packages, semantic retrieval, and stronger claim-to-source validation require separate implementation decisions. No web URL is presented as researched evidence in this release slice.

## Verification

- Core tests cover UTF-8 content hash matching, fixed locators, matching and empty searches, reimport idempotency, and persistence across repository restart.
- Kernel tests cover research citations, rejected fabricated marker IDs, explicit general/unverified fallback, and Journey stage pins to exact retrieved source versions.
- SQLite migration tests cover passage persistence outside core state, FTS retrieval, append-only enforcement, schema-9 backup/restore, and additive upgrade from schema 5.
- `npm.cmd --prefix orcode-learning test`
- `npm.cmd run test:sqlite-migration`
- `npm.cmd run build:orcode`
