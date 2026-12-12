# ADR 0006: Stable API errors and request IDs

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

The desktop client and future clients need predictable failure handling across authentication, validation, authorization, lifecycle conflicts, rate limits, and server failures. Framework exception output is not a stable client contract and may reveal implementation details.

## Decision

- Every `/api/*` response receives a server-generated UUID in `X-Request-Id`. Incoming request IDs are ignored.
- API errors use `error.code`, `error.message`, optional structured `error.details`, and `meta.request_id` matching the header.
- Validation failures expose field-level messages under `error.details.fields`.
- Unexpected server failures return a generic `internal_error` message; exception text and stack traces are not part of the response contract.
- HTTP statuses remain meaningful: `401`, `403`, `404`, `409`, `410`, `422`, `429`, and `503` map to stable error codes.

## Consequences

- API clients can show actionable validation and lifecycle errors without parsing framework-specific responses.
- Support reports can include the response request ID. Backend log enrichment and trace propagation remain follow-up operational work.
- Error codes become part of the versioned API and should be changed only with a deliberate compatibility review.
