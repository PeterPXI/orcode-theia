# ADR-0011: Core-first ORCODE product and Theia boundary

- Status: Accepted
- Date: 2026-12-04
- Decision owners: ORCODE product and engineering

## Context

The previous delivery sequence prioritized Academy curriculum and treated the Theia workbench as the initial product surface. The product direction is now to make ORCODE's shared learner core the first priority: persistent ordinary chat, source-grounded research, and branching Learning Journeys. Academy students receive the same core experience. Theia remains a coding workspace integrated with projects and Journey steps.

## Decision

1. ORCODE Intelligence, Knowledge & Sources, and Learning Journey own the primary user workflows and data.
2. The first implementation sequence is local core data contracts and persistence, local-model-backed chat, sourced research, and validated Journey drafts and branches.
3. Theia is an optional, downstream workspace capability. Domain services and data contracts must not depend on Theia editor APIs.
4. Academy curricula, school setup, and student-code work remain supported but do not block the shared learner core.
5. V1 remains device-local. The model adapter connects to an on-device runtime only and rejects non-loopback destinations.

## Consequences

- The ORCODE start experience prioritizes chat, research, and Journeys over Academy or Builder navigation.
- The existing Electron/Theia runtime is reused for desktop delivery, but Theia is not the ORCODE product boundary.
- The first local model adapter may target Ollama; the Intelligence port remains replaceable so another local runtime can be added without changing Journey or conversation domain logic.
- The current Academy code and progress are preserved while curriculum expansion is paused.
- Research claims require source provenance; ordinary model responses are not labeled as verified research.
- Journey model output is a draft until the learner explicitly accepts it.

## Acceptance criteria

- A user can use the core chat flow without opening Theia.
- Core storage and domain tests run without an Electron or Theia runtime.
- Local model requests cannot be directed to a remote host.
- Journey revisions and source citations have explicit, testable ownership and version relationships.
