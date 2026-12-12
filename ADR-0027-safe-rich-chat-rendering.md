# ADR-0027: Safe rich rendering for chat messages

**Status:** Accepted
**Date:** 2026-12-05

## Context

Chat currently persists assistant and user messages as plain Markdown text. Rendering every response as raw text makes learning plans, explanations, citations, and code examples difficult to scan. Assistant text can come from a remote provider, so presentation must treat it as untrusted input. Reusing an entire chat application would also introduce a second product shell, data model, and provider stack.

## Decision

- Use `markdown-it` as a directly declared dependency of `orcode-learning` for the ORCODE-owned renderer.
- Disable raw HTML, suppress remote images, rely on the parser's unsafe-link validation, and set `noopener noreferrer` on rendered links.
- Escape fenced code and present it with a language label and exact-text copy action. Chat code blocks are display/copy only and never execute code or create tasks.
- Keep stored message content and citations as the source of truth; rich rendering is a view concern.
- Adapt the short-lived copy-feedback timing pattern from LibreChat's MIT-licensed `useCopyToClipboard` hook. Preserve the copyright/license notice in `THIRD_PARTY_NOTICES.md` and the source reference in the helper.

## Consequences

- Headings, lists, links, inline code, and code examples are more readable without changing conversation or Journey persistence.
- A focused dependency and renderer integrate with the existing desktop client; ORCODE does not install or embed LibreChat's API, database, or full client.
- Unit checks must cover HTML injection, unsafe links, remote images, code escaping, and copy-control feedback.
- Streaming, message editing/branching, syntax highlighting, and editor execution remain separate product work and cannot be inferred from Markdown presentation.
