# ORCODE Design System

Updated: 2026-12-11

## Product direction

ORCODE is a local-first learning studio for asking questions, building Learning Journeys, studying trusted material, and practicing code. Chat and Journeys are core product surfaces; embedded Theia is one coding tool inside the learning flow. The interface should feel focused, capable, and welcoming to learners rather than like a generic AI dashboard or a repackaged IDE.

**Visual north star:** a precise learning workspace with quiet confidence—clear editorial hierarchy for lessons, responsive controls for practice, and restrained purple accents that make the next useful action obvious.

## Brand and visual tokens

| Token | Value | Use |
|---|---|---|
| App canvas | `#0a0a0a` | Main application background |
| Navigation surface | `#0b0b0e` | Activity rail and navigation |
| Raised surface | `#101014` | Editors, dialogs, and focused panels |
| Text primary | Zinc 100 / `#f4f4f5` | Titles and essential content |
| Text secondary | Zinc 400 / `#a1a1aa` | Reading copy and descriptions |
| Text quiet | Zinc 500 / `#71717a` | Metadata and secondary labels |
| Accent | Violet 400–500 | Primary actions, focus, selected state |
| Success | Emerald 300–400 | Completed tasks and successful checks |
| Warning | Amber 200–300 | Recoverable guidance and unmet conditions |
| Error | Rose 200–300 | Actionable errors only |

Use the existing black, gray, white, and violet palette. Keep purple for interaction and learning progress; do not add decorative gradients, glowing borders, or color-only status cues. Use the established Tailwind utilities and `orcode-design-system.ts` primitives before introducing new token values.

## Typography and language

- Use the existing sans-serif UI stack for interface and lesson text; use the existing monospace stack for code, keyboard shortcuts, and line numbers.
- Use a calm, readable scale: 28–32 px page titles, 20–24 px section titles, 14–16 px reading text, 12–14 px control text, and 11–12 px metadata. Arabic reading copy needs generous line height (about 1.7–1.9) and must not inherit English uppercase tracking.
- Set direction from the actual content. Arabic prose is RTL and aligned to the reading start; English passages, code, file paths, language names, version strings, and keyboard shortcuts are isolated LTR with `dir`, `dir="auto"`, or `<bdi>` as appropriate.
- Keep hierarchy markers (`1`, `1.1`, `1.1.1`) independent from titles so mixed-script bidi rules cannot reorder them. Preserve the numbering in both navigation and article headings.
- Never truncate essential Arabic lesson titles or instructions when a wrap can preserve clarity. Prefer logical Tailwind spacing (`ps`, `pe`, `ms`, `me`, `border-s`, `border-e`) over physical left/right rules in bidirectional layouts.

## Layout and components

- Keep the desktop-first single-window shell: compact activity rail, contextual navigation only when useful, one top bar, and a spacious central work area.
- Journeys follow a documentation reading pattern: stage outline, one focused lesson in the center, and an on-page outline where width permits. On narrow windows, collapse supporting outlines before squeezing lesson content.
- Treat the lesson as a document and practice as a distinct activity. The Journey mini editor stays compact and LTR; the full embedded Theia workspace remains a separate, connected coding surface.
- Use a 4 px spacing rhythm with larger gaps at section boundaries. Use surfaces only to group related controls or content; avoid wrapping every paragraph in a card.
- Buttons and icon controls need visible focus, clear disabled states, and practical hit areas. Progress and status must include readable labels, not color alone.
- Keep empty, loading, error, and completed states aligned to the same visual hierarchy as their normal state.

## Implementation constraints

- Build ORCODE-owned interface styling with Tailwind utility classes. Do not add standalone CSS; custom CSS remains limited to animation keyframes.
- Reuse existing React, Tailwind, icon, and Theia components. Do not add a second component framework or a duplicate editor runtime.
- Preserve local-first data flow, Journey/revision behavior, provider boundaries, and current actions while redesigning presentation.
- Do not invent analytics, model claims, source provenance, grades, or learning outcomes in UI copy.
- Verify the actual rendered desktop and narrow-window surfaces, with Arabic and English content, code editing, keyboard focus, and scrolling—not just a successful bundle build.
