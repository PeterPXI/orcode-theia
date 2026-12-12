# ADR-0010: Super Admin Only and Curricula Shipped with ORCODE

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

The initial institutional design included Academy Admin accounts and remote curriculum discovery. The first product is now local-first: ORCODE distributes official curricula with the app, and school students enter a code issued for their school. Administration must stay simple and local.

## Decision

- Remove Academy/Institution Admin from the V1 product. Do not create accounts, invitations, capability grants, screens, or active API routes for this role.
- ORCODE Super Admin is the sole administrator. It creates schools, selects and configures their curriculum, and issues/revokes unique student codes on the local installation.
- Supported ORCODE curriculum releases ship as structured, versioned data packages, not hardcoded application logic. The school assignment and local overlay refer to an exact immutable release.
- Each student receives an individual code bound to their school's assigned curriculum/configuration. A code grants learning access only.
- Keep the earlier Institution Admin schema and source files intact until a reversible cleanup migration is documented; the active endpoints are disabled.
- Reject requests from non-loopback network peers even if the local service is accidentally bound to a network interface.

## Consequences

- Super Admin owns school setup and curriculum assignment; there is no school-side administration workflow.
- A code on a separate offline installation needs a signed local entitlement/package transfer. Cloud validation is not a fallback in V1.
- Existing curriculum version pins and device-local progress remain unchanged by global updates.
- Update ADR-0005's invitation decision and earlier role references: they are superseded for V1.
