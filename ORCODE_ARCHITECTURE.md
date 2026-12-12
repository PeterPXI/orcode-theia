# ORCODE Architecture

**V1 decision:** ORCODE is a local desktop learning product. The device owns the application, database, school setup, and learning progress. Google AI Studio is the first-run provider preference for the current free-model trial; the learner must still connect a key and choose the provider before external inference. Local Ollama and OpenRouter remain available provider choices. No ORCODE cloud service, remote database, or automatic cross-device sync is required.

**Database choice:** Use SQLite for the current single-device desktop release. It runs in-process, needs no per-device database server, and keeps learning records available offline. The kernel accesses persistence through an ORCODE-owned repository port so a future hosted or multi-device deployment can use PostgreSQL without changing domain rules. Keep SQLite-specific SQL and migrations inside the persistence adapter. This choice depends on the confirmed low-concurrency, device-local product boundary; revisit it if shared multi-device writes become a requirement.

**Current implementation:** Electron main opens a versioned SQLite adapter. Migrations 3-11 normalize conversations, messages, source versions, citations, Journey records, progress/history, a separate local source-passage index with an SQLite FTS5 search table, and the revision-pinned Journey mini-exercise JSON column. The passage index stays outside the frequently written conversation state and uses a narrow typed IPC port. Text/Markdown sources are imported through a trusted native file dialog, retrieved for Research and explicit Journey planning, and pinned by content hash/version and line locator. Research displays exact cited passages; replies without a valid local citation are explicitly unverified. Assistant chat text now uses an ORCODE-owned safe Markdown presentation: raw HTML and remote images are blocked, while links, citations, and copy-only code blocks remain readable (ADR-0027). The adapter also creates verified `.orcode-backup` snapshots and restores a selected snapshot only after validation, explicit confirmation, and a verified pre-restore safety backup. Packaged Windows recovery and installed-model workflow verification remain open.

## Product boundary

ORCODE’s primary product is a local, AI-first learning companion: ordinary conversations, source-based research, and branching Learning Journeys. Individual learners and Academy students share this core. School curricula remain ORCODE-owned structured, versioned packages, but expansion of the curriculum workflow is deferred until the shared core is established. A school code provides curriculum context; it does not replace the learner’s core profile or Journey history.

ORCODE Super Admin is the only administrative role in V1. Super Admin manages schools, curriculum assignments, permitted local settings, and individual student codes. There is no Academy Admin account, invitation, or permission surface. The shared chat, research, and Learning Journey systems are the main learner experience for both individual and Academy users. Coding has three integrated experiences: a code-only quick surface inside Chat, a task-focused Theia workspace with an ORCODE context panel, and a full Theia IDE. Theia remains inside the existing ORCODE desktop window and must not become the product shell. ORCODE owns task identity, Journey progress, assessment, and student records; Theia owns editor/workspace operations. Product domain rules and workflows must not depend on Theia editor APIs.

## Local architecture

~~~mermaid
flowchart LR
  USER[Individual or Academy learner] --> APP[ORCODE Desktop product]
  SA[Local ORCODE Super Admin] --> APP
  APP --> CORE[ORCODE-owned core domains]
  CORE --> CHAT[Conversations and Intelligence]
  CORE --> SOURCES[Knowledge and citations]
  CORE --> JOURNEYS[Learning Journeys]
  CORE --> DB[(Device-local data)]
  CORE --> MODEL[On-device model adapter]
  CORE --> CURR[Bundled curriculum packages]
  JOURNEYS --> WORK[Workspace and Projects]
  WORK --> THEIA[Optional Theia coding workspace]
  THEIA --> WORK
~~~

Keep one local core with explicit domain boundaries. The desktop shell presents Chat, Learning Journeys, Sources, and Workspace. Research is an intent inside Chat, where ordinary answers, saved-source answers, and Journey planning share one conversation and composer; no separate Search or Research page is needed. Contextual sidebars hold only the active space's history or actions. Coding remains integrated. Chat Quick code remains a temporary copy-only snippet; a Journey activity may instead include a small revision-pinned code exercise with a local Check action. Its expected output is versioned with the Journey activity, and its result is a practice self-check, not a grade or Journey task submission. Larger tasks open in Theia. Task and full IDE modes share one on-demand, loopback-only Theia backend and one isolated `WebContentsView` in the existing ORCODE window; changing mode only resizes that view. Electron enforces a single ORCODE application instance; a second launch focuses the existing window. Task mode reserves an ORCODE panel for scoped activity context, while full IDE uses the available editor area. The **Open isolated workspace** action opens `userData/workspaces/isolated` in that same view, separating scratch files from the source checkout and ORCODE's app data files. This is a folder boundary only: it does not sandbox programs or restrict operating-system access. The browser and Electron workbench configurations share the ORCODE name and dark theme. The shell shows the ORCODE wordmark once and keeps labeled primary navigation available. Core domain services use host-independent contracts, while desktop adapters provide persistence, model communication, and Theia access. Provider destinations are fixed in trusted main-process adapters; learners cannot enter arbitrary model endpoints. Prompts, history, and authorized context stay on-device unless a learner explicitly selects an external provider and accepts its privacy notice.

## Domain ownership

| Domain | Owns | Depends on |
|---|---|---|
| Identity & Access | Local profiles, Super Admin appointment, opaque learner-code identity | Institution |
| Institution Management | School records/settings, curriculum assignment, student-code registry | Identity, Curriculum |
| Global Curriculum | ORCODE curricula, drafts, immutable releases and package manifests | Knowledge & Sources |
| Curriculum Configuration | School-specific pinned release and separate local overlay revisions | Institution, Global Curriculum |
| Learning Journey | Clarified planning sessions, measurable outcomes, versioned stages/activities, learner progress | Identity, Curriculum, Knowledge, Assessment |
| ORCODE Intelligence | Conversations, local and explicitly selected external model runs, task-aware routing, targeted clarification, explanations, generated Journey drafts | Knowledge, Journey, Workspace |
| Knowledge & Sources | Verified/user materials, local index, citations, provenance | Identity, Intelligence |
| Workspace & Projects | Local projects, task links, authorized context references | Journey, Theia |
| Theia Integration | Editor, task launch, terminal, local formative diagnostics | Workspace, Journey |
| Assessment & Skill Evidence | Versioned attempts, criteria, results, feedback, skill evidence | Journey, Workspace |
| Analytics & Reporting | Local read models derived from authoritative records | Journey, Assessment |

Modules own their writes. Analytics is read-only and cannot declare grades.

## Curriculum and code relationships

GlobalCurriculum owns stable curriculum identity. CurriculumVersion is an immutable published release included in ORCODE's data packages. Organization identifies a school. CurriculumAdoption pins an exact release to the school; adoption/configuration revisions record later changes and permitted overlays without changing global source data.

Super Admin issues each student a unique code bound to one school, published release, and active configuration revision. A code grants only that learning context, not an account or admin rights. Redemption opens a local learner profile keyed by opaque code identity. Academy completion and formative attempts are saved on that device and are not official grades.

A newer global release never silently changes existing codes, Journeys, or progress. Changes require an explicit assignment/transition. The current API prototype validates codes against its local database. Signed offline school-code/package handoff is not implemented yet, so redemption on a separate installation needs this missing local portability contract. Local progress also does not transfer automatically.

## Authorization and safety

Only the locally bootstrapped Super Admin manages schools, curriculum assignments, and codes. Validate school/adoption/configuration/code relationships in domain services. Store a hash of each code and reveal the raw code only at issuance. Rate-limit guesses. Never put raw codes in progress files.

The current Laravel prototype retains legacy Institution Admin tables and dormant code from an earlier design. Active routes no longer expose that flow; do not add or reactivate it. Preserve existing data until a reversible cleanup migration is documented.

Local model output is untrusted. Validate structured journeys, preserve citations, and require acceptance before activating generated content. Theia execution is formative; a local exit code is not an official assessment.

The mastery-planning slice keeps ordinary Chat as normal text and routes explicit Journey requests through a kernel-owned structured contract. Clarification questions, answers/skips, learner preferences, assumptions, Journey links, per-stage learner progress, immutable draft revisions, task attempts, and self-check submissions are stored in device-local core state. Draft data is validated before persistence and remains inactive until the learner accepts it. Journey content is presented as an overview plus one stage at a time, with hierarchical section numbering (for example, `1`, `1.1`, `1.2`, `1.3.1`) in a three-column documentation layout: Journey navigation at left, the current overview or stage in the center, and current-page section links at right. Narrow windows collapse the side outlines into a stage selector. A short code exercise may carry a versioned JavaScript/Python starter and expected output in the activity snapshot; migration 11 also stores that object in nullable `orcode_journey_activities.code_exercise_json` so the normalized activity survives restart and backup/restore. Electron main runs the submitted snippet with a time/output bound and compares stdout. This check does not create a task attempt, progress marker, assessment result, or mastery claim. Migrations 5 and 7 store stage progress and its pause marker, migration 6 stores full revision snapshots separately from the current Journey projection, migration 10 stores Journey completion timestamps, and migration 11 stores the mini-exercise payload. Workspace activity handoffs use `{journeyId, journeyRevision, stepId, activityId}` and resolve against the exact current or historical snapshot; citations carried by that snapshot pin exact source versions. Prerequisite edges control which stage can be started. A learner can pause and resume a stage without losing its original start time; this only changes the learning progress marker and does not interrupt code execution. Journey JavaScript/Python/PHP tasks can run in a bounded local runner; source hashes and learner self-checks gate completion for code-bearing stages. Only drafts can be edited; accepted Journeys are changed through independent branches. Restoring a draft version creates a new revision. A learner's completion marker is personal progress, not a grade or verified mastery. Neither runner is an OS-level sandbox; trusted assessment and evidence-derived mastery remain later dependencies.

## Teaching orchestration and editor loop

Journey generation is split into bounded model calls instead of asking for an entire course, every lesson, and all code in one completion. The first call handles clarification or returns a compact curriculum map. ORCODE then asks for lesson content in two-stage batches and validates the assembled plan against the existing Journey contract before writing one editable draft. Programming exercises carry a worked example, walkthrough, starter, expected output, and progressive hints inside the versioned activity JSON; no new database authority is introduced. Mini runs resolve their expected output from the exact pinned revision. Larger code challenges hand the same objective, lesson context, criteria, worked example, and starter code into the adjacent Task panel and Theia workspace. The student edits/runs the code in Theia; ORCODE owns the run evidence and learner self-check. See [ORCODE_TEACHING_WORKFLOW_PLAN.md](ORCODE_TEACHING_WORKFLOW_PLAN.md) for phases, evidence, contracts, risks, and acceptance criteria.

## Technology and quality gates

V1 direction is an ORCODE-owned desktop shell + local SQLite/files + Google AI Studio as the initial provider preference + optional user-selected local Ollama or OpenRouter + bundled curriculum packages. Learner records remain local. Selecting an external provider sends only the bounded conversation and relevant retrieved context for that request after a visible disclosure; OS-backed encrypted credentials stay out of renderer and chat data. Google AI Studio is limited to a fixed allowlist of models currently listed as free tier, routes by task, and switches models on quota/capacity errors. A Google project with billing enabled can still incur charges, so the UI directs test users to keep billing disabled. Google states that free-tier prompts may be used to improve its products. PostgreSQL, object storage, hosted queues, ORCODE cloud services, and automatic sync are outside V1. The ORCODE-owned Electron shell presents Chat, Learning Journeys, Sources, and Workspace. Source-based Research is a Chat mode. Coding experiences are temporary copy-only Quick code in Chat, a small runnable mini exercise embedded in an individual Journey stage, task-focused embedded Theia with ORCODE context, and Full IDE. Task and Full modes share one on-demand Theia `WebContentsView` inside that same window, while ORCODE navigation remains visible. Task mode reserves a responsive side-by-side ORCODE panel for task instructions and execution, with keyboard-accessible resizing, presets, collapse/restore, local layout preferences, and direct editor focus. The ORCODE-branded workbench applies a shared dark/purple color customization to its browser and Electron targets. SQLite JSON import, normalized conversation/source/Journey/planning records, learner stage progress, and verified local backup/restore are implemented; packaged installer verification remains open. The existing Laravel project is a local API prototype, not the final desktop packaging design.

Verify local-only networking; Super Admin and student-code permissions; package checksums and immutable version pins; school overlays; offline curriculum access; per-code progress isolation and restart recovery; local model failures; Theia save/open/run recovery; and preservation of existing work. Compilation alone is not production readiness.
