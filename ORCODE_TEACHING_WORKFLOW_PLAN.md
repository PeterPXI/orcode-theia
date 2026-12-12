# ORCODE Teaching Workflow and Editor Integration Plan

Updated: 2026-12-10

## Goal

Make a Journey teach and practice a skill in a connected loop: ORCODE clarifies the learner's goal, maps the course, writes lessons in small validated units, demonstrates a solved example, gives the learner a related exercise, and hands larger work to the embedded Theia workspace. The result of a run returns to the learner's Journey context. ORCODE remains the authority for the Journey version, instructions, progress, and recorded evidence; Theia remains the coding surface.

## Evidence-informed teaching choices

- **Retrieve, then explain:** include short recall prompts at later points in a Journey and ask learners to recall before rereading. Spacing and retrieval practice have broad support, including a recent review of the cognitive science and a classroom meta-analysis; effect sizes vary by task and context.
- **Worked example, then independent attempt:** teach unfamiliar programming ideas with a runnable example and a short walkthrough before fading to a partly completed snippet and an independent task. Do not make beginners infer the whole solution from a blank editor.
- **Chunk programming tasks:** state the immediate subgoal, what observable output to expect, and one next action. Programming-teaching guidance supports breaking examples into meaningful subgoals.
- **Actionable feedback:** the mini editor compares bounded local output with the exact answer attached to the selected Journey revision, shows the difference, and reveals hints progressively. A larger Theia task returns its run output to the ORCODE task panel, where the learner can inspect criteria and decide what to change.
- **No agent-count theater:** multiple prompts are used to give each stage one job and keep outputs reviewable. The V1 uses the learner-selected provider/model, sequential bounded calls, strict contracts, and deterministic local validation. More prompts or models do not by themselves make a better tutor; a second model reviewer is a later opt-in if it demonstrates better content quality at acceptable latency and quota cost.

Research references: [spacing and retrieval practice review](https://www.nature.com/articles/s44159-022-00089-1), [2026 classroom meta-analysis](https://link.springer.com/article/10.1007/s10648-026-10225-5), [worked examples and fading](https://www.sciencedirect.com/science/article/pii/S0959475216303103), [programming-teaching subgoals](https://journals.plos.org/ploscompbiol/article?id=10.1371%2Fjournal.pcbi.1006023), [LLM tutoring systems survey](https://ijcai.org/proceedings/2026/875), and [novice programming feedback mapping](https://www.infedu.vu.lt/journal/INFEDU/article/733/info).

## Journey generation contract

The generation path is a sequential pipeline. Each stage uses the same selected model so provider policy and learner privacy remain explicit.

1. **Intent and clarification:** the existing chat flow saves goal, scope, experience, schedule, answer/skip history, and assumptions. It may ask one focused question per turn, up to the current limit.
2. **Curriculum map:** the model returns only a compact outline with outcomes, numbered stages, objectives, prerequisites, observable criteria, time estimates, source markers, and prerequisite edges. ORCODE validates stage counts, types, source references, and graph structure before content generation.
3. **Lesson studio:** ORCODE requests two stages at a time. The model writes the stage explanation and activities; programming stages include a tiny worked example, its exact output, a line-by-line walkthrough, editable starter code, exact expected output, progressive hints, and a larger code challenge/project for Theia. Later stages include retrieval checkpoints and build toward a capstone where appropriate.
4. **Local assembly and validation:** ORCODE checks that every requested stage appears once, then runs the assembled content through the existing Journey schema validator. The plan is committed as one draft only after all batches pass. Source citations remain the exact previously retrieved source versions. Failed or partial output never creates an active Journey or partial curriculum.
5. **Review and acceptance:** the learner can inspect and edit the draft, then accept it. Accepted versions remain immutable; edits are new revisions/branches, so code expectations and activity instructions never drift beneath saved attempts.

The generator does not claim that code has executed. Only the local runner supplies the output comparison. Output strings are educational checks, not hidden tests, grades, or mastery claims.

## Connected learner and editor workflow

`Chat goal → clarification → curriculum map → lesson content → review/accept → numbered stage → lesson → worked example → mini editor and exact output check → progressive hint if needed → larger code challenge → open revision-pinned Theia workspace → create starter from that activity's saved code exercise → edit/run in Theia → inspect output, lesson context, and success criteria in the adjacent ORCODE panel → learner self-check submission → return to the same Journey stage.`

Contracts:

- Mini exercise check resolves `{ journeyId, journeyRevision, stepId, activityId }` in the main process and selects only the pinned exercise/example expected output. The caller cannot submit an arbitrary expected answer. The small Journey editor provides syntax colors, line numbers, indentation and bracket-pair editing, and Ctrl+Enter; it does not load Theia or gain project/file access.
- Mini checks have a 5-second process timeout and 8 KiB output cap, create no task submission, and do not unlock a Journey stage.
- A Theia task guide is seeded once from the pinned activity and includes its stage objective, explanation, worked example, instructions, and success criteria. Existing learner files and existing guides are not overwritten.
- The adjacent task panel shows the same context and offers a one-click copy of the worked code example for pasting into the editor. `Create starter` uses the activity's pinned starter code when the language matches; existing starter files are never overwritten.
- Theia runs use the existing bounded task runner. ORCODE stores attempt/output/source hashes and only accepts a learner-reviewed self-check against the same revision and file snapshot. A local exit code is not proof of correctness or mastery.
- There is no direct LLM write into editor files and no direct model update of assessment/progress state. The learner controls code edits and confirms their own criteria.

## Delivery phases

### T1 — Split course mapping from lesson generation (implemented in the current slice)

Add outline and stage-content prompt contracts; generate content in two-stage batches; validate each response and the assembled draft; preserve the existing clarification and acceptance lifecycle. Acceptance: a valid outline without content is rejected from final persistence; duplicated/missing stages fail closed; partial model output leaves a retryable planning session; exact source markers survive assembly.

### T2 — Worked example and practice loop (implemented in the current slice)

Persist worked example code/output/walkthrough and progressive hints in the revision-pinned `code_exercise_json`; provide separate Run example and Check answer actions; compare against exact pinned output; show output differences and one hint at a time. Acceptance: a historical revision checks its own output, not a later revision; malformed exercise data is rejected; runs remain separate from Journey/task evidence.

### T3 — Theia handoff context (implemented in the current slice)

Pass the stage explanation/objective and worked example through the revision-pinned activity resolver, initial task guide, ORCODE side panel, and starter creation. Acceptance: Theia opens in the same ORCODE window at the correct task folder; starter code is drawn only from the exact activity revision; copied example stays learner-triggered; prior work is not overwritten.

### T4 — Adaptive feedback and study scheduling (next)

Add optional learner-invoked tutor feedback based on the current activity, source snapshot, code, and bounded run result; model output must be advice only, without file writes or progress mutation. Add device-local retrieval reminders/revisit suggestions based on completed stages, with pause/disable controls. Acceptance: provider errors preserve code and progress; no scheduled suggestion is presented as evidence of mastery; all sent context is shown and provider disclosure remains consistent.

### T5 — Quality and safety gate (release dependency)

Evaluate lesson accuracy, runnable examples, hint usefulness, language alignment, and stage-to-task continuity across a small human-reviewed curriculum set. Add safe OS-level process controls before positioning arbitrary code execution as learner-safe. Track latency, prompt count, token spend/quota, and retry rates locally with opt-in diagnostics only. Acceptance: tests cover schema rejection, migration/backup round trip, revision isolation, runner limits, and full desktop learner flow; packaged recovery and visual acceptance pass. Compilation alone is not acceptance.

## Risks and deliberate limits

- More provider calls increase latency and may use more free quota. Two-stage batches keep each completion bounded; progress is saved as a planning session, but the current version does not persist generated batches individually, so retrying a failed batch restarts lesson expansion. Add per-batch checkpointing only if observed failures justify its data/migration complexity.
- Models can still produce inaccurate explanations or incorrect expected output. The local runner can verify output only against the model-authored expected string. Human review/verified curriculum packs and trusted tests remain release dependencies for authoritative assessment.
- Model-written code is untrusted. The runner has time/output limits but is not an OS sandbox. Do not execute a snippet the learner does not trust.
- Spaced repetition and retrieval practice are instructional strategies, not guarantees of retention; let the learner control reminder frequency.
- Current evidence does not establish that a multi-agent workflow is superior for ORCODE. The architecture splits pedagogical responsibilities, not model identities.

## Current implementation boundary

Implemented in this increment: multi-pass outline/content generation, batch-local JSON validation through the existing Journey validator, immutable storage of worked examples and hints, separate mini-example/practice execution, progressive hints, stage context visible in the Theia side panel and initial task guide, and starter code sourced from the pinned Journey activity. `npm.cmd run build:desktop` passed with zero TypeScript/bundle errors. No unit/integration tests were added or run. No separate agent framework, cloud service, automatic code editing, formal grading, mastery inference, or OS sandbox is added.

Next: complete desktop interaction review of the generated pipeline with the selected Google AI Studio/OpenRouter/local provider, assess Arabic lesson quality and mobile/narrow-window layout, then decide whether resumable per-batch generation or opt-in tutor feedback is the next justified change.
