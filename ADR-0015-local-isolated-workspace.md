# ADR-0015: Device-local isolated workspace entry

**Status:** Accepted
**Date:** 2026-12-04

## Context

The learner needs a clear way to open a clean coding workspace from ORCODE without opening another application window or editing ORCODE's own source checkout by default. Theia is an embedded coding capability. Its workspace root must be selected by the desktop host rather than an untrusted renderer path.

## Decision

- Add a typed `openIsolatedWorkspace()` renderer-to-main IPC request. It accepts no path from the renderer.
- The Electron main process creates or reuses `userData/workspaces/isolated` and opens that folder in the existing embedded Theia view.
- Place the entry above the coding workspace list in Build navigation and in the File menu.
- Reuse the existing ORCODE BrowserWindow, Theia backend, and WebContentsView. Surface startup failures in ORCODE and preserve the other sections.
- Treat isolation as folder separation only. It is not an OS sandbox, does not limit process privileges, and is not approval to run arbitrary code safely.
- Keep projects, Journey task identity, and activity context in Workspace & Projects contracts; opening this folder creates no Journey, assessment, or project record.

## Consequences

- Scratch files have a stable device-local location separate from the checked-out source repository.
- The same folder can be reopened across launches, and users can access it through a visible ORCODE action.
- Security boundaries for code execution, task path scope, project registration, and assessment remain separate future decisions.
- Windows paths containing reserved URI characters must be handled safely when constructing Theia's workspace URL.

## Follow-up

The fresh desktop launch and same-window workflow are verified in `ORCODE_IMPLEMENTATION_STATUS.md`. The workspace path encoder now escapes reserved path characters. Complete project/task contracts separately before claiming the workspace is bound to a Journey activity.
