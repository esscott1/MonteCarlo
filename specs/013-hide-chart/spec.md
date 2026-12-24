# Feature Specification: Hide the Scenario runner's balance chart to give the inputs more room

**Issue**: #136 (https://github.com/esscott1/MonteCarlo/issues/136)

**Feature Branch**: `feature/136-hide-chart`

**Created**: 2026-12-24

**Status**: Approved (minimal-scope review by agent 2, under the owner's multi-agent pipeline of 2026-12-24)

**Input**: The owner's request (2026-12-24): "On the Scenario runner page, make the balance chart presentation hideable/collapsible so more horizontal room is available for the input information. While the chart is hidden, the inputs tile uses the room the chart took; the visitor can show the chart again. Scope: the Scenario runner only. Every tier (Free). Nothing about the simulation, its results or the API changes. Keep the scope minimal."

## Background

On the Scenario runner, the Your inputs section shows the tabbed inputs tile on the left (about 40% of the width) and the Portfolio balance chart on the right (about 60%); below 900px the two stack. Nothing lets a visitor put the chart away, so the inputs never get more than their 40%.

## Clarifications

### Session 2026-12-24

Answered by the minimal-scope reviewing agent, not the owner, under the owner's pipeline.

- Q: Should the hide/show control also appear on screens narrower than 900px, where the chart is already below the inputs and hiding it gains no width? → A: Yes, it works the same at every width (no width-specific rule).
- Q: Should the page remember that the chart was hidden on the next visit or reload? → A: No; every page load starts with the chart shown.
- Q: When the inputs tile widens, should the tabs rearrange their fields into more columns? → A: No; each tab keeps today's layout rules, so the extra room makes its columns wider.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Hide the chart, and show it again (Priority: P1)

A visitor filling in the Scenario runner's inputs wants more room for them. They press **Hide chart**: the chart disappears and the inputs tile takes the whole width of the Your inputs section. They carry on and run as usual. Later they press **Show chart** and the chart is back beside the inputs, showing the latest run (or the example, before any run).

**Why this priority**: This is the whole request.

**Independent Test**: At desktop width, press Hide chart; check the chart is gone and the inputs span the section. Run a scenario, press Show chart, and check the chart is back beside the inputs with that run's balances, drawn to fit its tile.

**Acceptance Scenarios**:

1. **Given** the chart shown at 900px or wider, **When** the visitor presses Hide chart, **Then** the chart is no longer shown and the inputs tile spans the full width of the Your inputs section.
2. **Given** the chart hidden, **When** the visitor runs a scenario, **Then** the results appear below as usual and the chart stays hidden.
3. **Given** the chart hidden, **When** the visitor presses Show chart, **Then** the layout is today's again and the chart shows the latest run's balances (or the example before any run), drawn to fit its tile.

### Edge Cases

- **Page reload or a new visit**: the chart is shown.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Scenario runner MUST have one button in the Your inputs section that hides the balance chart and, pressed again, shows it. It is available to every visitor in every tier, with no paid-feature badge, and works the same at every width.
- **FR-002**: While the chart is hidden, the inputs tile MUST take the full width of the Your inputs section. While it is shown, the layout MUST be today's.
- **FR-003**: The button's label MUST say what it will do ("Hide chart" / "Show chart"), in English and Spanish, and the button MUST tell assistive technology whether the chart is shown.
- **FR-004**: A shown chart MUST display what it would had it never been hidden: the latest run's balances (or the example before any run), drawn to fit its tile at the current width.
- **FR-005**: The chart's state MUST last while the page is open (through runs and language switches); every page load MUST start with the chart shown.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At a 1200px-wide window, hiding the chart makes the inputs tile at least twice as wide as with the chart shown.
- **SC-002**: The existing automated tests still pass, and the button's text is in both languages (the translation test passes).

## Assumptions

- **Placement and look** are the plan's choice: one button near the top of the Your inputs section's tiles (not in its "Your inputs" heading, which folds the section), using the page's existing button styles and colour tokens.
- **Today's layout** (FR-002, US1) means the 40/60 split beside each other and the stack below 900px, with the new button added.
- **Display only**: hiding changes nothing about the inputs, the request, the simulation or the results; the chart keeps updating while hidden.

## Out of scope

- The Optimal page's Recommendation tile, or any other page.
- Remembering the chart's state between visits or tabs.
- Rearranging the tabs' fields into more columns when the inputs widen.
- Animation or transition when hiding or showing.
- Resizing the tiles by dragging, or any width other than "chart shown" and "chart hidden".
- Hiding other parts of the page (the results, the summary, the per-run table).
- Gordon commands to hide or show the chart; a shared link carrying the chart's state.
- Any change to the chart's drawing, data, legend or note.
- Any server, API, engine or paid-tier change.

### Removed in the minimal-scope review

- A separate keyboard and screen-reader user story: a standard button is already keyboard-operable; what's needed is kept in FR-003.
- A requirement for a visible focus style: the page's existing button styles already give one.
- A separate "show the chart again" user story: merged into User Story 1.
- Edge cases that restated today's behaviour: folding the inputs, a field failing validation, a run that fails validation, new results from Optimize, the Optimizer's hand-off, a shared link or Gordon, and a window resized while hidden (covered by FR-004).
- The requirement that the chart's state changes nothing else (request, results, shared link, Gordon): kept as one assumption, since nothing in the request touches them.
- A tier-change clause in "the state lasts while the page is open": folded into FR-005's "while the page is open".
- Success criteria that repeated requirements: one-press immediate toggle, same request hidden or shown, and a shown chart matching a fresh page's.
