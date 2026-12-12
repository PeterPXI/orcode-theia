# ORCODE

ORCODE is a local-first desktop learning companion. Its primary experience is ordinary AI chat, source-based research, and branching Learning Journeys. Programming curricula and Theia’s coding workspace are integrated capabilities, not the product’s home or domain foundation.

## Product direction

- Individual users and Academy students share ordinary chat, sourced research, and branching Learning Journeys.
- The shared learning core is the first implementation priority; Academy curriculum expansion is deferred.
- ORCODE ships supported curricula as structured, versioned data packages managed by ORCODE.
- A local ORCODE Super Admin manages schools, curriculum assignments, permitted settings, and individual student codes. There is no Academy Admin account.
- Theia is the optional coding workspace linked to projects and Journey steps. It does not own ORCODE’s learning or intelligence business logic.
- The app, model communication, database, and user data are local in V1. There is no cloud dependency or automatic cross-device sync.

## Repository

- orcode-learning/: ORCODE core Chat/learning domains, local model bridge, Academy workflow, and Theia integration adapter.
- platform-api/: Laravel local API prototype and curriculum/code domain services.
- electron-app/, browser-app/, plugins/: Theia integration.
- ORCODE_ARCHITECTURE.md, ORCODE_ROADMAP.md, ORCODE_DATABASE_DESIGN.md, ORCODE_SYSTEMS.md, ORCODE_INTEGRATION_CONTRACTS.md, ORCODE_IMPLEMENTATION_STATUS.md, ORCODE_TEACHING_WORKFLOW_PLAN.md, ADR-0035-staged-teaching-and-editor-feedback.md: architecture, teaching workflow, integration contracts, and progress documents.

## Current limitations

The local Chat screen, persistent conversation repository, and Ollama loopback adapter are implemented, but a live model reply has not been verified because Ollama is unavailable in the current environment. The Chat screen currently runs inside the existing Theia/Electron host; a separate ORCODE-owned desktop shell remains pending. Sourced research and Journey generation/review screens remain planned. Shared core storage currently uses a versioned local JSON file; SQLite, backup/restore, packaged desktop bootstrap, and signed offline school-code/curriculum installation remain unfinished. Academy code redemption still depends on the local API database, and progress does not transfer automatically.

See platform-api/README.md for the API prototype. A successful build does not establish production readiness.
