# ORCODE Roadmap

Updated: 2026-12-10

ORCODE V1 is a local desktop learning product. Chat, source-grounded research, and branching Learning Journeys form the core. Theia is an integrated coding capability, not the product shell. The roadmap uses one sequence so system plans and implementation status do not diverge.

## Product and engineering rules

- Keep one local modular application with explicit domain ownership; do not split a single-device product into microservices.
- Keep learner records, projects, and curriculum packages on the device. Google AI Studio is the initial provider preference; learners may also choose local Ollama or OpenRouter. Optional OpenRouter and Google AI Studio providers require explicit selection and a clear disclosure of the conversation/context sent; encrypt credentials with OS-backed storage and keep them out of application records. Google test models are fixed to the free-tier allowlist, but test projects must have billing disabled because free-tier models can be billable on a billing-enabled project. Do not add ORCODE cloud services or cross-device sync to V1.
- Keep the Electron preload typed and narrow. Renderer code cannot access Node, persistence files, or Theia APIs directly.
- Use Tailwind utilities for ORCODE-owned interface styling. Authored CSS is limited to animation keyframes. Keep Theia workbench styling separate.
- Make data changes additive, back up before migrations, and prove recovery before replacing existing learner data.
- Complete connected workflows and permission checks; compilation alone is not product acceptance.

## Phase 0 — Architecture and preservation

**Systems:** Product architecture, local data ownership, identity and Academy boundaries.

**Objective:** Agree ORCODE's ownership model, local-only V1, ORCODE Super Admin-only school management, versioned curricula, and the Chat-centered quick-answer/sourced-research/Journey product direction.

**Status:** Architecture, database concept, system boundaries, integration contracts, ADRs, and editor experience plan are in the repository. Legacy Academy and Theia work is retained. Existing JSON records remain the migration source.

## Phase 1 — Desktop and data foundation

**Systems:** Desktop Shell, ORCODE Kernel, local identity, local persistence, local model adapter.

**Implemented:** ORCODE Electron shell, local Tailwind build, typed preload APIs, repository boundary, local-model loopback adapter, shared Chat/Journey foundation, and an Electron-main SQLite adapter with versioned migrations, backup-first JSON import, relational conversations/messages/source versions/message citations/Journeys/planning sessions, and verified local backup/restore. The native driver has been smoke-tested in Electron 45, and isolated migration tests cover import, normalization, rollback, backup/restore, and recovery behavior.

**Remaining:** Verify migration and backup/restore recovery in the packaged Windows installer and complete an installed local-model workflow check. Migrations 4-6 normalize Journey/planning-session aggregates, learner stage progress, and immutable Journey revision snapshots through the existing repository port. Restoring older supported backups reapplies pending migrations before the UI reloads. Verified SQLite backup/restore includes integrity/schema/data/hash validation, explicit restore confirmation, and an automatic safety backup. Keep the original JSON and compatibility table until remaining legacy migrations and packaged recovery are accepted. SQLite is selected for the current single-device/offline product; retain a persistence port so PostgreSQL can be considered if shared remote writers become a product requirement.

**Acceptance:** App starts without Theia or an external database service; renderer has no direct file/database access; profile, conversations, sources, and Journeys survive restart; migration preserves an exact verified backup, does not overwrite newer records on reopen, malformed data is reported without replacing it, and a selected verified device backup can be restored after confirmation with a recoverable pre-restore copy.

## Phase 2 — Local Chat and Learning Journeys

**Systems:** Conversation & Intelligence, Local Model Provider, Learning Journey, Local Persistence.

**Implemented:** Conversation history and prompt persistence, local model discovery/selection, retry after model failure, explicit Chat-to-Journey and saved-source-research intent routing, persisted clarification sessions, learner preferences and skipped-answer tracking, schema-validated mastery drafts with measurable outcomes and detailed stages/activities, draft editing with append-only revision snapshots and restore-as-new-revision, draft review/acceptance, and immutable branching. Journey generation now starts with a compact curriculum map and then expands lessons in two-stage batches; ORCODE validates each response and the assembled Journey before committing a single draft. Programming activities retain a runnable worked example, walkthrough, progressive hints, starter code, and expected output in the exact Journey revision. The mini panel runs the worked example and the learner's related practice separately; output is feedback, not assessment. The Journey library starts planning in Chat and presents an overview plus one stage per page with a navigable outline and hierarchical section numbering. It supports adding/removing/reordering stages and activities, editing stage criteria/activity instructions, version history, and learner progress. Activity resolution requires an exact Journey revision, stage, and activity ID; historical resolution returns matching immutable content and exact source citations rather than the latest projection. Reordering keeps prerequisite links attached to stable stage IDs; removing a stage clears connected edges. Learners can pause/resume an active stage locally; pause preserves its start time and does not mark it complete. Directed Journey edges lock dependent stages until prerequisites are completed; progress and pause state resume after app restart and never act as a score or mastery decision. Search is not a standalone app space; source-based Research is selected inside Chat.

**Optional provider extension:** Chat can connect OpenRouter or Google AI Studio, save its key encrypted via Electron `safeStorage`, and route quick-answer, saved-source-research, and Journey workflows through the selected provider. Google AI Studio is the first-run provider preference; the learner still connects and chooses a provider before use. Google model discovery intersects Google's API list with three ORCODE-approved free-tier model IDs. Auto routing sends Journeys to Gemini 4 Hydrogen, sourced research to Gemini 3.8 Flash, and regular Chat to Gemini 3.5 Flash-Lite; quota/capacity responses and truncation can fall through sequentially to another listed model. Journey mapping requests up to 6,000 output tokens; lesson expansion requests up to 9,000 tokens for batches of two stages, bounded by the selected provider/model's limits. Journey contracts support 5–6 stages by default, up to 8 for broad goals, and up to 12 for comprehensive mastery paths. Ordinary Chat asks for 2,048 and saved-source research for 4,096. The UI warns that Google receives the prompt and relevant source passages, free-tier content may improve Google's products, and billing-enabled projects may incur charges. The API key is encrypted outside application records. Mocked Gemini routing tests pass; live Google credentials and a learner-authored full Journey check remain dependencies.

**Chat presentation:** Assistant replies render as safe Markdown with headings, lists, inline code, copied code fences, reply-copy feedback, and preserved source citations. Raw model HTML and remote images are blocked. The composer grows up to a fixed height and exposes send shortcuts and its input limit. This is a presentation layer only; it does not create tasks or execute code.

**Remaining:** Add Journey-wide suspend/restore controls and evidence-backed assessment. Task self-check submissions now gate stage completion but do not grade work or determine mastery. Verify the complete Chat -> clarify -> draft -> revise -> accept workflow with a live provider when available. AI output must pass domain validation, and a model answer alone cannot mark a learner as having mastered a skill.

**Acceptance:** Questions are asked only when a missing answer would change the plan; learners can skip questions and review any assumptions. A generated Journey remains an editable draft until acceptance; saved revisions cannot be overwritten, restore appends a new revision, branches leave their parent unchanged, and learner stage progress reloads after restart; assessed evidence remains distinct from self-reported completion; invalid model output is recoverable and cannot become an active Journey. Provider selection must be explicit, remote context disclosed, credentials remain OS-encrypted and absent from renderer/app records, free-model availability is rechecked before each completion, and a failed request preserves the prompt for retry. Google Auto routes by task and falls back only on retryable quota/capacity/truncation cases. Rendered model content must not execute HTML, fetch remote images, or run code; copy controls must preserve exact text.

## Phase 3 — Knowledge and sourced research

**Systems:** Knowledge & Sources, Conversation & Intelligence, Local Index.

**Implemented initial slice:** Import user-approved UTF-8 `.txt`, `.md`, and `.markdown` documents through a native file picker; enforce the 2 MiB limit; store SHA-256 content versions and append-only line-addressable passages in SQLite migration 8, with an FTS5 index added by migration 9; retrieve locally for Research and explicit Journey requests through a bounded database query; validate model citation markers against current results; and pin source versions/locators into Journey stages. Passage content stays outside the frequently saved conversation state and crosses IPC only through typed index/search operations. Regular Chat remains retrieval-free unless Journey planning was explicitly requested. User files remain user-provided sources, not ORCODE-verified material.

**Remaining:** Test the interface with an installed local model; improve retrieval quality and citations for multi-claim responses; define import and signature checks for ORCODE-authored verified source packs; and decide whether offline sources beyond text/Markdown are needed. URLs remain metadata-only; there is no web fetch or remote research in local V1.

**Acceptance:** Learner can trace each cited passage to an exact local source version and locator; changed files create a new version without changing existing Journey citations; missing, stale, or unsupported citation markers are not persisted; answers without matching sources are clearly labeled general/unverified; source provenance is never upgraded by model output.

## Phase 4 — Projects and optional Theia integration

**Systems:** Workspace & Projects, Learning Journey, Theia Adapter, later Assessment.

**Implemented:** Quick code remains a copy-only Chat surface; short Journey activities use a separate inline mini editor with revision-pinned worked-example and practice checks; larger code challenges/projects open in embedded Theia. Mini exercise definitions persist in the normalized activity's nullable JSON column (SQLite migration 11) and immutable revision snapshots; backward-compatible worked-example/hint fields need no schema migration. Task Workspace and Full IDE share one ORCODE window and one on-demand loopback Theia view. Accepted Journey code challenges/projects open their exact revision in a deterministic task folder. The task panel creates non-overwriting JS/Python/PHP starter files, prefilling the activity's pinned starter code when languages match; it exposes stage objective/lesson context/worked example next to Theia. The initial task guide also includes that revision's objective, lesson, example, instructions, and criteria. It executes one selected supported source file through a bounded local runner, cancels a run, displays output, persists attempt/source hashes, requires all self-check criteria, and submits the exact successful source snapshot. A code activity submission is required before the Journey stage can complete, and final Journey completion persists through SQLite migration 10. Return from Task Workspace restores the same Journey detail. Journey pages use the Laravel-style three-column documentation layout: stage outline at left, the overview or active stage in the center, and a section outline at right. The active section follows scrolling, stage selection updates the center, and narrow windows fall back to a stage selector. Content keeps hierarchical numbering and per-field RTL/LTR direction. The adjacent task panel supports mouse/keyboard resizing, compact/balanced/focus presets, collapse/restore, local preference persistence, and direct editor focus; both Theia targets use the ORCODE dark/purple palette. The activity rail contains Chat, Journeys, and Workspace; Sources opens from the top bar, and Journey/Sources pages hide the wide contextual sidebar; quick answers, cited saved-source Research, and Journey planning are Chat intents, with no separate Search area. Workspace puts Open isolated workspace first. Electron positions Theia from the same responsive activity-rail/context-sidebar width calculation.

**Important boundary:** The isolated workspace separates scratch files from the source checkout and ORCODE's app data files. It is not an operating-system sandbox. No arbitrary-code safety claim follows from opening that folder.

**Remaining:** Add an OS-level sandbox or restricted account and Windows process-tree limits before treating either runner as suitable for untrusted code; add durable named projects and file scopes; add Academy task identities; add versioned rubrics, trusted task tests, criterion feedback, and skill evidence. Keep Chat Quick code copy-only until its own persistence/execution contract is defined. Chat, saved-source Research, and Journey planning work without opening Theia.

**Acceptance:** One window/backend are reused; Theia Explorer adopts the exact Journey task folder after switching from unlinked or another workspace; Journey tasks stay in their deterministic root; failed launch does not change progress; only successful unchanged source snapshots can be submitted; task submissions gate stage completion; local run/self-check records never become a score or mastery result.

## Phase 5 — Academy and versioned curriculum

**Systems:** Local Identity & School Codes, Global Curriculum, Institutional Curriculum Configuration, Academy Journey.

**Build:** ORCODE Super Admin assigns a published local curriculum release and issues individual student codes. Academy students use the same Chat, Research, and Journey systems as individual learners. Local progress is keyed to each student code on that device. There is no Academy Admin role in V1.

**Acceptance:** Curriculum releases remain immutable and pinned; code redemption cannot silently switch a release; student progress is isolated by code; changing a global curriculum cannot rewrite local academic history.

## Phase 6 — Assessment, analytics, recovery, and distribution

**Systems:** Assessment & Skill Evidence, Analytics & Reporting, Local Persistence, Desktop Distribution.

**Build:** Version task submissions and assessment criteria, derive reports only from authoritative records, finish backup/restore, and package a signed offline desktop installer with curriculum assets.

**Acceptance:** Reports reconcile with source records; backup recovery preserves learner and Academy data; installation does not require hosted services; package and curriculum integrity can be verified offline.

## Current execution order
1. Verify additive migrations, backup/restore, and recovery in a packaged Windows build.
2. Complete the adaptive Journey workflow with Journey-wide suspension, exact content pins, and evidence-derived mastery.
3. Verify the imported-source Research/Journey flow with Ollama, then implement signed ORCODE-verified offline source packs and stronger multi-claim citation checks.
4. Run the complete desktop Task Workspace acceptance flow, including persisted attempts/submissions and migration-11 backup/restore; then add restricted OS-level execution before treating code as safe for untrusted input.
5. Build versioned assessment rubrics/trusted tests and evidence-derived mastery; separately decide whether Quick code should execute or persist.
6. Verify complete Chat, Research, Journey, and assessment workflows with a live supported provider; resume Academy curriculum packaging, analytics, and distribution.


## Outside V1

Hosted models, hosted databases, remote school administration, automatic cloud sync, and cross-device progress transfer require a separate product decision.
