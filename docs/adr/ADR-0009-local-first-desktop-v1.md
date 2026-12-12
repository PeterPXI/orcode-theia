# ADR-0009: Local-First Desktop V1

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

ORCODE's first product must be inexpensive, responsive, and usable without depending on remote ORCODE infrastructure. The device owns the application, learning data, school setup, and model communication. Theia is a coding environment inside the Academy, while ORCODE also provides chat, cited research, and branching Journeys to individual and Academy learners.

## Decision

- V1 is a local desktop product. App data and the database live on the device; no hosted ORCODE API, cloud database, or automatic cross-device sync is required.
- AI requests go from the device to an on-device model runtime. User prompts and local context do not pass through hosted AI.
- Use local SQLite/files and loopback-only local APIs or IPC as needed. Reject remote API hosts.
- The Laravel local prototype rejects HTTP requests whose peer address is not loopback.
- Distribute ORCODE curricula as structured, immutable, versioned data packages with manifests and checksums.
- Preserve Academy completion locally per opaque student-code identity. It is a resume record, not an official grade.
- Treat signed code/package portability and progress export/import as separate local workflows that must be designed before implementation.

## Consequences

- PostgreSQL, hosted storage/queues, hosted AI, and cloud synchronization are outside the V1 architecture.
- The current Laravel service is a local prototype and needs a packaged desktop bootstrap/runtime design.
- Current code redemption depends on the local database. A signed offline handoff is still required for a code to work on another installation.
- Local model integration, local backups, and offline package integrity need dedicated implementation and acceptance work.
