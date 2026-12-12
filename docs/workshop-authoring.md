# ORCODE Workshop authoring guide

## Current state

ORCODE has an authoring contract, an empty package directory, and a local validator. The package directory contains no lesson, question, or educational code. Students cannot upload or create packages.

The current student code API returns activities from the exact published curriculum release and school configuration pinned to that code. It filters disabled/unpublished curriculum versions through the existing API rules. The current importer still accepts the legacy single-program `workshops` → `tasks` JSON shape; it does not yet map the new package schema's multi-unit theory sections, environment setup, source provenance, or review metadata. A publisher adapter and an API representation for empty workshop assignments are required before these packages can be assigned to students. Do not publish a new-format JSON directly through the legacy importer.

## Package location and checking

Put one curriculum package JSON file per curriculum under `orcode-learning/workshop-packages/packages/`. Keep the JSON file in source control with the curriculum code and semantic version in its filename, for example `web-basics-1.0.0.json`. Use the schema at `orcode-learning/workshop-packages/schema/workshop-package.v1.schema.json`.

Validate one file, a folder, or the default package directory:

```powershell
node scripts/validate-workshops.cjs orcode-learning/workshop-packages/packages/path-to-package.json
node scripts/validate-workshops.cjs orcode-learning/workshop-packages/packages
npm run validate:workshops
```

The validator checks JSON Schema v1, stable identifiers, duplicate IDs, source references, review/publication prerequisites, expected-output provenance, workspace entry files, and path containment. It reports the file and JSON path for each issue. An empty package directory is valid and reports `No Content`.

## Writing a package

Start with curriculum metadata, stable IDs, version, source records, units, and empty theory/workshop lists. The schema is the field reference; do not add unrecognized fields. IDs use lowercase stable slugs and must not encode display order. `position` controls display ordering and can change without changing identity.

Each source record identifies a book and edition, chapter, and page range. Any copied excerpt must live in `sourceText` and point to one or more entries in `curriculum.sources`. Our simplified instructional explanation belongs separately in `teachingExplanation`. Never blend copied text and authored explanation into one field. Add only the languages that are actually available under `ar` and `en`.

A Workshop task keeps the prompt and requirements distinct. Completion criteria describe what the learner must demonstrate; they are not a hidden answer key. Code examples have their own language and source references, and the authored explanation remains separate from source code/text.

## Runtime, files, and verification

Declare language/version, framework names/versions, required tools, and the environment kind. Laravel or another web framework may be described in metadata, but the current runtime does not automatically install or configure that framework. Runtime support requires a later reviewed adapter and environment policy.

Workspace files are relative to the Workshop workspace. Use forward slashes, do not use drive letters, absolute paths, `.` or `..`, and make `entryFile` match one file in `workspace.files`. The validator rejects traversal and duplicate file paths. This path check does not sandbox program execution.

Leave `verification.status` as `not-provided` when no expected output is available. Use `transcribed-from-source` only when the expected output appears in a cited book passage and record those source references. Use `verified-by-running` only after running the code in the declared runtime; record the time and runtime. Never infer or invent an expected result.

## Review, publication, and privacy

New material starts in `draft`. Move it to `in-review`, then `approved` after a human review. Approved records require reviewer identity and timestamp. Add `publishedAt` only after the matching curriculum assignment is actually published. A Workshop is student-eligible only when its curriculum, unit, and Workshop are published and approved. The current package validator checks these prerequisites; it does not publish content or assign it to a school.

`authorNotes` and review notes are internal workflow metadata. They must be excluded from student payloads by the future publication adapter. Keep student-facing instructions, citations, code, and internal notes in their designated fields.

## Version compatibility

`schemaVersion: 1` is immutable. For a breaking field or meaning change, add a new versioned schema file (for example `workshop-package.v2.schema.json`) and a corresponding validator adapter. Do not silently reinterpret v1 fields. Additive optional fields may be introduced only in a backward-compatible schema revision, with old validators continuing to reject unsupported versions clearly.

## Existing integration boundary

The current code redemption response already pins a curriculum version and enabled activities to the student's school code, and existing Theia handoff remains separate. The richer package's theory/workshop hierarchy cannot be represented losslessly by the current legacy importer/API response. A future adapter must preserve stable IDs, localized content, citations, environment metadata, and publication filters when importing a reviewed package. Until then, this directory remains authoring-only and the Academy displays the no-content state.
