# ORCODE Editor Experience Plan

Updated: 2026-12-10

## Product boundary

Theia is ORCODE's embedded coding capability. Chat, Research, Learning Journeys, source provenance, learner progress, and task records remain ORCODE-owned. The Electron host embeds one Theia runtime in the same ORCODE window. The integration is local-first and does not depend on an ORCODE cloud service.

## Chat entry into learning

Chat is the primary learning entry point. Its composer offers three intents in place: **Quick answer** for a focused explanation, **Saved-source research** for an answer checked against local Knowledge and cited, and **Learning Journey** for a guided mastery plan. Research intent uses the existing conversation/kernel pipeline to retrieve and validate exact local citations. Journey intent is persisted with the learner's goal and routed through the existing clarification and draft workflow. The transcript displays an intent label and the learner's original question or goal. No separate Search or Research page is needed; Sources remains the local library for importing and managing references.

Provider and model selection live in the Chat header popover, while a gear at the bottom of the activity rail sets the default provider for the whole app. Both controls share one device-local preference; Google AI Studio is the first-run default, with OpenRouter and local Ollama also available. Provider keys stay in the operating system credential store.

## Three coding experiences

| Experience | Current purpose | Current state |
|---|---|---|
| Quick code | Short code snippets in Chat that do not need project files | Draft and copy only; it is intentionally not wired to the task runner. |
| Journey mini exercise | Short lesson practice inside one Journey stage | Compact ORCODE-owned JavaScript/Python code surface with syntax colors, line numbers, indentation/pairing shortcuts, and Ctrl+Enter. It presents the pinned worked example first, checks its output separately, then switches to a learner exercise with progressive hints. It returns practice feedback only and does not create task evidence or stage completion. It intentionally does not boot a second Theia workbench. |
| Task workspace | Implement a specific Journey code challenge or project | Opens the exact activity revision in embedded Theia, with Explorer/editor and an ORCODE task panel for stage objective, lesson context, example code, instructions, local execution, attempts, self-review, submission, and Journey return. Starter files use the pinned activity starter when available. |
| Full IDE | General project work, larger tests, and developer tools | Reuses the same embedded Theia view and ORCODE window. It is not linked to Journey submissions. |

## Desktop navigation and information architecture

The shell uses a compact activity rail for **Chat**, **Journeys**, and **Workspace**. **Sources** opens from the top bar so the reference library does not take a permanent rail slot. Chat and Workspace retain their contextual sidebar; Journey and Sources pages hide that wide sidebar to give the document and library more room. Chat owns ordinary conversation, saved-source research, and Journey planning modes; its history includes each conversation mode. There is no separate Search or Research destination. Workspace places **Open isolated workspace** first, followed by Task Workspace and Full IDE. The ORCODE wordmark appears once in the contextual sidebar when that sidebar is shown.

Journey detail follows the Laravel documentation page structure: an outline lists the overview and stages, the center displays one overview or numbered stage, and a second outline jumps to the current page's sections. The active section tracks scrolling. Below desktop width, the side outlines collapse and a stage selector remains. A Journey whose title is Arabic uses an RTL reading layout and Arabic labels; English titles, section numbers, and programming identifiers are direction-isolated. The stage number sits above its title instead of sharing a bidi-sensitive row. The mini editor and output panes always remain LTR inside the RTL lesson. Arabic section labels do not inherit English uppercase or letter spacing. Other learner-authored and generated fields use HTML dir=auto to keep mixed-language paragraphs readable.

When visible, the contextual sidebar is 64 DIPs plus a sidebar clamped from 216 to 280 DIPs (responsive to 20% of the window width). Journey and Sources views use only the 64-DIP rail. Electron uses the same width formula to position embedded Theia, so the editor begins after the visible navigation and does not cover it. ORCODE-owned shell styling remains Tailwind-only; custom CSS remains limited to animation keyframes.

## Adjustable task/editor layout

The Journey Task Workspace keeps Theia and ORCODE task context visible side by side in one window. The task panel defaults to 400 DIP and can be dragged from an accessible 12-DIP splitter, resized with Left/Right arrows, set to min/max with Home/End, or switched among Compact, Balanced, and Focus presets. Expanded width ranges from 240 to 640 DIP; the layout reserves at least 360 DIP for Theia when the window permits. Collapse leaves a 64-DIP task rail with quick expand, Journey return, and editor-focus controls. The saved local preference restores when Task Workspace is reopened. A dedicated Focus editor action restores keyboard input to Theia; creating a starter file also returns focus to the editor.

Theia's browser and Electron builds share an ORCODE-tuned Dark (Theia) palette: near-black work surfaces, readable neutral text, purple focus/selection accents, and distinct syntax colors. ORCODE shell controls remain Tailwind-based; no additional stylesheet is introduced.

## Ownership and API boundary

- ORCODE creates and versions Journey content. A coding activity handoff is `{ journeyId, journeyRevision, stepId, activityId }`; it must never silently resolve to newer content.
- A small practice activity may include `codeExercise` (`language`, `starterCode`, exact `expectedOutput`) in that immutable Journey revision. The renderer submits only the learner's current code and pinned activity reference; trusted Electron main obtains the expected output from the stored revision and returns pass/fail plus bounded output. This is distinct from a Theia task run/submission. The mini runner has a timeout/output cap but no OS sandbox.
- A code exercise may additionally contain `workedExample` (`code`, exact `expectedOutput`, `walkthrough`) and progressive `hints`, stored inside the existing revision-pinned exercise JSON. IPC chooses the example/practice target, then main resolves the matching expected output from that exact revision; renderer input cannot override it.
- Electron main validates the current local Journey and runs a selected file in its task directory through a fixed runtime allowlist. The renderer does not receive filesystem or process access.
- Theia owns editing and project-file presentation. ORCODE owns task identity, instructions, attempt history, learner confirmation, submission records, and stage progression.
- Journey writes use the renderer's single cached `OrcodeCoreRepository`. Electron main validates and executes, then returns a bounded result; it does not write Journey state. This avoids stale-cache overwrites between repository instances.
- Task attempts and submissions are device-local and pinned to the exact Journey revision and activity. The learner reviews each success criterion before submission. This first release records a self-check, not an assessment score or mastery verdict.
- Local execution supports JavaScript (`.js`, `.mjs`, `.cjs`), Python (`.py`), and PHP (`.php`) when that runtime is installed. The runner uses `shell:false`, an explicit selected entry file, bounded task sources, a 10-second default timeout, cancellation, and a 64 KiB output limit. This is not an operating-system sandbox: code runs with the learner's Windows account. The UI warns the learner before execution.
- Quick code and Full IDE do not inherit Journey-task execution permissions. Academy tasks, a durable named-project registry, and restricted OS-level execution remain future work.

## Complete Journey task workflow

1. The learner accepts a Journey, starts an unlocked stage, and opens a code challenge or project.
2. Electron resolves the exact Journey revision, creates or reuses a deterministic per-activity local folder, writes `ORCODE_TASK.md` only if absent, and opens that folder in the existing embedded Theia view. When an existing Theia view changes workspace path, the document must reload so Explorer adopts the activity folder rather than retaining an earlier unlinked workspace.
3. Only after the editor handoff succeeds, the renderer starts a newly ready Journey stage. If either action fails, the learner stays in the Journey and no false progress is saved.
4. In Task mode, the learner opens or creates a starter file, edits it in Theia, chooses one supported entry file, and runs or cancels it from the ORCODE task panel. Bounded output and exit status appear in that panel, and every attempt is persisted locally.
5. A failed, timed-out, cancelled, or output-limited attempt cannot be submitted. After a successful run, ORCODE checks that the supported task files still match that run's hashes, requires the learner to acknowledge every criterion, then records an immutable submission snapshot with the exact run and source hashes.
6. The learner returns to the same Journey detail. A stage containing code activities cannot be completed until each such activity has a submission for the current Journey revision. Completing all stages marks the Journey locally complete; this does not grade the work.

## Phased implementation

### E0 — Single-window experience shell — implemented

The ORCODE shell uses one activity rail, a contextual sidebar only where it helps navigation, and one top bar. Chat contains quick answers, saved-source research, and Journey planning. Sources opens from the top bar; Search is not a separate destination. Task Workspace and Full IDE reuse the existing embedded Theia view. Journey content is split into an overview and one stage page at a time, with hierarchical numbering and a compact top contents selector. Journey and Sources hide the wide contextual sidebar. Journey plans now separate curriculum mapping from batched lesson authoring. Tailwind utilities own ORCODE styles; custom CSS remains limited to animation keyframes.

**Acceptance:** Chat stays available without Theia; workspace transitions remain inside one window; the editor does not overlap ORCODE navigation or the task panel; failures return to ORCODE without losing learner state. Task/editor resizing works by mouse and keyboard, respects minimum editor space, persists locally, and remains usable when either panel is collapsed.

### E1 — Revision-pinned Journey handoff — initial slice implemented

The handoff validates active Journey, exact revision, activity type, and stage availability. Each task uses a deterministic local folder and non-overwriting task guide containing the pinned objective, lesson context, worked example, instructions, and criteria. Matching-language starter code comes from that immutable activity revision. The renderer marks a newly ready stage in progress only after Theia opens.

**Remaining:** Durable named projects, project-root selection and scopes, path rename/recovery, and Academy assignment identity.

### E2 — Journey task execution and evidence — first end-to-end slice implemented

The local runner lists supported files, creates non-overwriting JavaScript/Python/PHP starters (preloaded from matching Journey mini-exercises when available), captures bounded run results and source hashes, supports cancel/timeout, and rejects out-of-folder paths and symlink traversal. Electron IPC gates operations against the active task and current Journey revision. ORCODE stores attempt/submission evidence in the core state; a new additive domain-schema version keeps the existing SQLite key recognized by the normalized adapter. SQLite schema 10 separately persists Journey completion timestamps; schema 11 persists optional mini-exercise JSON with each normalized activity and retains a verified pre-migration snapshot when saved Journeys exist. Worked-example and hint data are compatible additions inside that existing JSON payload.

**Remaining:** An OS-level sandbox or restricted user, process-tree termination on Windows, automated task tests/rubrics, criterion-level feedback, assessment-version records, skill evidence, and analytics. Until the execution sandbox is added, this remains a local development/test feature and must not be described as safe for untrusted code.

### E3 — Assessment and model-guided feedback — pending

Add versioned rubrics, trusted test execution, criterion-level feedback, skill evidence, and an optional learner-invoked AI tutor response to the current code/run. Preserve a clear distinction between deterministic output checks, learner-reported self-checks, successful process exit, and evaluated learning outcomes. Tutor advice may not write files, an assessment result, or a mastery fact. Do not add reminders until local scheduling and learner controls are specified.

### E4 — Quick code lifecycle — pending

Decide whether short Chat snippets remain copy-only or become their own saved, bounded activity. If execution is enabled, it needs a separate scratch context and the same security review; it must not silently create a Journey task or duplicate evidence.

### E5 — Full IDE validation and packaging — pending

Validate workspace recovery, installed runtimes, terminal behavior, offline distribution, and platform-specific permissions. Full IDE runs are project activity only; they do not count as Journey submissions unless the learner explicitly opens a linked task.

## Complete workflow verification plan

1. **Handoff and access:** Verify exact current revision opens in one ORCODE window; reject draft/inactive Journeys, stale revisions, unsupported activities, locked/paused stages, wrong task context, and a failed Theia startup without progress mutation.
2. **Workspace integrity:** Verify deterministic reopen, learner edits to `ORCODE_TASK.md` are not overwritten, starter files never overwrite existing work, traversal is rejected, symlinks cannot escape the task root, and unsupported extensions cannot run.
3. **Execution:** Verify selected Node success and nonzero failure, missing runtime recovery, timeout, cancel, output cap, no shell interpolation, no concurrent duplicate run, and attempt persistence after app/repository restart.
4. **Submission:** Verify failed or stale runs cannot submit; any source-file change after a successful run requires rerun; incomplete criteria, duplicate submission, paused stage, and wrong revision are rejected; successful submission captures the run ID, every supported source-file hash, all criteria, and optional learner note.
5. **Journey progression:** Verify coding stages remain blocked until every coding activity has a submission at the current revision; non-coding stages remain usable; completing the final stage persists `completed` and `completedAt`; branch, backup/restore, and restart preserve their own state.
6. **Experience and failure recovery:** Verify Return to Journey opens the same detail and refreshes status; switching to Chat/Research hides the embedded Theia view without spawning another window; editor/runtime/storage errors remain recoverable and never imply completion.
7. **Task/editor layout and root:** Drag the splitter both ways; use arrow keys and Home/End; test all three presets; collapse/restore; resize the main window and navigation rail; verify Theia never overlaps the task panel and the last width restores after switching away and back. Open a Journey task after an unlinked workspace and confirm Theia Explorer and the Task panel point to the same activity folder. Confirm the task panel can return focus to the editor and starter creation focuses Theia.
8. **Automated suite:** `npm.cmd run test:task-layout`, `npm.cmd run test:task-execution`, `npm.cmd run test:journey-workspace`, `npm.cmd --prefix orcode-learning run test`, `npm.cmd run test:sqlite-migration`, `npm.cmd run build:desktop`, syntax checks, and `git diff --check`.

## Explicit limits

The first task runner is not OS-isolated. It has no memory/CPU quota, no process-tree job object, no network isolation, and only captures standard output/error. JavaScript/Python/PHP runtimes must already be installed and available on PATH. It is not a test framework or grader. Full IDE and Quick code are not part of this Journey execution contract.
