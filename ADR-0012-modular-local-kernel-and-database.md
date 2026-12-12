# ADR-0012: Modular local kernel and device database

**Status:** Accepted for ORCODE V1

## Context

ORCODE V1 is a desktop learning product. Chat, research, learner identity, Journeys, projects, and Academy context are owned by ORCODE. Theia is an optional coding workspace. The first release stores authoritative product data on one device and does not require a remote database or multi-user write service.

The current code has a host-independent conversation/source/Journey repository and a device JSON store. The standalone shell is still an unverified scaffold. The project therefore needs explicit module ownership, a migration-safe persistence boundary, and a UI build path that works without network assets.

## Decision

1. Build one custom ORCODE Kernel as the application composition root. Keep system modules in a modular monolith; do not add network microservices for a single-device release.
2. Keep business rules in their owning modules. The renderer calls typed use cases; Electron IPC adapters protect database, filesystem, model, and Theia process access.
3. Use SQLite for V1 device-local records. SQLite is in-process, serverless, transactional, and zero-configuration. These properties fit the current offline desktop boundary better than deploying and maintaining MySQL/PostgreSQL on every learner's device.
4. Confine SQLite code to an adapter behind ORCODE-owned repository ports. Preserve PostgreSQL as a future adapter if ORCODE later needs a central authority or simultaneous writers across devices.
5. Before selecting the SQLite driver, verify a Windows Electron rebuild spike. Preferred candidate: `better-sqlite3` with Drizzle schemas/migrations; do not migrate current JSON data until backup, validation, and rollback are tested.
6. Build the ORCODE shell and shared Chat UI with Tailwind utility classes. Use a local CLI build rather than a remote CDN. Hand-authored CSS is limited to animation keyframes.
7. Keep Theia launch and project interaction behind an ORCODE adapter. Theia does not own Chat, Journey, source, or learner progress records.

## Consequences

- The V1 install does not need a database server or network connection to open learner records.
- SQLite still requires a tested Electron-compatible driver and a safe migration from the existing device JSON file.
- The single-process boundary keeps domain modules testable and lets a future PostgreSQL adapter reuse the same domain contracts.
- Tailwind becomes a build-time dependency; distributable output must include its generated CSS and must not rely on a browser network request.
- System-level workflow tests must cover prompt persistence, model failure recovery, Journey generation, accept/branch behavior, and project opening independently of Theia availability.

## Reconsider this decision when

ORCODE introduces authoritative shared accounts or data across multiple devices, needs concurrent writes from multiple machines, or moves product records to a hosted service. At that point, add a PostgreSQL adapter and an explicit synchronization/conflict policy; do not silently sync or merge local learner records.
