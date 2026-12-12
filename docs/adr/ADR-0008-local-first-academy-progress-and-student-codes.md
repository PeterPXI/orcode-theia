# ADR-0008: Local-First Academy Progress and ORCODE-Issued Student Codes

- **Status:** Superseded in role/hosting scope by ADR-0009 and ADR-0010; local progress and individual codes remain accepted
- **Date:** 2026-12-02

## Context

ORCODE provides and maintains official curricula. Each release ships as structured versioned data. ORCODE Super Admin alone manages school setup and student access; there is no Institution Admin role in V1. Each student enters an individual school code and progress stays on the device.

## Decision

- ORCODE Super Admin creates and revokes a unique student access code for one learner at one school. The code binds to an exact published curriculum version, adoption revision, and active configuration revision. Store a one-way hash; reveal the raw code only when issued.
- Redeeming a code grants access only to its pinned learning context. It does not create an account, school membership, admin role, or permission grant.
- Theia stores progress and formative local execution details on the device under a namespace identified by an opaque code identity. Never write the raw access code into the progress file.
- Local completion supports continuity and resume behavior. It is not an official grade, central academic record, or institution analytics event. The initial release does not upload local progress.
- Current database-backed redemption works only where the local database has the code. Another offline installation requires a signed local school-code/curriculum handoff. Progress remains device-bound unless a separate explicit export/import flow is implemented.
- Preserve the existing unscoped progress as an independent legacy profile during migration. Do not silently attach it to a code profile; require an explicit user choice if migration is offered.

## Consequences

- Super Admin issue/list/revoke APIs, local code redemption, and per-code local profiles are implemented. The Super Admin code screen is available in the Laravel local prototype.
- Server-side assignments, official journeys, assessment evidence, and institutional progress reporting are later workflows and must be designed separately.
- Local progress is device-bound in the initial Academy release. Users must be told that another installation will not restore prior progress until a portability/synchronization workflow exists.
- Tests must cover Super Admin-only code administration, exact version pinning, redemption abuse controls, code-profile isolation, restart persistence, legacy-data preservation, and the absence of server-side completion writes.
