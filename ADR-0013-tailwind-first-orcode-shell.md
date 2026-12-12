# ADR-0013: Tailwind-first ORCODE shell styling

**Status:** Accepted
**Date:** 2026-12-04

## Context

ORCODE's primary experience is moving from a Theia-hosted page to an ORCODE-owned local desktop shell. The user requires a consistent Tailwind utility design system and does not want handwritten CSS for product styling; animation keyframes are the permitted exception. The shell also needs a build that works without loading styling code from a remote CDN.

## Decision

- Use Tailwind CSS 4 with its CLI as a local build dependency.
- Scan the ORCODE shell, shared Chat, and shell HTML sources; emit generated CSS into the shared Chat source and package output so both the Electron shell and optional Theia view can load it.
- Keep authored shell and Chat presentation in Tailwind utility classes and shared utility tokens.
- Keep custom CSS limited to the Chat animation keyframes in these converted views.
- Include Tailwind Preflight in the ORCODE desktop shell stylesheet so browser-native controls cannot leak into shell UI. Do not inject that reset into the standalone Theia workbench stylesheet because it could change editor controls and layout.
- Keep legacy Theia Academy/workbench styles isolated from the new ORCODE shell migration; migrate them when that surface is redesigned.

## Consequences

- Shell and shared Chat styles are deterministic and available offline at runtime.
- The generated CSS is part of the desktop build and must be regenerated whenever scanned source classes change.
- The Theia workbench's legacy Academy and navigation styling still uses existing CSS; it is not part of the new shell's design system yet.
- The Tailwind CLI and generated CSS add a build dependency and output artifact, but no runtime styling service.
