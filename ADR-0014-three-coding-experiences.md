# ADR-0014: Three integrated coding experiences

**Status:** Accepted
**Date:** 2026-12-04

## Context

ORCODE needs a small code surface inside Chat, a task-focused workspace for Journey and Academy activities, and a full IDE for broader project work and tests. Theia is a capability inside ORCODE, not a separate product window. ORCODE must remain the owner of conversations, task identity, learning progress, and assessment records.

## Decision

Provide three experiences over one ORCODE desktop shell:

1. Quick code is a code-only ORCODE overlay inside Chat/Research. It has no Explorer or terminal. Its initial version is an in-memory draft with copy support. Execution remains disabled until a safe local runtime and output contract are implemented.
2. Task Workspace embeds Theia in the existing ORCODE window and reserves a narrow ORCODE context panel. Theia owns file editing; ORCODE will pass a scoped task/project contract and own all learning records. Until that contract is implemented, the UI identifies the activity as unlinked.
3. Full IDE embeds the Theia workbench across the available content area and is the primary experience for project-wide editing and tests.

The renderer selects only the allowlisted `task` and `full` Theia modes through typed IPC. The Electron host owns one on-demand Theia backend and one embedded view. Switching modes changes that view's bounds and never creates a second application window. The ORCODE navigation owns one visible logo and labeled system list; Chat history remains a separate conversation list.

All ORCODE-owned UI uses Tailwind utility classes. Custom CSS is limited to animation keyframes. The embedded Theia workbench retains its own editor styling and behavior.

## Consequences

- The code editing experience is part of the same desktop window and the ORCODE navigation remains available.
- The quick-code surface does not claim to execute or persist snippets yet.
- The medium/task experience has visual space for task context but is not connected to Journey or Academy assignments until Workspace & Projects contracts land.
- Assessment, progress, and Journey lifecycle cannot be changed directly by Theia.
- The full IDE can remain useful independently of Chat and Journeys.

## Follow-up

Implement project identity and task context, then define the bounded local snippet runtime and attempt/submission reporting. Track acceptance and dependencies in `ORCODE_EDITOR_EXPERIENCE_PLAN.md` and `ORCODE_ROADMAP.md`.
