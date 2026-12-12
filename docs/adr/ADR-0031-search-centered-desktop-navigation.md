# ADR-0031: Search-Centered Desktop Navigation

**Status:** Superseded by ADR-0032  
**Date:** 2026-12-10

## Context

The previous desktop sidebar exposed Chat, Research, Learning Journeys, Sources, Task Workspace, and Full IDE as six parallel destinations. The first accepted revision grouped Research, Journeys, and Sources under Search. Follow-up product review clarified that saved-source research is a chat intent and Journeys are their own learner destination; the separate Search space adds no value.

The desktop window embeds Theia as an Electron `WebContentsView`. Its native bounds must match the visible ORCODE navigation, otherwise the editor can cover the sidebar or leave unused gaps.

## Decision

- This decision is retained as a record of the initial Search-centered experiment. Its navigation choice is no longer current; see ADR-0032 for the accepted Chat-centered navigation and Journey learning flow.

## Why not replace the shell with Zed now?

ORCODE's differentiating work is not just code editing: it owns local conversations, source provenance, Journey planning, learner progress, and task-to-Journey evidence. Replacing the shell with Zed would still require ORCODE to build and integrate those product systems. A separate Zed process would also violate the one-window learning workflow; maintaining a Zed fork would introduce another large application codebase and Rust/GPUI maintenance path beside the current Electron/Theia integration. The immediate need is to correct ORCODE's navigation hierarchy, which can be done inside the existing shell. Revisit Zed as an optional editor integration only if user research shows a concrete editor capability gap that Theia cannot meet.

## Consequences

- The original Search-centered decision is superseded. Chat/Journeys/Sources/Workspace are primary spaces, and saved-source research is selected inside Chat.
- The main renderer and Electron use one navigation width formula, keeping Theia aligned when the contextual sidebar is collapsed or the window is resized.
- The shared activity rail, contextual sidebar, responsive Theia bounds, and single-window direction remain applicable.

## Validation

- Verify 64-DIP activity rail and 216–280-DIP contextual sidebar behavior at narrow, default, and wide window sizes.
- Test Electron workspace bounds for expanded/collapsed navigation in Full IDE and Task Workspace modes.
- Validate the revised shell against ADR-0032; do not reintroduce Search tabs from this superseded decision.
