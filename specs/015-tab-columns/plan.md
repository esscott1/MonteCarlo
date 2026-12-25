# Implementation Plan: More tab columns when the Scenario runner's inputs are wide

**Branch**: `feature/139-tab-columns` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

**Input**: the approved spec, `specs/015-tab-columns/spec.md` (minimal scope), and the Architect's notes on the traps the current code forces (2026-12-24), each checked against the code below.

## Summary

CSS only. The inputs tile (`.tabs-tile`) becomes a named size container, and one container query, rooted at the Scenario runner's `.inputs-layout.chart-hidden`, gives Demographics and Your Money three equal columns once the tile's content box is at least 900px wide. In that layout the filing status takes one cell in its place (`grid-column: auto`) and Roth one row (`grid-row: auto`), so Demographics reads Plan start date, Birthdate, Filing status, then Horizon, Iterations, and Your Money reads Tax Deferred, Roth, Brokerage, with the grand total still across below. With the chart shown the tile is never wider than 868px (842px of content), and the Optimal page has no `chart-hidden`, so every layout the pages have today is untouched by construction. The change is `styles.css`, a new PagesTests pin (plus two test comments), and CLAUDE.md. No markup, script, translation, server, API, Core or paid-feature change.

## Technical Context

**Language/Version**: plain CSS (no framework, no build step); C# / .NET 10 for the test

**Primary Dependencies**: none new. CSS container queries (`container-type: inline-size`, `@container`), supported by every current browser; the repo already has one container (`#optimal-card`) and uses container query units

**Storage**: none (no state; the layout follows the tile's width and the existing `chart-hidden` class)

**Testing**: xUnit `MonteCarloSimulation.Web.Tests/PagesTests.cs` (a CSS pin, written first), the full .NET and Node suites, and a real-browser check (quickstart.md) that measures SC-001 and compares every tab's geometry before and after the change for SC-002, since the repo has no DOM test harness for pages

**Target Platform**: current desktop and mobile browsers

**Project Type**: web app (static pages served by `MonteCarloSimulation.Web`)

**Performance Goals**: none beyond today's: a container query on one tile costs nothing measurable

**Constraints**:
- PagesTests captures `<div class="tabs-tile">(.*?)` literally (`InputTabs_FitTheirFields_InTwoColumns`), so the tile's markup can't gain a class or attribute: the container is declared in CSS.
- PagesTests pins the Your Money fieldset class lists (`YourMoney_StacksBrokerageUnderTaxDeferred`), the filing status's and grand total's `span-all` (`InputTabs_FitTheirFields_InTwoColumns`) and the filing fieldset (`FilingStatus_IsOnTheDemographicsTab_ForEveryTier`): with no markup change they all hold as they are.
- `optimal.html` shares every class involved; it must look exactly as today (FR-002).
- `styles.css` starts with a BOM and has CRLF line endings; keep both.

**Scale/Scope**: one container declaration, one `@container` block of three rules, one test

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|-----------|-------|--------|
| I. The goal decides | No model choice is touched; display only | Pass (n/a) |
| II. One engine | No calculation anywhere; Core untouched | Pass (n/a) |
| III. Tested before it ships | A PagesTests pin of the container and the scoped rules, written first; both suites run; a browser check measuring SC-001 and comparing every tab's geometry against a baseline taken before the change (SC-002, FR-002, FR-004), Free and Plus, both pages | Pass |
| IV. English and Spanish | No visible text added or changed; no key, no review-sheet change | Pass (n/a) |
| V. Paid features in one place | Every tier sees the same layout; no lock, badge or server check changes | Pass (n/a) |
| Governance: CLAUDE.md agrees | CLAUDE.md's tabbed-tile, Your Money and Hide chart sentences are amended in the same PR; the constitution needs no change | Pass |

Re-checked after Phase 1: unchanged, no violations, so no Complexity Tracking.

## How the page works today

- `index.html` / `optimal.html`: `<div class="inputs-layout">` holds `<div class="tabs-tile">` (the tab list and six `div.tab-panel.field-grid` panels) and the chart tile (runner) or recommendation tile (Optimal). `#panel-demographics` holds Plan start date and Birthdate (labels), `fieldset.subgroup.filing-status.span-all`, Horizon and (runner only) Iterations. `#panel-money` holds `fieldset.subgroup` (Tax Deferred), `fieldset.subgroup.span-two-rows` (Roth), `fieldset.subgroup` (Brokerage) and `p.total-line.span-all#grand-total`. Other Income and Employment are `.one-column`; Asset Classes is one `span-all` fieldset; the runner's Annuity panel has `span-all` parts and `fieldset.annuity-row.field-grid` rows with their own two-column grid, and the Optimal page's has non-`span-all` parts too.
- `styles.css`:
  - `.field-grid` (about line 814): `display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem 1.5rem`.
  - `.tab-panel.field-grid` (about line 364, specificity 0,2,0): `repeat(auto-fit, minmax(max(11rem, calc((100% - 1.5rem) / 2)), 1fr))`, `align-items: start`: two columns where two fit, else one.
  - `.tab-panel.field-grid.one-column` (0,3,0): one column.
  - `.tab-panel > .span-all, .annuity-row > .span-all` (0,2,0): `grid-column: 1 / -1`.
  - `.field-grid .span-two-rows` (about line 406, 0,2,0): `grid-row: span 2`, so in two columns Tax Deferred (row 1) and Brokerage (row 2) stack in column 1 beside Roth.
  - `.tabs-tile, .graph-tile` (about line 316): 1px border, 0.75rem padding, `min-width: 0`.
  - `.inputs-layout` is `minmax(0, 2fr) minmax(0, 3fr)`, one column at `max-width: 900px`; `.inputs-layout.chart-hidden` (about line 571, #136) is one column at every width.
  - `body` is `max-width: 900px; padding: 0 1rem`; `body.wide` (both pages) `max-width: 1200px`.
  - `#optimal-card` is the only `container-type` today.
- Widths: with the chart shown the tile is about 460px beside the chart at 1,200px, and at most 868px border box when stacked (a 900px window less 2 × 16px body padding), so its content box (less 1.5rem padding and 2px border) is at most 842px. With the chart hidden the tile is the body's width: about 1,151-1,168px border box (1,125-1,142px content) in a 1,200px window, depending on the scrollbar, and about 852-903px border box in windows of 905-935px.
- `app.js` `initChartToggle` (#136) toggles `chart-hidden` on the runner's `.inputs-layout`; nothing else reads it.

## Design

1. **The container** (`styles.css`, a new rule right after `.tabs-tile, .graph-tile { ... }`):

   ```css
   .tabs-tile {
       container-name: inputs-tile;
       container-type: inline-size;
   }
   ```

   In CSS, not markup (the PagesTests capture). Named, so a container added inside a panel later can't capture the query. `container-type: inline-size` applies style and inline-size containment only: it makes the tile neither a containing block for positioned descendants nor a stacking context (checked in Chrome 159, research.md 2), so the paid-badge flyouts and footnote tips overlay as before. Inline-size containment makes the tile's min-content width 0, which changes nothing in the `minmax(0, …)` grid tracks it sits in (research.md 2). It applies on both pages; the browser check confirms neither page's geometry moves.

2. **The wide layout** (`styles.css`, a new block right after `.field-grid .span-two-rows { ... }`):

   ```css
   @container inputs-tile (min-width: 900px) {
       .inputs-layout.chart-hidden :is(#panel-demographics, #panel-money) {
           grid-template-columns: repeat(3, minmax(0, 1fr));
       }

       .inputs-layout.chart-hidden #panel-demographics > .filing-status {
           grid-column: auto;
       }

       .inputs-layout.chart-hidden #panel-money > .span-two-rows {
           grid-row: auto;
       }
   }
   ```

   - **Threshold** (research.md 3; the spec's FR-001 and Assumptions name it, with tiles of 869-925px keeping today's layout): the container's content box at least 900px, a tile of at least 926px border box: 58px above the largest content box the tile can have with the chart shown (842px). The stacked tile is 900px minus paddings, so its content box is under 900px at any root font size, and FR-002 holds at every window width. Reached with the chart hidden in windows from about 958px (975px with a classic scrollbar); a 1,200px window gives about 1,125-1,142px. In px, not rem: the chart-shown maximum comes from a px media query, so a px threshold stays above it whatever the root font size.
   - **Rooted at `.inputs-layout.chart-hidden`**: only the runner's layout ever has the class, so the Optimal page and every chart-shown width can't match, whatever the tile's width (FR-002 by construction, not just by measurement).
   - **Only the two panels, by id** (FR-004): a generic `.tab-panel.field-grid` rule would reflow Asset Classes and the Annuity panels, and, at equal specificity later in the file, override `.tab-panel.field-grid.one-column`. `.annuity-row` isn't touched.
   - **Specificity**: `.inputs-layout.chart-hidden :is(#panel-demographics, #panel-money)` is 1,2,0, above `.tab-panel.field-grid` (0,2,0); the two cell rules are 1,3,0, above `.tab-panel > .span-all` and `.field-grid .span-two-rows` (0,2,0). No `!important`.
   - **Three columns, both panels** (research.md 4): Your Money must have exactly three (FR-003: three boxes in a row; with four, the `span-all` grand total would keep an empty fourth track). Demographics takes three too: Plan start date, Birthdate, Filing status in row 1, Horizon, Iterations in row 2 (the spec clarification's own example), at the same column widths as Your Money, so the two tabs line up when switching between them.
   - **Filing status** (spec clarification 3): `grid-column: auto` puts it in one cell in its place; nothing moves in the page, so keyboard and screen-reader order match what's seen. The married hint wraps inside its cell (about 360px wide at 1,200px).
   - **Roth** (FR-003): `grid-row: auto`; with `span 2` kept, Roth would still claim an implicit second row, adding a row gap above the grand total and leaving row heights uneven.
   - **Unchanged in the wide layout**: `align-items: start` (boxes keep their natural heights, as today), the gaps, the grand total's `grid-column: 1 / -1`, every field's width (`Inputs.sizeInputs`).
   - **Resizing** (edge case): a container query follows the tile's width live, so the columns go back to two as soon as the content box is under 900px.

3. **Comments** (`styles.css`): one comment above each new rule, and the existing comments brought up to date: `.tab-panel.field-grid`'s ("in two columns where two fit ...") adds that Demographics and Your Money take three in a wide tile with the chart hidden (the container block below); `.span-two-rows`'s adds that Roth takes one row in that layout.

4. **Test** (`PagesTests.cs`, written first, research.md 5): a new `[Fact]` pins the `.tabs-tile` container (a standalone rule, not the shared `.tabs-tile, .graph-tile` one), exactly one `@container inputs-tile` block, its threshold exactly 900px (the spec's FR-001 threshold: 900px of content, clear of the 842px the tile can have with the chart shown), the three rules inside it, and that every selector in the block starts `.inputs-layout.chart-hidden` and names only `#panel-demographics`/`#panel-money` (no other panel, no `annuity`, no `one-column`). It also pins that both pages still have the literal `<div class="tabs-tile">` (the container lives in CSS). The comments above `InputTabs_FitTheirFields_InTwoColumns` and `YourMoney_StacksBrokerageUnderTaxDeferred` are updated to name the narrow layout; their regexes and names stay.

5. **Docs** (CLAUDE.md, constitution governance): the tabbed-tile parenthetical, the Your Money parenthetical and a new sentence after the Hide chart sentences (the following "It plots" becomes "The chart plots" so its subject stays clear). Exact text in tasks.md.

## Files

- `MonteCarloSimulation.Web/wwwroot/styles.css` (BOM, CRLF): the container rule, the `@container` block, two comment updates.
- `MonteCarloSimulation.Web.Tests/PagesTests.cs` (no BOM, CRLF): one new test, two comment updates.
- `CLAUDE.md` (no BOM, CRLF): three amendments.
- `specs/015-tab-columns/tasks.md`: ticked as the work is done.

No `index.html`, `optimal.html`, script, `en.json`/`es.json` or `docs/i18n-review.csv` change.

## Project Structure

### Documentation (this feature)

```text
specs/015-tab-columns/
├── spec.md
├── plan.md              # this file
├── research.md          # the decisions and the alternatives rejected
├── quickstart.md        # the browser check: SC-001 measured, SC-002 by geometry before and after
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

No `data-model.md` and no `contracts/`: there is no data (no state, nothing stored or sent) and no interface change (no endpoint, request, response, markup or script change; the stylesheet is pinned by PagesTests instead).

### Source Code (repository root)

```text
MonteCarloSimulation.Web/wwwroot/styles.css
MonteCarloSimulation.Web.Tests/PagesTests.cs
CLAUDE.md
```

**Structure Decision**: the existing web project's stylesheet and its test project; no new file.
