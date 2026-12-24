---
description: "Tasks: Hide the Scenario runner's balance chart to give the inputs more room"
---

# Tasks: Hide the Scenario runner's balance chart to give the inputs more room

**Input**: `specs/013-hide-chart/` — spec.md (approved, minimal scope), plan.md (the design: read its "Design" section before starting), research.md, quickstart.md

**Prerequisites**: work in the worktree `C:\src\MonteCarlo-136-hide-chart` on branch `feature/136-hide-chart` (draft PR #137), never in `C:\src\MonteCarlo`

**Tests**: wanted (the constitution: new behaviour comes with tests that pin it). A PagesTests pin is written first and fails until the markup, CSS and script are in; behaviour is checked in a real browser (quickstart.md), since page scripts have no DOM test harness here.

**Scope guard**: everything under the spec's "Out of scope" stays out. In particular: no change to `chart.js`, `optimal.html`, `optimal.js`, any server, API or Core code; no localStorage/sessionStorage; no animation; no new colours (use the `styles.css` tokens and the existing `.secondary-button`).

**Files**: UTF-8 with CRLF line endings in the working copy; keep each file's existing BOM state: `index.html`, `styles.css`, `app.js` and `docs/i18n-review.csv` start with a BOM, `es.json`, `PagesTests.cs` and `CLAUDE.md` don't. No prices or dollar costs in anything committed.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story the task serves (US1, the only story)

---

## Phase 1: Setup

**Purpose**: start from current master

- [ ] T001 In `C:\src\MonteCarlo-136-hide-chart`, run `git status` (clean, on `feature/136-hide-chart`), `git fetch origin`, and if `git rev-list --count HEAD..origin/master` is above 0, `git merge origin/master` (commit the merge). Then `dotnet build MonteCarlo.sln` succeeds (if it fails with `MSB3021`/`MSB3027`, stop the stray `MonteCarloSimulation.Web` process first).

---

## Phase 2: Foundational

None: the feature adds one control to an existing page; nothing blocks it beyond Setup.

---

## Phase 3: User Story 1 - Hide the chart, and show it again (Priority: P1) 🎯 MVP

**Goal**: one button in the Scenario runner's Your inputs section hides the balance chart so the inputs tile takes the whole width, and shows it again, redrawn for its tile (FR-001 to FR-005).

**Independent Test**: quickstart.md steps 1-4 at a 1200px window: Hide chart makes the inputs tile at least twice as wide (SC-001); Run while hidden keeps it hidden; Show chart brings back the 40/60 layout with the latest run's balances drawn to fit.

### Test for User Story 1 (write first; it fails until T003-T005 are done; T006's Spanish is checked by the i18n test in T010)

- [ ] T002 [US1] Add a `[Fact]` `ScenarioRunner_ChartCanBeHidden_SoTheInputsTakeTheWidth` to `MonteCarloSimulation.Web.Tests/PagesTests.cs`, right after `ScenarioRunner_InputsAreTabbed_BesideTheChartTile` (about line 302), with a one-line comment above it in the file's style. It reads `/index.html`, `/optimal.html`, `/styles.css` and `/app.js` with `GetAsync` and asserts, without pinning any English text (agent handlers may edit page text, so match it with `[^<]+`):
  - The button sits between the Your inputs summary and the layout: take `html[html.IndexOf(@"<summary data-i18n=""runner.yourInputs"">", StringComparison.Ordinal)..html.IndexOf(@"<div class=""inputs-layout"">", StringComparison.Ordinal)]` and `Assert.Matches` on it: `<button type="button" id="chart-toggle" class="secondary-button" aria-controls="chart-tile" aria-expanded="true"><span data-i18n="runner.graph.hide">[^<]+</span><span data-i18n="runner.graph.show" hidden>[^<]+</span></button>` (as a C# verbatim regex string with doubled quotes).
  - `Assert.Single(Regex.Matches(html, @"id=""chart-toggle"""))`.
  - The tile keeps `class="graph-tile"` as its first attribute and gains the id after it: `Assert.Matches(@"<section class=""graph-tile"" id=""chart-tile""", html)`.
  - The Optimal page has no toggle: `Assert.DoesNotContain("chart-toggle", optimal)` and `Assert.DoesNotContain("chart-hidden", optimal)`.
  - CSS: `Assert.Matches(@"\.graph-tile\[hidden\]\s*\{[^}]*display:\s*none", css)` and `Assert.Matches(@"\.inputs-layout\.chart-hidden\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)", css)`.
  - Script: `app.js` contains `getElementById('chart-toggle')` and `'chart-hidden'`, and the call `initChartToggle();`.
  Run `dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~ScenarioRunner_ChartCanBeHidden"` and confirm it fails.

### Implementation for User Story 1

- [ ] T003 [P] [US1] In `MonteCarloSimulation.Web/wwwroot/index.html` (plan.md, Design 1):
  - Between `<summary data-i18n="runner.yourInputs">Your inputs</summary>` and `<div class="inputs-layout">` (about line 74), insert, indented like its neighbours, with a short HTML comment above it in the file's style (e.g. `<!-- Hide chart gives the inputs the whole width; Show chart brings it back (app.js initChartToggle) -->`):
    ```html
    <div class="chart-toggle-row">
        <button type="button" id="chart-toggle" class="secondary-button" aria-controls="chart-tile" aria-expanded="true"><span data-i18n="runner.graph.hide">Hide chart</span><span data-i18n="runner.graph.show" hidden>Show chart</span></button>
    </div>
    ```
    `type="button"` is required: the button is inside `<form id="run-form">`, and a default button would submit the form and run the simulation. Keep the button and its two spans on one line with no whitespace between the spans (T002's regex expects that).
  - Change `<section class="graph-tile" aria-labelledby="graph-title">` (about line 332) to `<section class="graph-tile" id="chart-tile" aria-labelledby="graph-title">`. Keep `class="graph-tile"` first and exactly that value (several PagesTests regexes match the literal `<section class="graph-tile` and `<section class="graph-tile"`); add no class to it.
  - Change nothing else in the page (no change inside the tabs tile or the chart tile).
- [ ] T004 [P] [US1] In `MonteCarloSimulation.Web/wwwroot/styles.css`, right after the `.graph-tile { min-height: 280px; display: flex; flex-direction: column; }` rule (about line 560), add, with a one-line comment (the Scenario runner's Hide chart: the tile's `display: flex` would override `[hidden]`, and the inputs take the one column):
  ```css
  .graph-tile[hidden] {
      display: none;
  }

  .inputs-layout.chart-hidden {
      grid-template-columns: minmax(0, 1fr);
  }

  .chart-toggle-row {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 0.5rem;
  }
  ```
  `.inputs-layout.chart-hidden` outranks `.inputs-layout` in the `@media (max-width: 900px)` block by specificity, so it holds at every width. Don't change `.inputs-layout`, `.graph-tile` or `.secondary-button`, and add no colour.
- [ ] T005 [P] [US1] In `MonteCarloSimulation.Web/wwwroot/app.js` (plan.md, Design 4 and 5): right after `function initChart() { ... }` (about line 1537), add `function initChartToggle()` with a one-line comment (Hide chart gives the inputs the whole width; Show chart redraws it for its tile's width, since chart.js sizes from the box and the box had none; nothing is stored, so each load starts shown). It gets `button = document.getElementById('chart-toggle')`, `tile = document.getElementById('chart-tile')`, `layout = tile.parentElement` (the runner's `.inputs-layout`), and the two label spans `button.querySelector('[data-i18n="runner.graph.hide"]')` and `button.querySelector('[data-i18n="runner.graph.show"]')`. On `click`: `const hide = !tile.hidden;` then `tile.hidden = hide;` `layout.classList.toggle('chart-hidden', hide);` `button.setAttribute('aria-expanded', String(!hide));` hide span `.hidden = hide`, show span `.hidden = !hide`; and only when showing, `renderChart()` last (after the tile and the layout are restored, so `clientWidth` is the new width). Then add `initChartToggle();` on the line after `initChart();` near the bottom of the file (about line 2115). Don't touch `renderChart`, `initChart`, the `i18n:change` handler or the submit handler: the label needs no `i18n:change` code, because `I18n.applyStatic` rewrites each span's text and leaves `hidden` alone.
- [ ] T006 [P] [US1] In `MonteCarloSimulation.Web/wwwroot/i18n/es.json`, after `"runner.graph.title": "Saldo del portafolio",` (about line 199), add `"runner.graph.hide": "Ocultar gráfico",` and `"runner.graph.show": "Mostrar gráfico",`. Do NOT add them to `en.json`: they are static page text (English in `index.html`), and `tools/i18n/i18n.test.mjs` refuses a static key in `en.json`. Keep the file's encoding and line endings.
- [ ] T007 [US1] Run `dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~PagesTests"`: the new test and every existing PagesTests test pass (depends on T002-T006).

**Checkpoint**: User Story 1 works and is pinned; the rest is records and verification.

---

## Phase 4: Polish & Cross-Cutting Concerns

- [ ] T008 [P] From Git Bash in the worktree, run `node tools/i18n/review-sheet.mjs` to regenerate `docs/i18n-review.csv` (the one committed `docs/` file; it gains the two `runner.graph.*` rows from index.html). Check `git diff --stat docs/i18n-review.csv` shows only that file's few added lines.
- [ ] T009 [P] In `CLAUDE.md` (the worktree's), in the Architecture section's Scenario runner text, right after the sentence ending "takes the other 60% (the Optimizer's recommendation tile likewise); below 900px the two stack." add this sentence: "**Hide chart** (`#chart-toggle`, above the two tiles in Your inputs, every tier; `initChartToggle`) puts `hidden` on the chart tile (`#chart-tile`, `.graph-tile[hidden]`) and gives the inputs the whole width (`.inputs-layout.chart-hidden`); **Show chart** brings it back and redraws it (`renderChart`), and nothing is stored, so every load shows it. Its label is two static `data-i18n` spans (`runner.graph.hide`/`.show`), one hidden at a time, so a language switch keeps it right." Change nothing else in CLAUDE.md.
- [ ] T010 Run `dotnet test MonteCarlo.sln -c Release` and, from Git Bash in the worktree, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. Both pass with no failures; record the pass counts for the PR. Fix any failure before going on.
- [ ] T011 Real-browser check: `dotnet run --project MonteCarloSimulation.Web` from the worktree, open http://localhost:5091/index.html, and do every step of `specs/013-hide-chart/quickstart.md`: hide, show, a run while hidden (the toggle itself never starts a run), a language switch while hidden (label "Mostrar gráfico", chart stays hidden), below 900px (viewport 800 wide), resize while hidden, reload (shown again), the Optimal page unchanged, keyboard Enter/Space. Measure SC-001 at a 1200px-wide viewport: `document.querySelector('.tabs-tile').getBoundingClientRect().width` hidden ÷ shown must be at least 2; record both widths and the ratio for the PR, and note any quickstart step that couldn't be run. Stop the app you started afterwards. **Then stop and report (the T010 pass counts, the T011 widths and ratio, the steps not run) without committing or pushing: the Architect reviews the local diff first. T012 runs only after that review, with any fixes it asks for in the same commit.**
- [ ] T012 After the Architect's review of the local diff (and any fixes it asked for), stage by path only (`git add MonteCarloSimulation.Web/wwwroot/index.html MonteCarloSimulation.Web/wwwroot/styles.css MonteCarloSimulation.Web/wwwroot/app.js MonteCarloSimulation.Web/wwwroot/i18n/es.json MonteCarloSimulation.Web.Tests/PagesTests.cs docs/i18n-review.csv CLAUDE.md specs/013-hide-chart/tasks.md`, with the tasks ticked `[X]`), review any `.gitignore` change before staging it, commit as "#136 The Scenario runner can hide its balance chart to give the inputs more room" with a blank line and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, and push with `timeout 90 git push` to `feature/136-hide-chart` (draft PR #137, which already ends "Closes #136"). Then update draft PR #137's description with the repo's `pr-description` skill: what changed, the test pass counts from T010, the SC-001 widths and ratio from T011, and any quickstart step that couldn't be run; keep "Closes #136" and the final line "🤖 Generated with [Claude Code](https://claude.com/claude-code)". `gh pr edit` fails in this repo, so write the body to a file in the scratchpad and run `gh api -X PATCH repos/esscott1/MonteCarlo/pulls/137 -F body=@<file>`. Wait for CI (`gh pr checks 137 --watch`) to pass. Keep the PR a draft: don't mark it ready, approve or merge it; that's the owner's gate.

---

## Dependencies & Execution Order

- **Setup (T001)** first.
- **US1**: T002 (the failing test) first; then T003, T004, T005, T006 in any order or in parallel (four different files); T007 after all of them.
- **Polish**: T008 and T009 after T003/T006 (they describe the finished markup), in parallel with each other; T010 after T007-T009; T011 after T010; then the coding agent stops for the Architect's review of the local diff; T012 last, after that review.

### Parallel example (User Story 1)

```text
After T002:
  T003 index.html markup
  T004 styles.css rules
  T005 app.js initChartToggle
  T006 es.json keys
Then T007.
```

## Implementation Strategy

One story, so the MVP is the whole feature: Setup, the failing pin, the four file changes, the pin passing, then records (review sheet, CLAUDE.md), the full test run, the browser check with SC-001 measured, and one commit to the existing draft PR.
