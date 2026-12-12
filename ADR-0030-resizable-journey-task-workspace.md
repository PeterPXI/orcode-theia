# ADR-0030: Resizable Journey Task Workspace

**Status:** Accepted for the V1 desktop experience  
**Date:** 2026-12-07

## Context

The Task Workspace combines an embedded Theia editor with ORCODE-owned Journey instructions, runner controls, output, and submission evidence. A fixed-width task panel can crowd out the editor on smaller screens, while hiding the task context entirely makes the activity loop harder to follow. The two surfaces must remain adjacent and synchronized inside one ORCODE window.

## Decision

- Keep a single embedded Theia `WebContentsView` and an ORCODE task panel in the existing application window. The panel is resizable from a keyboard-accessible vertical separator or through Compact, Balanced, and Focus size presets.
- Use a 400-DIP default panel, clamp expanded panel width to 240–640 DIPs, preserve at least 360 DIPs for the editor where the application window allows it, and collapse the panel to a 64-DIP task rail. A 12-DIP gutter belongs to the resize handle and is excluded from Theia's bounds. The shell's expanded navigation occupies a 64-DIP activity rail plus a responsive 216–280-DIP contextual sidebar; collapsing that sidebar leaves the 64-DIP activity rail.
- Store the learner's width and collapsed preference in renderer-local storage. Send the same validated preference through `orcode:workspace:task-panel-layout`; Electron main computes Theia view bounds and clamps them against the actual window dimensions. Theia positioning uses the same responsive navigation formula as the Tailwind shell. Resizing the application window or collapsing the ORCODE sidebar recalculates the usable editor width without overlapping the controls.
- Expose a typed `focusCodingWorkspace` action in the preload bridge. The task panel offers a direct focus control and sends focus to Theia after creating a starter file so editing stays adjacent to the task workflow.
- Style ORCODE controls with Tailwind. Configure Theia's existing Dark (Theia) theme with a restrained ORCODE palette: near-black editor/workbench surfaces, gray text and borders, purple focus/selection/status accents, and distinct violet, green, blue, amber, and teal syntax colors. Keep both browser and Electron Theia configuration aligned.

## Consequences

- Learners can prioritize instructions or code space without losing either surface. Keyboard operation, collapse, and direct editor focus complement pointer resizing.
- Task identity, execution, progress, and submission semantics remain unchanged; Full IDE is not narrowed by task-panel preferences.
- Width preferences are local presentation settings, not shared curriculum or learner progress data. The task panel does not change database schema.
- At the minimum supported window size, the panel is constrained before it consumes the minimum editor viewport. OS window bounds remain authoritative; a panel preference cannot force the Theia view outside its content bounds.

## Validation

- Unit tests cover panel-size normalization, responsive navigation geometry, Task vs Full workspace geometry, the minimum editor width at the minimum window size, collapsed panel and sidebar layouts, and invalid IPC values.
- Build the renderer and both Theia targets; parse both Theia package configurations.
- In the desktop window, verify dragging in both directions, keyboard resize, each preset, collapsed/expanded restore, window resizing, sidebar collapse, editor focus, starter creation, and no overlay/second window.
