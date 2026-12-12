# ORCODE Database Design

## V1 engine and persistence boundary

ORCODE V1 uses SQLite for its authoritative device-local database. The current product is installed and used on one device, works without a hosted service, and does not have simultaneous writers across multiple machines. SQLite is designed for local application/device storage and its embedded, serverless form avoids asking learners to install or administer a MySQL/PostgreSQL server. If ORCODE later introduces central accounts or cross-device concurrent writes, add a PostgreSQL adapter behind the ORCODE repository ports; do not expose SQLite SQL to domain modules.

External model credentials are not application-domain records and must never enter SQLite, JSON backups, or conversation history. Electron main stores each explicitly connected provider key in a separate encrypted file through OS-backed `safeStorage`; if secure encryption is unavailable, provider setup fails closed. Chat/Journey content stays local unless a learner actively selects a remote provider and accepts its privacy notice.

**Implemented persistence bridge:** Electron main owns a better-sqlite3 13.2.0 adapter. The driver was smoke-tested in the project's Electron 45 runtime (Node 24 / N-API 10) using its packaged N-API binary; no Python build tool or runtime database server is needed. SQLite SQL remains inside orcode-shell/device-storage.cjs; the renderer continues to call the narrow typed storage IPC contract.

Migrations 1 and 2 create `orcode_migrations` and the compatibility `orcode_storage` key/value table, then import the existing device JSON. Before import, the adapter copies the exact JSON bytes into `userData/backups`, verifies the copy, and leaves the original file in place. Migration 3 creates relational conversation, message, source, and message-citation tables. Migration 4 adds planning sessions and Journey structures as ordered relational records: session questions/assumptions; Journey outcomes, steps, prerequisites, mastery criteria, citations, activities, activity criteria, and graph edges. Migration 5 adds `orcode_journey_step_progress`, keyed by Journey and stage and constrained by a foreign key to the corresponding normalized stage. It records a learner's in-progress/completed marker and timestamps, not an assessment or mastery result. Migration 6 adds `orcode_journey_revision_history`, keyed by Journey and revision, with a complete JSON snapshot and save timestamp. The adapter allows new snapshots to be appended but rejects changing or deleting existing versions during normal state writes; restoring an earlier version creates a new higher revision. Migration 7 adds nullable `paused_at` to stage progress. Migration 8 adds immutable `orcode_source_passages`, keyed by source ID, source version, and locator; migration 9 adds the external-content FTS5 search index and triggers. Migration 10 adds `orcode_journey_completion`, keyed by Journey and timestamp. The normalized Journey table keeps its existing lifecycle constraint; the adapter projects a completed Journey as active in that table and reconstructs the completed lifecycle from this additive completion record. Migration 11 adds nullable, object-validated `code_exercise_json` to normalized Journey activities; it stores the optional mini-editor specification while full Journey snapshots continue to pin their revision. When Journeys already exist, migration 11 retains a verified pre-migration snapshot before its additive schema change. Journey task runs and self-check submissions are now fields in `OrcodeCoreState` schema 3 and are carried in the compatibility residual row at the existing `orcode.core.state.v2` key so the normalized adapter continues owning ordinary conversation/Journey writes. They reference the immutable Journey revision and activity; each run records the supported source-file paths and SHA-256 hashes, while a submission points to one successful run and the learner-acknowledged criteria. These records are learner evidence, not grades or mastery facts. Existing-data migrations are additive and transactional. Migrations and integration checks cover round-trip equality, rollback, backups, idempotent reopen, restore/re-migration, SQLite integrity, and recovery after malformed or invalid data is repaired.

This is a staged persistence migration. Conversation, message, source-version, citation, Journey, planning-session, and learner stage-progress records are now stored in normalized relational tables and read/written atomically through the existing storage port. No duplicate Journey or conversation/source core state remains in the compatibility row. Other legacy aggregates, including Academy progress, and future project and assessment/evidence schemas still need staged migrations through repository ports. The Electron adapter supports verified `.orcode-backup` snapshots and a user-selected restore guarded by schema/integrity/data validation, file hash verification, explicit confirmation, and an automatic verified pre-restore safety copy. Keep the generic compatibility table and original JSON while remaining migrations and packaged recovery are verified.

## System ownership in the relational model

One local database file does not mean one shared owner. Tables and write use cases stay aligned to their system:

| System | Authoritative records |
|---|---|
| Identity & Access | Local profiles, device identity, opaque student-code identity and scoped memberships |
| Conversation & Intelligence | Conversations, messages, model runs, generation requests |
| Knowledge & Sources | Source identity, immutable source versions, imported material metadata, indexed passages |
| Learning Journey | Planning sessions, Journey identity/revisions, measurable outcomes, stages, activities, learner progress, local task runs/submissions, completion timestamps, and source-conversation relationship |
| Workspace & Projects | Project identity, normalized local path, Journey-step link, workspace context consent |
| Assessment & Skill Evidence | Future versioned rubric, evaluated result, skill evidence and assessment provenance; the first task self-check remains Journey-owned and is not a score |
| Curriculum | ORCODE global curriculum identity, immutable release, school adoption/configuration pins and student code assignment |
| Analytics | Read models derived from Journey and assessment records; no authoritative outcome writes |

## Initial relationship rules

- `Conversation 1:N Message`; messages own immutable citations to exact `SourceVersion` rows.
- `Conversation 1:N JourneyPlanningSession`; each session owns topic/outcome, learner profile, ordered clarification questions and answers/skips, assumptions, lifecycle, and a link to its resulting Journey.
- `JourneyPlanningSession 0..1 Journey`; a ready session can create one validated draft. The draft pins the session and source conversation. A draft edit snapshots the current revision before updating its current projection.
- `Journey 1:N JourneyRevision`; each immutable history entry stores the complete snapshot (outcomes, ordered stages, prerequisites, activities, source citations, and directed stage links) in `orcode_journey_revision_history`. The active projection remains in normalized Journey tables. Only draft Journeys can be revised directly; accepted Journeys are explored through an independent branch. Restoring a saved revision appends another revision and never overwrites history. Workspace activity references pin `{journeyId, journeyRevision, stepId, activityId}`; source citations embedded in that exact snapshot retain `{sourceId, sourceVersion, locator}`. This combination defines exact activity and source content without a separate duplicated activity store.
- `JourneyStage 1:N LearningActivity`; an activity can describe an explanation, guided practice, code challenge, project, or reflection, with objective, instructions, resources, and completion criteria. A short practice activity may also contain optional `codeExercise: { language, starterCode, expectedOutput, workedExample?, hints? }`; the worked example carries code, exact output, and a walkthrough, while hints are revealed progressively. This content is part of the immutable Journey revision snapshot and the normalized nullable `orcode_journey_activities.code_exercise_json` column (migration 11), so the exercise and answer survive restart and backup/restore without drifting when a later revision is published. New subfields are backward-compatible JSON additions and do not require a new migration. Existing activities keep `NULL`. The mini check supports JavaScript and Python, compares bounded local stdout with the exact expected output selected from the pinned revision, and is not an assessment, task submission, or progress record. It adds no separate table or authority; the JSON column is validated as part of the activity and snapshot.
- `LearningActivity 1:N ActivityAttempt`; an attempt pins the activity revision and exact assessment rubric/version. Attempt results and skill evidence are immutable records.
- `JourneyActivity 1:N JourneyTaskRunAttempt`; each local run pins `{journeyId, journeyRevision, stepId, activityId}`, a selected entry file, outcome, bounded output, and hashes for supported task source files. Runs are stored on the device; changing any listed source file requires another successful run before submission.
- `JourneyTaskRunAttempt 0..1 JourneyTaskSubmission`; an initial self-check submission references one successful run, copies its source manifest/hash, records every learner-acknowledged criterion, and may include a learner note. The domain rejects a second submission for the same run.
- `JourneyStage` cannot be marked complete until every included `code-challenge` or `project` activity has a submission for that exact Journey revision. Completing the last stage creates the Journey completion timestamp. This records learner progress and self-attestation; it does not produce an Assessment result or mastery claim.
- `JourneyStage 0..N Project` and `Project 1:N ActivityAttempt`; Theia receives the project/task scope but does not own learner progress or assessment outcomes.
- Mastery state is derived from accepted evidence and versioned criteria. The model may recommend a next step or remediation, but it cannot write mastery status.
- `StudentIdentity 0..N Journey`; academic progress references an opaque local student identity and exact curriculum release/configuration version.
- `Source 1:N SourceVersion`; saved citations never float to a newer source version.
- `Curriculum 1:N PublishedVersion`; school adoption and student learning state pin explicit versions and are never silently advanced.

These are system-level relationships, not an instruction to create a table for every UI card. The final DDL follows the acceptance workflow and keeps historical facts immutable where records have academic meaning.

**Current domain shape:** `OrcodeCoreState` schema version 3 retains the existing `orcode.core.state.v2` key so SQLite's normalized storage adapter remains authoritative. Migration 10 persists Journey completion timestamps in `orcode_journey_completion`; migration 11 stores an optional `code_exercise_json` object on the normalized Journey activity while the complete immutable activity/revision snapshot remains in revision history. Task runs and learner self-check submissions are validated in the Journey aggregate and retained in its compatibility residual record. Migrations 3-9 normalize conversations/messages, source versions/citations, planning sessions, Journeys, progress, revisions, and the separate passage search index. Passage content still crosses IPC only through dedicated import/search methods. Versioned rubrics, evaluated attempts, skill evidence, and derived mastery are not implemented by this first task workflow.

**Status:** The Laravel domain schema is a local API prototype and its feature tests use SQLite in memory. Electron owns a device-local SQLite adapter with additive migrations 1-11, backup-first JSON import, normalized conversation/source/Journey/planning/progress records, a separate passage index and FTS5 table, immutable Journey snapshots, stage pause state, Journey completion timestamps, nullable activity exercise JSON, and verified backup/restore. Migration 11 makes a verified pre-migration snapshot when saved Journeys exist; its additive column leaves existing activity content intact. PostgreSQL, hosted object storage, and cloud synchronization are outside this release. See ADR-0010, ADR-0016, ADR-0019 through ADR-0026, and ADR-0029.

## Ownership

- ORCODE owns curriculum identities, structured content, review metadata, immutable releases, and distribution manifests.
- A school record points to an exact curriculum release and owns only its local configuration overlay.
- Local ORCODE Super Admin manages schools, assignments, settings, and individual student codes.
- There is no Academy Admin role in V1. Earlier admin invitation, membership-role, and capability tables remain legacy schema only; active routes are removed. Preserve existing rows until a reversible migration is documented.
- A student code maps to one school, release, and configuration; it does not create a global account or administrative permission.
- Progress, chat, Journeys, source index, and project references are device-owned. Local completion is not an official grade. Source files stay in the selected workspace.

## Conceptual relationships

~~~mermaid
erDiagram
  LOCAL_PROFILE ||--o{ PLATFORM_SUPER_ADMIN : appoints
  ORGANIZATION ||--o{ CURRICULUM_ADOPTION : assigns
  GLOBAL_CURRICULUM ||--o{ CURRICULUM_VERSION : versions
  CURRICULUM_ADOPTION ||--o{ ADOPTION_REVISION : revises
  CURRICULUM_VERSION ||--o{ ADOPTION_REVISION : pins
  ADOPTION_REVISION ||--o{ CONFIG_REVISION : configures
  CONFIG_REVISION ||--o{ STUDENT_CODE : grants
  STUDENT_CODE ||--o{ LOCAL_PROGRESS : identifies
  LOCAL_PROFILE ||--o{ CONVERSATION : owns
  CONVERSATION ||--o{ MESSAGE : contains
  MESSAGE ||--o{ CITATION : cites
  LOCAL_PROFILE ||--o{ KNOWLEDGE_SOURCE : owns
  LOCAL_PROFILE ||--o{ PERSONAL_JOURNEY : owns
  PERSONAL_JOURNEY ||--o{ JOURNEY_REVISION : versions
  JOURNEY_REVISION ||--o{ JOURNEY_OUTCOME : targets
  JOURNEY_REVISION ||--o{ JOURNEY_STAGE : contains
  JOURNEY_STAGE ||--o{ LEARNING_ACTIVITY : contains
  LEARNING_ACTIVITY ||--o{ ACTIVITY_ATTEMPT : receives
  ASSESSMENT_VERSION ||--o{ ACTIVITY_ATTEMPT : assesses
  ACTIVITY_ATTEMPT ||--o{ SKILL_EVIDENCE : records
  JOURNEY_REVISION ||--o{ JOURNEY_STEP : contains legacy steps
  JOURNEY_REVISION ||--o{ JOURNEY_EDGE : connects
  KNOWLEDGE_SOURCE ||--o{ CITATION : supports
~~~

This is the product target, not a claim that every table is implemented. The Laravel prototype currently uses users, organizations, curriculum versions, adoption/configuration revisions, and hashed student codes. Shared core records use versioned local repository contracts. The desktop schema now has normalized Conversation/Source/Journey/planning/progress records plus a compatibility bridge for other legacy aggregates; it does not yet implement the full normalized target model.

## Record rules

| Record | Owner | Integrity |
|---|---|---|
| Local profile and Super Admin appointment | This installation | Local bootstrap; no public role grant |
| Organization | Local Super Admin | Unique school slug and lifecycle |
| Global curriculum/version | ORCODE | Stable identity; release label unique; published content immutable |
| Curriculum package manifest | ORCODE distribution | Schema version, curriculum/release IDs, checksum, publication metadata |
| Adoption/revision | School assignment via Super Admin | Exact installed release; never latest |
| Configuration/overrides | One adoption | Allowlisted draft; explicit activation; retain history |
| Student code | Local Super Admin | Hash at rest; bind to exact school/adoption/config/release; reveal once |
| Local learner progress | Device and opaque code ID | No raw code in file; per-code isolation |
| Conversation and message | Local profile | Ordered, durable history; message delivery failures remain visible and retryable |
| Knowledge source and citation | Local profile or ORCODE verified package | Source provenance includes source/version/location; research cannot invent provenance |
| Journey and revision | Local profile or opaque Academy code | Draft, accepted, and branched versions are distinct; branch edits never mutate parent |
| Project files | Selected workspace | ORCODE keeps references, not a duplicate tree |
| Assessment evidence | Local assessment context | Exact task/rubric version; local run not automatically a grade |

## Current prototype and legacy data

The Laravel prototype migrations include users/tokens, organizations/memberships, role/capability history, platform Super Admins, global curriculum/activity versions, school adoptions/configuration revisions, and student codes. Services enforce exact curriculum pins. Feature tests use SQLite in memory. Separately, Electron migrations 1-9 track the device-local compatibility bridge, JSON import, normalized Conversation/Source/Journey/planning/progress/revision records, and the separate SourcePassage/FTS index; they do not yet implement the broader institutional/product schema above.

Admin invitation/capability tables were created by the earlier design. They are inactive for V1. Do not create new Academy Admin records or drop existing tables without a reversible forward migration and backup. Packaged-runtime migration and restore behavior still require verification.

## Offline code portability

A student code is individual, not a shared school password. It pins a school, adoption revision, curriculum version, and configuration revision. The current prototype can redeem it only where its hash exists in the local database. A separate offline installation needs a signed entitlement/package containing code ID, school ID, version pins, expiry/revocation policy, and key ID. The private signing key must not ship in student software. This design is not implemented. Progress transfer remains a separate explicit export/import decision.

## Curriculum update and recovery

Publishing N+1 never edits N. A school adoption/configuration revision explicitly selects a release. Overlays are validated against stable activity keys; removal/split/merge changes require visible conflicts. Existing codes and learner histories remain pinned until an explicit transition.

Keep source curricula and Theia progress intact until packaged-content reconciliation succeeds. Migrations remain additive. Package import is idempotent by release ID/checksum and cannot partially activate content. The SQLite file is located at Electron's userData/orcode.sqlite. The legacy JSON receives a verified pre-import backup. Device-local backup and restore are available through the File menu; restore creates a safety backup before replacing the active database and reapplies pending migrations. Automatic backup scheduling/retention, remaining Academy/project/assessment migrations, and packaged-install verification remain open. Database encryption also needs a product/security decision before storing sensitive data.
