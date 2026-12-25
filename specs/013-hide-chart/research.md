# Research: Hide the Scenario runner's balance chart

No NEEDS CLARIFICATION remained after the spec's clarifications; these are the design decisions the code forces, with the alternatives weighed.

## 1. Where the button goes

- **Decision**: a right-aligned row (`.chart-toggle-row`) between the Your inputs `<summary>` and `<div class="inputs-layout">`.
- **Rationale**: inside the Your inputs section (FR-001), outside the chart tile (so it survives hiding it) and outside the grid (so it's not a third grid cell). It also sits before the tabs tile, so it falls inside none of PagesTests' captures that run from the tabs tile or a panel to `<section class="graph-tile`. Right-aligned over the chart, and in the same spot shown or hidden.
- **Alternatives rejected**: in the chart tile's heading (disappears with the tile; would break the test that matches `<section class="graph-tile"(.*?)</section>`); in the `<summary>` (pressing it folds the section; the spec excludes it); in the Monthly Withdrawal bar (outside Your inputs, already crowded); between the two tiles (a grid cell, and inside the annuity-panel capture).

## 2. How hiding works

- **Decision**: `hidden` on the tile plus a `chart-hidden` class on the runner's `.inputs-layout`, with `.graph-tile[hidden] { display: none; }` and `.inputs-layout.chart-hidden { grid-template-columns: minmax(0, 1fr); }`.
- **Rationale**: `.graph-tile { display: flex }` overrides the browser's `[hidden]` rule, which the repo handles the same way elsewhere (`.tab-panel[hidden]`). The grid keeps two columns with one item unless told otherwise, so the inputs would stay at 40%. The class goes on the runner's layout only, so the Optimal page, which shares both classes, is untouched.
- **Alternatives rejected**: `.inputs-layout:has(> .graph-tile[hidden])` (no class to set, but the repo doesn't use `:has()` yet and the explicit class is easier to pin and read); removing the tile from the DOM (loses its elements and would need rebuilding).

## 3. The label

- **Decision**: two static spans, `runner.graph.hide` "Hide chart" and `runner.graph.show` "Show chart", one `hidden` at a time; `aria-expanded` and `aria-controls="chart-tile"` on the button.
- **Rationale**: `I18n.applyStatic` rewrites every `[data-i18n]` element's text from the English it first captured, so a single label the script changed would revert on a language switch. Separate spans each keep their own key, and `applyStatic` never touches `hidden` (the Annuity tab's label uses an inner span the same way). `aria-expanded` says whether the controlled tile is shown.
- **Alternatives rejected**: script text through `t()` in `en.json`, set again on `i18n:change` (more code, one more listener); `aria-pressed` (assistive technology would read the changing label and the pressed state together, which contradict).

## 4. The redraw on show

- **Decision**: `renderChart()` after the tile and layout are restored.
- **Rationale**: chart.js sizes from `container.clientWidth` and redraws only on window resize; a chart drawn while hidden (at its 260px minimum) or before a resize would be the wrong width. `initChart` already redraws when the inputs section reopens, for the same reason. No chart.js change (out of scope).

## 5. State

- **Decision**: the DOM is the state; nothing stored.
- **Rationale**: FR-005 wants it to last while the page is open (runs and language switches never touch the tile or the button) and to reset on every load, which plain DOM state does.

## 6. Tests

- **Decision**: a PagesTests pin of the markup, the two CSS rules and the script's hooks, plus the browser check in quickstart.md (SC-001 measured at 1200px).
- **Rationale**: page scripts have no DOM test harness here; PagesTests pins page structure and the i18n test pins the keys. Behaviour is checked in a real browser, as the constitution asks for user-visible changes. The test doesn't pin the English text, since agent handlers may edit page text.
