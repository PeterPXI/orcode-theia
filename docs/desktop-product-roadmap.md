# ORCODE Desktop Product Roadmap

> **Historical reference:** This roadmap describes the original standalone Theia learning-IDE slice. The approved desktop-first ecosystem architecture and current implementation sequence are maintained in [ORCODE_ARCHITECTURE.md](../ORCODE_ARCHITECTURE.md), [ORCODE_ROADMAP.md](../ORCODE_ROADMAP.md), [ORCODE_DATABASE_DESIGN.md](../ORCODE_DATABASE_DESIGN.md), [ORCODE_SYSTEMS.md](../ORCODE_SYSTEMS.md), and [ORCODE_INTEGRATION_CONTRACTS.md](../ORCODE_INTEGRATION_CONTRACTS.md). Use those documents for current product decisions; retain this file as the history of the original Theia slice.

## Product direction

ORCODE is a self-directed software-learning and development environment for desktop. The long-term goal is to support learning any programming language and building real projects with common frameworks. The current product focus is academic curricula and academies, starting with the existing PHP and MySQL material and then adding practical project tracks such as Laravel and Node.js.

The product's advantage should come from the speed and simplicity of the complete learning loop:

1. Understand a lesson or task.
2. Open its project and relevant files in the IDE.
3. Edit and run the project locally.
4. Inspect diagnostics, output, and tests.
5. Get contextual AI guidance when needed.
6. Demonstrate understanding and resume later with progress intact.

`electron-app` is the official runtime target for this roadmap. `orbyt-app` is a behavioral reference for existing learning, editor, execution, and AI features. It is not the implementation host. Browser support and `WebContainer` are outside the current scope.

## Architectural principles

- Keep the desktop app as one cohesive ORCODE experience: Theia workbench, academy tools, project runtime, assessment, and AI.
- Make the filesystem in the opened project the source of truth for project files. Learning state and application metadata are separate from user source files.
- Keep curriculum, language support, framework setup, execution, assessment, and AI behind explicit contracts so new languages do not require redesigning the core.
- Build language and framework support as capabilities, not assumptions tied to one PHP course. A capability declares its file types, diagnostics, runtime requirements, run strategy, and available assessment methods.
- Keep learner-facing examples intact. Progressive hints guide challenge work; they must not hide a worked example that is intentionally part of a lesson.
- Require explicit user action before applying broad AI edits or running commands that were not requested by the current task.
- Measure startup, project-open time, save reliability, run latency, assessment correctness, and AI latency as product quality signals.
- Keep Theia/Monaco as the code-authoring surface, not as the product's domain boundary. Academy, assessment, runtime, and future AI features must consume editor and workspace context through ORCODE-owned contracts. Theia Tasks are the initial run adapter; language and framework profiles should be introduced behind the planned runtime capability registry.
- Use ORCODE's monochrome identity: black, white, and neutral grays. Preserve clear contrast and readable code rather than adding accent colors.

## Editor foundation and integration gate

Before adding AI editing or more language runtimes, preserve one reliable project loop across Academy and Builder: open a project, edit and save files, run a project task with explicit user intent, and return the result to the active project context. A project switch must not publish stale editor state, and a save-all response must not claim success while any open editor remains dirty. New file creation must remain inside real workspace directories rather than following symbolic links outside the project.

Use Theia's existing editor, language-plugin, terminal, workspace, and task capabilities as the desktop foundation. Add ORCODE-owned contracts around active-editor context, project identity, runtime profiles, and assessment results as those systems are built; keep legacy host messaging as an adapter rather than a dependency of the learner journey.

## System boundaries

```text
Theia Desktop Workbench
  ├── Builder: project explorer, editor, terminal, run/debug, preview
  ├── Academy: courses, units, lessons, workshops, tasks, assessments
  ├── AI tools: quick help, guided mentor, project agent
  └── ORCODE core services
       ├── Workspace and filesystem
       ├── Curriculum and learner progress
       ├── Language/framework capabilities
       ├── Runtime and process supervision
       ├── Assessment and results
       └── AI gateway and permissioned tools
```

The current Theia message bridge is useful for the existing host integration, but new product features should depend on typed internal services. Do not make the Academy or AI require an iframe parent or a running legacy ORCODE host.

## Delivery phases

### Phase 1 — Desktop foundation and first real curriculum slice

- Confirm Electron as the only release target for current work and establish one desktop launch/build workflow.
- Apply the monochrome theme across ORCODE-owned surfaces and use the supplied ORCODE wordmark and OR mark consistently.
- Keep the Builder's project navigation, editor, save state, and run-task entry points usable from the standalone desktop app.
- Replace the static learning placeholder with a curriculum browser that loads the existing PHP/MySQL unit, workshops, tasks, explanations, snippets, and safety notes.
- Let a learner explicitly create/open a task's example files under a dedicated folder in the selected project. Never overwrite existing learner files silently.
- Add curriculum format validation and document how future tracks are added.

**Exit criteria:** Electron builds successfully; the PHP/MySQL unit is browsable; opening a task creates or reuses its example files without data loss and opens them in Theia; the same files remain visible to normal project tools.

### Phase 2 — Workspace and curriculum contracts

- Define versioned types for workspace identity, course/unit/workshop/task, active file, lesson session, assessment request/result, and progress.
- Separate curriculum content from widget rendering and add schema validation for imported curriculum files.
- Add a desktop workspace service with a single file authority, change notifications, save status, and project lifecycle handling.
- Track active lesson and task independently from the current editor tab, while allowing both to exchange context through services.

**Exit criteria:** UI components do not read arbitrary files or maintain competing project copies; curriculum data can be validated before it appears; restart restores the selected project and lesson state.

### Phase 3 — Learning journey and progress

- Turn task data into a lesson flow: objectives, concept explanation, worked examples, practice brief, safety notes, and assessment.
- Support task navigation and learner-selected examples without losing the active project or editor state.
- Add local desktop persistence with migrations for course position, attempts, hint usage, assessment results, and completion.
- Design the progress repository so optional account synchronization can be added later without making cloud accounts a prerequisite for local learning.

**Exit criteria:** A learner can close and reopen ORCODE and resume the same task with their files and progress intact; repeated completion does not duplicate rewards or corrupt history.

### Phase 4 — Runtime and framework support

- Create a runtime capability registry for runtimes and framework profiles. Start with PHP/XAMPP for the current course, then add Node.js projects and Laravel setup.
- Supervise child processes: working directory, environment, logs, exit code, cancellation, startup/readiness checks, timeouts, and cleanup on app exit.
- Run tasks from the project root and surface diagnostics with file and line references where possible.
- Add framework templates and setup checks as separate profiles, so Laravel, Node.js, and later stacks can evolve independently.
- Keep destructive database exercises isolated to clearly identified local training projects and warn before destructive operations.

**Exit criteria:** PHP training tasks run against the intended local environment; a Node.js starter can install, run, stop, and report errors; closing the desktop app leaves no supervised child process running.

### Phase 5 — Assessment and feedback

- Define assessment types: static code checks, language diagnostics, command execution, HTTP checks, and database checks.
- Return structured results with passed checks, failed checks, useful feedback, score, and next task.
- Keep assessment deterministic and authored by curriculum where possible. Use AI to explain results, not to silently decide correctness.
- Add regression fixtures for valid, invalid, edge-case, and malicious project inputs.

**Exit criteria:** assessment checks the declared behavior, not merely the presence of guessed text; errors explain what failed; running an assessment cannot escape the selected project or its configured runtime sandbox.

### Phase 6 — AI assistance integrated with learning and building

- Add a secure AI gateway that supports streaming, cancellation, model routing, cost/latency telemetry, and provider error handling.
- Build distinct tools: explain selection, explain diagnostics, guided hint, debug run output, generate practice questions, propose file edits, and project-level planning.
- Pass only relevant, bounded context: task objectives, active selection, selected files, diagnostics, and latest run result.
- Keep Learn behavior Socratic and gradual; keep Builder behavior productive and direct.
- Present multi-file edits as reviewable diffs and scope tools to the open workspace. Do not run AI-proposed commands without clear user intent.
- Store provider credentials using an OS-protected credential store; never copy the legacy browser `localStorage` key pattern.

**Exit criteria:** AI streams and cancels reliably; task context is correct; code changes are reviewable; secrets do not appear in project files, logs, or plain application settings.

### Phase 7 — Product hardening and release

- Run complete desktop journeys for PHP, Laravel, and Node.js on supported Windows configurations.
- Test clean install, upgrade, reopening projects, offline curriculum use, corrupt local state recovery, and process cleanup.
- Measure cold launch, project open, save, run-to-ready, assessment, and AI first-token latency.
- Review licenses for Theia and every packaged extension; minimize and pin release dependencies.
- Produce signed desktop installers and preserve local projects and learner progress across upgrades.

**Exit criteria:** release candidates pass the complete learning loop, performance budgets are met, data survives upgrade/rollback tests, and extension/runtime licenses are reviewed.

## Current implementation slice

The Electron app now includes the first PHP/MySQL curriculum browser, creates and opens example files in the active project, runs CLI-compatible PHP examples in a Theia terminal, and stores the current lesson, manual completion marks, and recent PHP run attempts in workspace-local storage. HTTP/form examples are identified as requiring a local web-server preview, and examples containing common database write/delete statements ask for confirmation before execution. This is the learning-loop foundation; it does not yet provide web preview, deterministic code assessment, an isolated database sandbox, supervised process cleanup on app exit, Laravel/Node.js profiles, or AI tools.

## Not in current scope

- Browser IDE, browser-hosted Theia, WebContainer, or web deployment work.
- Replacing the product with the older Monaco host application.
- Teacher dashboards, institution administration, subscriptions, and analytics before the individual desktop learning loop is dependable.
- Treating any future feature described in the project brief as already implemented.
