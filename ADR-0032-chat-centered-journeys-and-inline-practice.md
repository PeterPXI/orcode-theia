# ADR-0032: Chat-centered learning and documentation-style Journeys

**Status:** Accepted  
**Date:** 2026-12-10

## Context

The Search-centered shell grouped Research, Journeys, and Sources under one route, but research is already a way to answer a question in Chat and should not appear to be a separate product. Journey pages also presented too much stage content in one long page and provided no small way to practice code immediately. A full Theia workspace is appropriate for projects, not short lesson snippets.

## Decision

- Remove the Search destination and route all learning conversation through Chat.
- Provide three Chat intents: quick answer, saved-source research, and Learning Journey. Research remains in the saved conversation and consumes exact local source citations.
- Keep Sources as the place to import and manage local material. Preserve existing Research conversations in Chat.
- Present each Journey as a summary/overview plus one stage page at a time, with a contents outline, progress, previous/next navigation, and documentation numbering such as `1`, `1.1`, `1.2`, and `1.3.1`.
- Allow a short activity to contain an optional revision-pinned mini code exercise with language, starter snippet, and expected stdout. A lightweight editor and Check action return bounded output and match feedback. The renderer cannot choose the expected answer.
- Keep mini-check output separate from task submissions, assessments, and official progress. Larger code challenges/projects continue through the revision-pinned Theia task workflow.
- Keep ORCODE-authored renderer styling in Tailwind utilities; custom CSS remains limited to animation.

## Consequences

Learners stay in one conversation while switching between explanation, sourced answers, and Journey planning. A learner can navigate a Journey like technical documentation and practice in place. Mini checks are local executable code and have timeout/output limits, but they are not isolated from the operating system; execution must not be promoted as safe for untrusted code until OS-level isolation exists. Migration 11 adds a nullable `code_exercise_json` column to the normalized Journey activity table; the same data is retained in immutable activity/revision snapshots. No separate table or competing source of truth is introduced.

## Verification

- Verify quick-answer, saved-source-research, and Journey intents in Chat, including saved prompt recovery and exact citation rendering.
- Verify Journey overview, numbered one-stage pages, outline navigation, progress state, and next/previous transitions.
- Verify mini-check pass, mismatch, timeout, output limit, stale/missing activity, and protection of the versioned expected output from renderer input.
- Verify that a mini check never creates a Theia task attempt, task submission, stage completion, assessment, or skill result.
- Verify larger code challenges still open the exact activity revision in embedded Theia and preserve existing stage gates.
- Verify no Search item remains in shell navigation or desktop menu and Sources remains directly reachable.
- Run Chat/Journey tests, task runner tests, desktop build, responsive navigation tests, and manual single-window visual review.
