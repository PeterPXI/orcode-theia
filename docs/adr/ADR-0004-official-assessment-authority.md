# ADR-0004: Authority for Official Assessment Results

- **Status:** Proposed; confirm before implementing graded code execution
- **Date:** 2026-12-01

## Context

Theia runs code locally under the learner's account. Client-reported output or exit codes can be modified and must not independently determine official academic results.

## Proposal

Use local execution for formative feedback. Until a resource-limited isolated runner is available, official practical results require instructor review or another server-validated assessment. A future hosted runner must be isolated from application secrets and other tenants, and results must bind to the exact submission and assessment version.

## Consequences

- The MVP can deliver a complete learning workflow without claiming untrusted local output as an authoritative grade.
- Institution policy must clarify which formative results are visible and what is required for official completion.
- A sandboxed runner remains a separate, dependency-aware phase rather than an unsafe shortcut.

## Decision required

Approve instructor-reviewed official results for the first pilot, or include an isolated runner in the MVP scope.
