# ADR-0031: Staged teaching generation and revision-pinned editor feedback

**Status:** Accepted  
**Date:** 2026-12-10

## Context

The Journey generator previously asked one completion to clarify the learner, build the whole course, write every explanation/activity, and create all code examples. Long output was liable to truncate and made curriculum mapping, lesson quality, and executable practice one opaque operation. The product also had a revision-pinned mini code check and a separate Theia task handoff, but a solved example and its instructional context did not consistently travel with the task.

Learning-design references support retrieval practice, spaced review, worked examples followed by gradually faded practice, and breaking programming work into observable subgoals. These references support the teaching choices; they do not establish that multi-agent or multi-prompt systems are inherently more effective. See [ORCODE_TEACHING_WORKFLOW_PLAN.md](ORCODE_TEACHING_WORKFLOW_PLAN.md) for references and limits.

## Decision

1. Keep Journey generation in ORCODE Intelligence and Journey modules; do not add a new service or agent framework.
2. Use the same selected model/provider in sequential stages: existing clarification/routing, compact curriculum outline, then lesson/activity expansion in two-stage batches.
3. Validate every batch's stage identity and validate the assembled plan against the existing Journey schema before creating a single editable draft. No partial or active Journey is created on a truncated batch.
4. Store worked-example code, exact example output, walkthrough, hints, starter code, and practice expected output inside the existing revision-pinned `code_exercise_json`. This is a backward-compatible payload addition; it needs no schema migration and introduces no second source of truth.
5. Keep the mini editor contract revision-bound: Electron main resolves either the worked-example or practice output from the stored activity, executes locally with current bounds, and returns output only. A mini check does not update progress or create assessment/task evidence.
6. Carry the pinned stage objective and explanation into the Theia task context. Seed starter files from the pinned exercise only when languages match, never overwrite an existing file, and leave code insertion to the learner (explicit copy action).
7. Preserve the separate learning facts: process output is a run result; a Journey submission is learner self-check; neither is a grade or mastery declaration.

## Consequences

**Benefits:** Smaller model outputs; clearer separation of curriculum map and teaching content; the learner sees a concrete example before attempting a related snippet; the same context follows a task into Theia; output checks use the expected output tied to that activity revision.

**Costs/limits:** A Journey uses one outline completion plus multiple lesson completions, increasing latency and free-model quota use. Batches are currently held until the whole plan is ready; retry after a mid-generation failure repeats earlier lesson batches. Models can still write inaccurate explanations or expected output; local comparison only checks against the model-authored string. The runner has timeout/output limits but is not an OS sandbox.

## Deferred

Persisting each generated batch, using different models by stage, a second-model editorial review, model-generated live run feedback, spaced reminders, trusted grading, and safe OS-level execution remain deferred. Each needs evidence of product value, bounded privacy/cost, and its own acceptance contract.

## References

- [ORCODE teaching workflow plan](ORCODE_TEACHING_WORKFLOW_PLAN.md)
- [Nature review: spacing and retrieval](https://www.nature.com/articles/s44159-022-00089-1)
- [Classroom meta-analysis (2026)](https://link.springer.com/article/10.1007/s10648-026-10225-5)
- [Worked examples and fading](https://www.sciencedirect.com/science/article/pii/S0959475216303103)
- [Teaching programming with subgoals](https://journals.plos.org/ploscompbiol/article?id=10.1371%2Fjournal.pcbi.1006023)
