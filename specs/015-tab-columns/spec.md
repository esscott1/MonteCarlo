# Feature Specification: More tab columns when the Scenario runner's inputs are wide

**Issue**: #139 (https://github.com/esscott1/MonteCarlo/issues/139)

**Feature Branch**: `feature/139-tab-columns`

**Created**: 2026-12-24

**Status**: Approved (minimal-scope review by agent 2, under the owner's multi-agent pipeline of 2026-12-24)

**Input**: Issue #139 and the owner's request (2026-12-24): "make a spec and use this multi-agent team framework to implement ... #9", follow-up 9 of the #136 process review, "More tab columns when the inputs are wide". When the inputs tile is wide (for example with the chart hidden), the tabs' field grids use more than two columns, so more fields fit side by side; at today's widths the layout is unchanged; nothing about the simulation or its results changes. Every tier. Keep the scope minimal.

## Background

Since #136 a visitor can hide the Scenario runner's balance chart, and the inputs tile then takes the whole width of the Your inputs section (about 1,170px in a 1,200px window, up to 1,200px in windows about 1,232px and wider). Each tab still lays its fields out in at most two columns, so in the wide tile each column is very wide and sparse: on Demographics, the Birthdate field starts around the middle of the page.

With the chart shown, the inputs tile is never wider than 868px today (about 851px with a classic Windows scrollbar): about 460px beside the chart in a 1,200px window, and the full page width only when the tiles stack, in a window 900px wide or narrower. The Optimal page shares the tabs' markup and layout rules but has no Hide chart, so its tile has those same widths.

## Clarifications

### Session 2026-12-24

Answered by the minimal-scope reviewing agent (agent 2), not the owner, under the owner's multi-agent pipeline; each takes the smallest reasonable choice.

- Q: Should each annuity's own fields on the Annuity tab (Plus) also use more columns in a wide tile? → A: No. Only Demographics and Your Money change; the Annuity tab keeps today's layout at every width.
- Q: In three or more columns, what order do Your Money's three balance boxes take? → A: The order they have in the page today (Tax Deferred, Roth, Brokerage, the order keyboard and screen-reader users already meet), side by side with no empty gap; no box is moved in the page.
- Q: Demographics' filing status runs across the whole tab between Birthdate and Horizon, so with nothing moved its first row can only hold two fields; how do three fit? → A: In the wide layout only, the filing status takes one cell in its place (for example Plan start date, Birthdate, Filing status in the first row and Horizon, Iterations below in three columns), with nothing moved in the page. Rejected: filling cells out of order (what's seen would differ from keyboard and screen-reader order), and keeping it full width (rows of two, which doesn't meet the request).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Use the freed width for more fields side by side (Priority: P1)

A visitor on a desktop hides the chart to give the inputs more room. Demographics and Your Money now show their fields in three or four columns instead of two, so each field sits near its neighbours instead of far across the page. When they show the chart again, every tab looks exactly as it does today.

**Why this priority**: This is the whole request.

**Independent Test**: In a 1,200px-wide window, hide the chart and open Demographics and Your Money: their fields and boxes sit at least three to a row. Show the chart again and check every tab is laid out as before.

**Acceptance Scenarios**:

1. **Given** the chart hidden in a 1,200px-wide window, **When** the visitor opens Demographics, **Then** its fields sit at least three to a row, in today's order, the filing status taking one cell in its place.
2. **Given** the chart hidden in a 1,200px-wide window, **When** the visitor opens Your Money, **Then** Tax Deferred, Roth and Brokerage sit side by side in that order with no empty gap, and the grand total stays across the whole tab below them.
3. **Given** the chart hidden, **When** the visitor opens Asset Classes, Other Income, Employment or Annuity, **Then** each looks as it does today.
4. **Given** the chart shown (at any window width), or a window narrow enough that the tiles stack, **When** the visitor opens any tab, **Then** its layout is exactly today's.

### Edge Cases

- **Window resized while the chart is hidden**: the number of columns follows the tile's width as it changes; once the tile is narrower than FR-001's threshold (926px), and so whenever it is no wider than it can be today with the chart shown, the layout is today's.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When the inputs tile itself (not the window) is at least 926px wide (900px of content inside its padding and border), clear of the widest it can be today with the chart shown (868px), Demographics and Your Money MUST lay out their fields and boxes in more than two columns, at most four. Below that width the layout stays today's (see Assumptions).
- **FR-002**: Wherever the inputs tile is no wider than it can be today with the chart shown, on either page and at any window width, every tab's layout MUST be exactly today's.
- **FR-003**: In more columns, fields and boxes MUST keep today's order in the page; parts that today run across the whole tab MUST still do so (Your Money's grand total), except Demographics' filing status, which takes one cell in its place; and no box may leave an empty gap that today's layout doesn't have (Your Money's Roth box, which today spans the two rows beside Tax Deferred and Brokerage, included), so Your Money uses exactly three columns. An unfilled end of a tab's last row is not a gap.
- **FR-004**: All other tabs (Asset Classes, Other Income, Employment, Annuity) MUST keep today's layout at every width.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a 1,200px-wide window with the chart hidden, Demographics shows at least three fields in its first row and Birthdate starts in the left half of the tile, and Your Money shows its three balance boxes in one row.
- **SC-002**: With the chart shown, in a 1,200px window and in a window narrow enough to stack the tiles, every tab on both pages looks the same as before the change (compared side by side).
- **SC-003**: The existing automated tests still pass.

## Assumptions

- **"Wide" starts clear of the widest the tile can be today with the chart shown**, 868px, so FR-002 holds everywhere the chart is shown. Whether three or four columns are used at a given width is the plan's choice within FR-001 and FR-002.
- **The threshold.** FR-001 applies from the plan's threshold, a tile of 926px (900px of content); between 869px and 925px the layout stays today's. The margin keeps three cramped columns of about 270px from appearing in windows just above 900px (research.md, section 3).
- **The Optimal page needs no exception.** It shares the tabs' rules, but its tile never gets wider than 868px, so FR-002 keeps it exactly as today.
- **Display only**: field sizes, labels, values, the request, the simulation, the results, translations and paid features don't change; every tier sees the same layout.

## Out of scope

- Each annuity's own fields on the Annuity tab (Plus): they keep two columns at every width (clarification 1).
- Asset Classes, Other Income, Employment and the money-arriving rows: unchanged.
- Any change at widths the tile already has today (the chart shown, or the tiles stacked).
- Making the Optimal page's tile wider, or giving it a Hide chart.
- Resizing fields, changing labels, moving fields or boxes in the page, or new full-width parts.
- The chart, the Hide/Show chart button, the results, and any other page.
- A visitor's choice of column count, or remembering one.
- Any server, API, engine, translation or paid-tier change.
