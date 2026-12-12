# ADR-0036: Manage local chat history without breaking Journey provenance

**Status:** Accepted  
**Date:** 2026-12-11

## Context

Chat conversations are local ORCODE records, but a Journey can retain the source conversation ID and an unfinished Journey planning session requires its conversation ID. Removing a conversation record outright would make the saved core state invalid or break those links. At the same time, learners need to rename and remove chats from the visible conversation list and expect a confirmed delete to clear their conversation content.

## Decision

- The Chat sidebar owns conversation creation, listing/opening, title editing, and deletion controls; business mutations remain in `OrcodeCoreRepository`.
- Deletion clears the conversation title and messages, updates its deletion timestamp, and hides the record from `listConversations` and `getConversation`.
- Keep a minimal tombstone carrying the conversation ID and timestamp in the local core state while Journeys or planning sessions may refer to that ID. Do not retain the prior chat title or message contents in that tombstone.
- Do not cascade chat deletion into Journeys, Journey revisions, or planning sessions. Those records remain owned by the Learning Journey system.
- Confirm deletion before committing it. If the active chat is deleted, select the most recent remaining chat or create a new empty conversation.
- Keep the Chat interface in English to match the current main shell. Let message content itself use automatic text direction for Arabic, English, and code.

## Consequences

Visible chat history is removed immediately and linked Journeys remain valid. The core state has a small internal tombstone after deletion; this is not shown in the UI and is not a recoverable chat. `appendMessage` and `renameConversation` reject tombstones so deleted history cannot be repopulated accidentally. Future hard deletion requires first defining a Journey provenance migration or detachment policy.

## Verification

`npm.cmd run build:orcode` passes after the repository and UI changes. The Chat view still needs live visual review after the Electron launch issue is resolved. No automated tests were run in this increment.
