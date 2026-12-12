# ADR 0005: Secure onboarding for Institution Admins

- **Status:** Superseded for V1 by ADR-0010
- **Date:** 2026-12-02

## Context

This earlier cloud-oriented onboarding decision is retained for history. V1 has no Institution Admin accounts or invitation flow.

ORCODE appoints each Institution Admin and grants the allowed capabilities. The recipient may not have an ORCODE account yet. Creating a user or active membership before the recipient proves control of the invited email would grant access too early; sharing a password out of band would weaken account ownership.

## Decision

- A Super Admin may invite a new email address to one active institution and choose a snapshot of institution-scoped capabilities.
- An invitation record stores the normalized email, inviter, capability codes, seven-day expiry, lifecycle timestamps, and only a SHA-256 hash of a random 64-character token.
- The email carries the raw token in a URL fragment. The server serves a minimal acceptance page; the fragment is removed from browser history before the page submits it to the API.
- Acceptance requires a name and a password of at least 12 characters. In one database transaction, ORCODE creates the global account, verifies the invited email, activates the institution membership, assigns the Institution Admin role and approved capabilities, records acceptance, and consumes the invite.
- Acceptance does not issue a desktop token. The new user signs in through the normal desktop authentication contract.
- Resend rotates the token and resets expiry. Revoke records the actor and prevents acceptance. An accepted invitation cannot be revoked; the active admin role must be revoked through the administrator API.
- Invitations are currently limited to new Institution Admin accounts. Existing accounts use the direct administrator assignment route; instructor/student invitations and account recovery are separate work.

## Consequences

- A token database leak does not disclose active invitation tokens, and resending invalidates prior links.
- Account, tenant membership, role, and capability grants cannot be partially committed during acceptance.
- The invitation email provider and desktop sign-in experience must be configured and verified before production use. The small acceptance page is onboarding only and does not replace the desktop learning product.
- General email verification, password recovery, rate-limit tuning, abuse monitoring, and audit/outbox events remain open operational work.
