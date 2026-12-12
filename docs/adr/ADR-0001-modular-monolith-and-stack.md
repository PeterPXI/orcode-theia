# ADR-0001: Modular Monolith and Initial Platform Stack

- **Status:** Modular-monolith boundary accepted; hosted stack choice superseded for V1 by ADR-0009
- **Date:** 2026-12-01

## Context

ORCODE needs shared identity, institutional isolation, curriculum versioning, journeys, assessment, AI, and workspace integration. The current workspace contains only the Theia client, so there is no backend architecture to preserve.

## Decision

Start with one local modular core with explicit domain/application-service boundaries. Laravel 13 remains the current local API prototype; V1 targets local SQLite/files and a loopback-only API or IPC, with the existing Theia/Electron workspace as the starting desktop environment. Do not deploy a microservice fleet.

## Consequences

- One transactional authority simplifies official records and curriculum pinning.
- Domain boundaries remain explicit without distributed transactions.
- Laravel requires PHP 8.3 or newer; local PHP 8.5.13 and project-local Composer dependencies are available. The final packaged local-core runtime still needs implementation.
- If team expertise or deployment constraints disfavor Laravel, reconsider before implementation rather than adding a second backend framework.
- Hosted workers and remote services are outside the first product; local processing stays on the device.
