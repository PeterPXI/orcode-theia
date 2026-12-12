# ORCODE project instructions

## Product and visual boundaries

- Read `DESIGN.md` before changing ORCODE's visible interface; it is the design source of truth for brand, RTL/LTR behavior, typography, layout, and implementation constraints.
- ORCODE is a local-first learning workspace. Chat and Learning Journeys are core surfaces; Theia is embedded as the coding environment, not the whole product.
- Keep visual identity black, white, and gray with a restrained purple accent. Build ORCODE styling with Tailwind utilities; do not add standalone CSS except animation keyframes.
- Preserve existing workflows, learning records, permissions, provider behavior, and local data while changing presentation.

## Using UI skills

- Use `frontend-app-builder` to establish and implement the requested interface direction when a broad redesign is authorized. Existing architecture and `DESIGN.md` constrain its output.
- Use `impeccable` for critique, typography, accessibility, responsive polish, and final refinement. Do not let generic heuristics override the user's product rules or `DESIGN.md`.
- Keep these responsibilities sequential: choose one direction, implement it using existing components, then critique and correct. Do not let multiple skills independently redesign the same screen.
- Review screenshots at desktop and narrow widths with Arabic and English content. If the desktop runtime prevents a live capture, report that limitation; a build alone is not visual verification.

## Engineering

- Reuse the existing React, Tailwind, Electron, and embedded Theia architecture. Avoid a second UI framework or editor runtime.
- Keep Journey numbering, saved revisions, mini-exercise behavior, and task handoff unchanged unless the user explicitly requests product behavior changes.
- Do not run automated test suites unless the user asks; build and static inspection are permitted verification.
