# Implementation Plan: Hide the Scenario runner's balance chart to give the inputs more room

**Branch**: `feature/136-hide-chart` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

**Input**: the approved spec, `specs/013-hide-chart/spec.md` (minimal scope), and the Architect's review notes on it (2026-12-24).

## Summary

One button, **Hide chart** / **Show chart**, in a small row at the top of the Scenario runner's Your inputs section, above the two tiles. Pressing it puts `hidden` on the chart tile and a `chart-hidden` class on the runner's `.inputs-layout`, whose grid then has one column, so the inputs tile takes the whole width. Pressing it again removes both and calls `renderChart()`, so the chart is redrawn for its tile's width. The label is two static `data-i18n` spans inside the button, one shown at a time. The change is `index.html`, `styles.css`, `app.js`, `es.json`, a PagesTests pin, the review sheet and one CLAUDE.md sentence. No server, API, Core, chart.js or Optimal page change.

## Technical Context

**Language/Version**: plain HTML, CSS and vanilla JavaScript (no framework, no build step); C# / .NET 10 for the test

**Primary Dependencies**: none new. Uses `i18n.js` (`applyStatic`), `app.js` (`renderChart`), `styles.css` (`.secondary-button`, tokens)

**Storage**: none. The state is the DOM (`hidden` on the tile) while the page is open; nothing is stored, so every load starts shown (FR-005)

**Testing**: xUnit `MonteCarloSimulation.Web.Tests/PagesTests.cs` (markup, CSS and script pins), `tools/i18n/i18n.test.mjs` (keys and review sheet), and a real-browser check (quickstart.md), since the repo has no DOM test harness for page scripts

**Target Platform**: current desktop and mobile browsers

**Project Type**: web app (static pages served by `MonteCarloSimulation.Web`)

**Performance Goals**: a press hides or shows at once; showing costs one chart draw, the same as a language switch

**Constraints**: PagesTests regexes match the literal `<section class="graph-tile` (and `<section class="graph-tile"(.*?)</section>` exactly), so the tile's first attribute stays `class="graph-tile"` unchanged; `optimal.html` shares `.inputs-layout` and `.graph-tile` and must not change

**Scale/Scope**: one page, one control, two translated strings

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|-----------|-------|--------|
| I. The goal decides | No model choice is touched; display only | Pass (n/a) |
| II. One engine | No calculation anywhere; Core untouched | Pass (n/a) |
| III. Tested before it ships | A PagesTests pin of the markup, CSS and script hooks; both test suites run; a browser check of hide, show, a run and a language switch while hidden, below 900px, and SC-001 measured at 1200px | Pass |
| IV. English and Spanish | Both labels are static `data-i18n` text: English in `index.html`, Spanish in `es.json`, review sheet regenerated | Pass |
| V. Paid features in one place | Every tier, no `data-requires`, no badge, nothing for the server to enforce | Pass (n/a) |
| Governance: CLAUDE.md agrees | CLAUDE.md's Scenario runner sentence on the chart gets one added sentence | Pass |

Re-checked after Phase 1: unchanged, no violations, so no Complexity Tracking.

## How the page works today

- `index.html`: inside `<form id="run-form">`, `<details id="inputs-section">` holds `<summary data-i18n="runner.yourInputs">`, then `<div class="inputs-layout">` with `<div class="tabs-tile">` and `<section class="graph-tile" aria-labelledby="graph-title">` (the title, `#chart-note`, `#balance-chart`, the legend).
- `styles.css`: `.inputs-layout` is a grid, `minmax(0, 2fr) minmax(0, 3fr)`, one column `minmax(0, 1fr)` below 900px. `.graph-tile { display: flex; ... }`, which overrides the browser's own `[hidden] { display: none }`, so the repo adds `X[hidden] { display: none; }` rules where needed (`.tab-panel[hidden]`, `.paid-badge[hidden]`).
- `app.js`: `renderChart()` draws `chartData` (or `exampleBands()`) into `#balance-chart` with `BalanceChart.render`; it runs after each run, on `i18n:change`, once `I18n.ready`, and when the inputs section reopens (`initChart`).
- `chart.js`: sizes the SVG from `container.clientWidth` (at least 260px) and redraws on window resize only.
- `i18n.js` `applyStatic`: on every language switch, each `[data-i18n]` element's innerHTML is replaced by its key's Spanish or the English captured the first time; it doesn't touch the `hidden` attribute.

## Design

1. **Markup** (`index.html`), between `<summary data-i18n="runner.yourInputs">Your inputs</summary>` and `<div class="inputs-layout">`:

   ```html
   <div class="chart-toggle-row">
       <button type="button" id="chart-toggle" class="secondary-button" aria-controls="chart-tile" aria-expanded="true"><span data-i18n="runner.graph.hide">Hide chart</span><span data-i18n="runner.graph.show" hidden>Show chart</span></button>
   </div>
   ```

   and the tile gets an id after its class: `<section class="graph-tile" id="chart-tile" aria-labelledby="graph-title">`.
   - `type="button"`: the button is inside the form, and a default button would submit it and run the simulation.
   - Outside `.graph-tile`, so it stays when the tile is hidden, and outside `.inputs-layout`, so it isn't a grid cell and doesn't fall inside the PagesTests captures that run from the tabs tile to `<section class="graph-tile` (the annuity-panel capture included).
   - `aria-expanded` with `aria-controls` is the disclosure pattern: it tells assistive technology whether the chart is shown (FR-003). Not `aria-pressed`, which is wrong on a button whose label changes.
2. **Label** (FR-003): two spans, each with its own static key, one `hidden` at a time. `applyStatic` rewrites each span's text on a language switch and leaves `hidden` alone, so the label stays right through switches with no `i18n:change` code. Both keys are static page text, so they go in `es.json` only (the i18n test refuses a static key in `en.json`).
3. **CSS** (`styles.css`, after the `.graph-tile { ... }` rule):
   - `.graph-tile[hidden] { display: none; }`
   - `.inputs-layout.chart-hidden { grid-template-columns: minmax(0, 1fr); }` (0,2,0 beats `.inputs-layout` inside the 900px media query, so it holds at every width; only the runner's layout ever gets the class)
   - `.chart-toggle-row { display: flex; justify-content: flex-end; margin-bottom: 0.5rem; }`: right-aligned, above the chart it controls, and in the same place whether the chart is shown or hidden, so a second press needs no mouse move.
   - The button uses the existing `.secondary-button` (border, hover and focus colours from the tokens); no new colour.
4. **Script** (`app.js`): `initChartToggle()`, defined after `initChart()` and called right after `initChart();` at the bottom of the file. On click: `hide = !tile.hidden`; set `tile.hidden = hide`; `layout.classList.toggle('chart-hidden', hide)` (layout = `tile.parentElement`); `aria-expanded` = `String(!hide)`; the hide span's `hidden = hide`, the show span's `hidden = !hide`; and when showing, `renderChart()` last, after the tile and the layout are back, so `clientWidth` is the tile's new width (FR-004).
5. **While hidden, nothing else changes**: runs still call `renderChart()` (it draws at chart.js's 260px minimum into the hidden box, which is harmless), so `chartData` stays the latest run's and Show draws it. No storage, so a reload starts shown (FR-005). The inputs section's `toggle` redraw stays as it is.

## Files

- `MonteCarloSimulation.Web/wwwroot/index.html`: the toggle row and the tile's `id`.
- `MonteCarloSimulation.Web/wwwroot/styles.css`: three rules.
- `MonteCarloSimulation.Web/wwwroot/app.js`: `initChartToggle()` and its call.
- `MonteCarloSimulation.Web/wwwroot/i18n/es.json`: `runner.graph.hide`, `runner.graph.show`.
- `MonteCarloSimulation.Web.Tests/PagesTests.cs`: one new test.
- `docs/i18n-review.csv`: regenerated (the one committed `docs/` file).
- `CLAUDE.md`: one sentence after the chart's "takes the other 60%" sentence.

## Project Structure

### Documentation (this feature)

```text
specs/013-hide-chart/
├── spec.md
├── plan.md              # this file
├── research.md          # the decisions and the alternatives rejected
├── quickstart.md        # the browser check, SC-001 included
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

No `data-model.md` and no `contracts/`: there is no data (the only state is one DOM attribute) and no interface change (no endpoint, request or response field; the page's markup is pinned by PagesTests instead).

### Source Code (repository root)

```text
MonteCarloSimulation.Web/wwwroot/
├── index.html
├── styles.css
├── app.js
└── i18n/es.json
MonteCarloSimulation.Web.Tests/PagesTests.cs
docs/i18n-review.csv
CLAUDE.md
```

**Structure Decision**: the existing web project's static files and its test project; no new file.
