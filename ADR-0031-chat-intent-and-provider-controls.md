# ADR-0031: Keep learning intent and model controls inside Chat

**Status:** Accepted  
**Date:** 2026-12-10

## Context

Chat is ORCODE's primary learning entry point. A learner needs to choose between a focused answer and guided Journey planning without leaving the conversation. Model connection and selection also need to stay accessible without permanently taking over the header. A second Journey workflow or a separate provider-management page would duplicate existing orchestration and fragment the learning path.

## Decision

- Put **Quick answer**, **Saved-source research**, and **Learning Journey** in the Chat composer.
- Saved-source research remains in the current conversation and uses the Knowledge retrieval/citation contract; it does not open a separate Search view.
- Route Journey intent through the existing saved conversation and `completeConversationTurn` path. Persist an explicit instruction alongside the learner's goal so the kernel's explicit-intent detection reliably starts its existing clarification and draft workflow.
- Render that instruction as a Journey label and show only the learner's goal in the transcript.
- Put provider, model, refresh, and provider-key actions in one compact Chat header popover; retain explicit connection and privacy confirmation for external providers.
- Keep code-drafting access in the composer toolbar and preserve its existing copy-only boundary.
- Continue to render ORCODE-owned visual components with Tailwind utilities; the existing animation stylesheet remains the only chat-specific custom CSS.

## Consequences

Chat UI owns only presentation and intent selection. Journey records, clarification, source retrieval, validation, provider credentials, and model routing stay in their existing owning systems. The saved prompt remains retryable after provider failure. A small intent instruction is part of the persisted user message and is translated to a compact badge in the transcript.

## Verification

The ORCODE package test suite and desktop browser/Node builds pass. In this Windows execution environment the Electron executable exits before showing a window (`-2147483645`) with no startup stderr, so visual inspection of the rebuilt desktop remains pending.
