# ADR-0002: Immutable Global Curriculum Releases and Institution Overlays

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

ORCODE owns official curricula and distributes immutable releases. Super Admin assigns a release to each school and maintains any allowed local overlay. In-place edits would change student history and other schools' source content.

## Decision

ORCODE publishes immutable `CurriculumVersion` releases. `CurriculumAdoption` is the stable institution/curriculum relationship. Every `CurriculumAdoptionRevision` pins one exact global release; an `InstitutionConfigRevision` belongs to that adoption revision. This extra revision boundary keeps institution configuration tied to the exact adopted global version.

Super Admin creates a school configuration draft and explicitly activates it. Activation supersedes the previous configuration without mutating its rows. Overrides remain school-local and separate from ORCODE content. Assignments and Journeys pin the adoption revision, global release, and active configuration revision. Global updates never silently alter existing learning contexts.

Compatible overlay values may be carried to a new release only when stable activity IDs remain and fields do not conflict. Conflicts require institution review. Published releases, attempts, and assessment results are not overwritten or deleted.

## Consequences

- Reproducible student history and clear global/local ownership.
- Additional adoption/configuration revision records and compatibility checks are required.
- Super Admin is the only V1 administrative role and controls permitted school-specific fields.
- Analytics can segment outcomes by curriculum and configuration revision.
