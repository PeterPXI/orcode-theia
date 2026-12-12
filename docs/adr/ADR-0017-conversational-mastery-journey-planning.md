# ADR-0017: Conversational Mastery Journey Planning

- **Status:** Accepted and implemented as the first planning milestone
- **Date:** 2026-12-04
- **Decision owners:** ORCODE product and engineering

## Context

The first Journey prototype collected a title and objective in a form and generated a small plan in one model call. It did not capture scope, prior knowledge, learner preferences, skipped questions, or assumptions, and its steps did not contain usable learning activities. The product needs to distinguish ordinary chat from an explicit request for a personalized mastery Journey while keeping model output local and untrusted.

## Decision

1. Conversation & Intelligence remains the entry point. Ordinary questions produce normal assistant text. A clear mastery-Journey request may produce a structured clarification action or a structured draft action through a bounded local-model contract.
2. The model asks at most one consequential question per turn and no more than four across the planning session. Scope, target result, prior experience, pace, and preferred approach are only clarified when the answer could materially change the Journey.
3. The local core stores a `JourneyPlanningSession` linked to its conversation. The session owns profile fields, ordered clarification questions, answers or explicit skips, assumptions, lifecycle status, and the resulting Journey reference.
4. A ready session may create one unaccepted Journey draft. The draft stores a target mastery level, measurable outcomes, effort estimate, connected stages, explanations, prerequisites, activities, instructions, success criteria, and stage completion criteria. The repository validates all model-supplied values and the stage graph.
5. A Journey draft remains inactive until the learner accepts it. Acceptance updates the Journey and planning-session lifecycle. A local model response, code-output claim, or run result cannot establish mastery.
6. Journey generation does not invent research citations. Exact-version source grounding remains a separate Knowledge & Sources dependency.
7. Planning sessions and Journey records stay device-local in the existing persistence port. No cloud service, remote model, or Theia dependency is introduced.

## Consequences

- The chat route can resume from persisted planning state after a restart and preserves ordinary chat behavior.
- Skips and stated assumptions are inspectable with the saved draft, and invalid structured output cannot become an active Journey.
- The current implementation supports draft creation, explicit cancellation before draft creation, and acceptance, but not revision editing, dedicated resume/status controls, per-stage progress, project handoff, submissions, assessment, or evidence-derived mastery.
- A routing system instruction is combined with the Local Model Provider's fixed ORCODE instruction. The model protocol is internal to the app; renderer callers cannot place system instructions after the first message.
- Deterministic fake-model tests establish the local workflow contract. Live output quality still requires verification against an installed Ollama model.

## Verification

`npm.cmd --prefix orcode-learning run test` covers ordinary-chat fallback, saved clarification, learner profile and assumption persistence, answer skip, detailed draft validation, acceptance, storage reload, malformed plans, invalid graph recovery, and local-model input boundaries. `npm.cmd run build:desktop` verifies the ORCODE shell and embedded Theia bundles.
