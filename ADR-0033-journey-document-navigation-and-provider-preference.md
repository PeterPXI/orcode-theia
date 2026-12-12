Superseded for Journey page layout by ADR-0034. The provider preference decision remains active.

# ADR-0033: Journey documentation layout and provider preference

**Status:** Accepted  
**Date:** 2026-12-10

## Context

The Journey detail view used a wide, permanent outline column beside an application sidebar. This reduced the lesson reading area, crowded stage summaries, and made mixed Arabic/English content hard to scan. The knowledge source library also occupied a permanent activity-rail slot despite being supporting material for Chat and Journeys. Provider defaults were inconsistent with the current product trial on Google AI Studio.

## Decision

- Keep the Journey overview and each stage as separate document-like sections, numbered hierarchically.
- Put section navigation in a compact sticky top selector instead of a tall contents rail.
- Hide the wide contextual sidebar in Journey and Sources views; keep Chat history and Workspace actions in the sidebar where they are useful.
- Keep Chat, Journeys, and Workspace in the activity rail; open Sources from the top bar.
- Set Google AI Studio as the first-run provider preference. Require explicit key setup/provider use before sending requests externally. Keep OpenRouter and local Ollama selectable.
- Store the preference in device-local browser storage and synchronize the Settings gear with Chat's provider picker. Keep credentials in Electron's secure credential storage.
- Let each Journey text field choose its writing direction with `dir="auto"`; keep layout controls and numbered identifiers stable when Arabic text is RTL.
- Request Electron's single-instance lock so a subsequent launch activates the existing main window rather than creating another app window.

## Consequences

- Journey content gains reading width and the section hierarchy remains visible without a second navigation column.
- Source management remains available while the activity rail has fewer permanent destinations.
- First-time provider settings match the Google AI Studio testing path; changing the preference does not transmit data or create a key.
- Provider preference is a presentation choice, not an application record or secret.
- The single-window behavior prevents overlapping ORCODE instances, while users can still navigate among Chat, Journeys, Sources, and Theia within the same window.
- Verification must inspect Arabic and English Journeys, narrow-window navigation, provider synchronization, and app relaunch behavior.

## Alternatives considered

- Keep the permanent Journey outline and collapse only the application sidebar: still consumes reading width and the numbered outline is difficult to use on narrow windows.
- Move Sources to another vertical panel: repeats the same permanent-space cost; the top bar gives direct access without a new page category.
- Default to local Ollama: appropriate for offline privacy, but conflicts with the currently selected Google AI Studio testing setup. Ollama remains one click away in Settings.
