# ADR-0034: Three-column Journey documentation layout

## Status

Accepted. This supersedes the Journey layout portion of ADR-0033. ADR-0033's provider-preference decision remains active.

## Context

Learners need to understand where they are in a multi-stage Learning Journey, read one lesson without crowding, and jump to a specific section without losing orientation. The earlier compact top selector hid the overall curriculum outline and did not give direct access to section headings in the current lesson. The approved visual reference uses the same three-region structure as a technical documentation site.

## Decision

Use three coordinated regions on desktop:

1. A left navigation lists the Journey overview and its ordered stages, including each stage's local progress state.
2. A center article shows the overview or one selected stage with the existing hierarchical numbering, Arabic RTL content, and inline activities.
3. A right on-page outline lists sections in that article, follows the visible section, and scrolls to the selected objective, lesson, activity, checkpoint, or progress control.

Selecting an item in the left outline changes the center article and rebuilds the right outline. For narrower windows, hide the side outlines and keep a compact stage selector so the article remains usable. Use Tailwind utilities for layout and responsive behavior; preserve automatic direction for learner text and stable numbering/control direction.

## Consequences

The page makes Journey position and lesson structure visible at the same time, and a learner can navigate without returning to the overview. The three-column layout reserves more horizontal space and therefore appears only at desktop width. Scroll targets must have stable IDs that correspond to entries in the right outline. The on-page outline depends on IntersectionObserver for its active-section indicator, with direct navigation remaining usable if that API is unavailable.
