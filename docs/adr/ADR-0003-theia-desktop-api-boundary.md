# ADR-0003: Theia Desktop as a Client of ORCODE APIs

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Theia provides the coding workbench. ORCODE is the source of truth for platform identity and permissions, global curricula, institutional configuration, and any future synchronized academic records. Existing client code has device-local progress storage and a legacy host-message bridge. The first Academy student release is code-based and stores completion locally; it does not yet create official server-side progress records.

## Decision

Keep Theia/Electron as the primary desktop development environment. Integrate ORCODE-owned learning context and institution setup through a typed, versioned API client. The existing message bridge may remain as a compatibility adapter, but new domain logic must not require an iframe host. Project files remain in their selected workspace. Local execution is formative until an approved assessor validates official results. In the first Academy release, learner completion remains device-local and is not an official academic record.

## Consequences

- The desktop client can be replaced or supplemented without moving domain logic into UI code.
- Authentication, offline behavior, synchronization, and local project references require explicit contracts.
- Local runs cannot be treated as tamper-resistant grades.
- Theia upgrades, including the 1.76.0 to 1.77.0 ESM transition, are managed compatibility work.
