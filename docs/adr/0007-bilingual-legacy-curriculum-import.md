# ADR 0007: Import bilingual legacy curriculum into one version

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

The existing PHP unit is authored as Arabic JSON, while its English learner-facing copy is a separate TypeScript object keyed by workshop and task IDs. The new curriculum model must retain both languages in versioned structured data and preserve source provenance without executing legacy application code.

## Decision

- Import Arabic source content and English translations into the same unpublished `CurriculumVersion` snapshot.
- Store locale-specific activity fields under `content.translations[locale]`; keep each translation pinned to the same activity identity and version as the Arabic source.
- Match workshop/task translations by stable source IDs and reject missing or extra activities.
- Parse the TypeScript source as a static literal with the TypeScript compiler AST. Do not evaluate or execute the legacy source.
- Store per-source locale hashes and a combined revision hash. Mark source material and translations unreviewed until ORCODE curriculum reviewers approve them.
- Keep the importer idempotent and dry-runnable; a source change creates a new draft release and never publishes automatically.

## Consequences

- Learners can receive language-specific content without the client owning or hardcoding curriculum copy.
- TypeScript source parsing uses the workspace Node/TypeScript toolchain; operators can also supply an equivalent JSON translation.
- Publication remains gated on reconciliation and human review, including code safety notes and translation quality.
