# Implementation Plan: Sort the Scenario runner's results table by clicking a column heading

**Branch**: `feature/132-sortable-results` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/011-sortable-results/spec.md`

## Summary

The Scenario runner's per-run results table (`renderPerRunTable` in `app.js`) gets a button in each of its eight heading cells. Activating one sorts the runs by that column: ascending first, then toggling, ties in run-number order, each run compared by the figure its cell shows. The ordering lives in a new script with no DOM or text, `run-sort.js` (`window.RunSort`, loaded before `app.js` like `run-story.js`), pinned by a Node test (`tools/run-sort/run-sort.test.mjs`). The page keeps the sort on `view` (`view.sort`), so a language or tier redraw (`renderView` on `i18n:change`/`paywall:change`) draws the table in the same order, and any new results, being a new `view`, start unsorted. Each run's two rows (its line and its year-table row) sit in their own `<tbody class="run-group">`, so a re-sort only moves those `tbody` elements: an open run stays open beneath its line, a built year table is never rebuilt, and the heading buttons (in the `thead`, which doesn't move) keep focus. Nothing is sent to the server; Core, the Optimizer and the API are untouched.

## Technical Context

**Language/Version**: vanilla JavaScript (wwwroot, no build step); C# / .NET 10 for the `PagesTests` check

**Primary Dependencies**: none new

**Storage**: none (the sort lives on `view`, in memory, and is not saved between visits or tabs)

**Testing**: Node `node --test` (`tools/run-sort/run-sort.test.mjs`, new; the i18n test), xUnit `PagesTests` (script order and the page's hooks), and a browser check (headless Chrome through the local web app), as the spec's "How it's verified" splits them

**Target Platform**: browsers (desktop and a 375 px phone width)

**Project Type**: web app (static page script)

**Performance Goals**: re-sorting 99 runs with five open in under 100 ms on a desktop, click to reordered table (FR-011)

**Constraints**: display only (FR-013): no request, no change to Core, the Optimizer, the API, the summary, the chart, the failure trace, Gordon or the shared link; no new visible text (FR-008); the year tables stay unsortable (FR-014); the table doesn't widen at 375 px and columns don't jump when the sort changes

**Scale/Scope**: one new script (`run-sort.js`), its Node test, changes to `app.js`, `index.html`, `styles.css`, `PagesTests.cs` and `CLAUDE.md`

## Constitution Check

| Principle | How this plan meets it |
|---|---|
| I. The goal decides | Not touched: no model choice changes; sorting reorders rows on screen. No Strategy Lab rerun. |
| II. One engine | No financial math is added: the sort reads figures `/api/run` already returns (`RunSummary`'s derived stats) and compares them as the page formats them. Core is unchanged. |
| III. Tested before it ships | The Node test pins every column both ways, the shown-precision ties, failures and survivors, one run, all survived, all failed, a negative balance and the toggle; `PagesTests` pins the script order and the page's use of it; both suites run; the page is checked in a browser (keyboard, `aria-sort`, open runs, redraws, Free, speed, 375 px). |
| IV. English and Spanish | No new text: each button's name is the heading's existing `runner.table.*` text through `t()`; the arrow is a symbol hidden from screen readers; `aria-sort` is spoken by the screen reader in its own language. The i18n test still runs; the review sheet is regenerated to confirm it doesn't change. |
| V. Paid features in one place | No feature check: every tier sorts, and every column's figure is sent to every tier (`FreeRunView` drops none of them). |

Gate: passes. Re-checked after design: passes.

## Project Structure

### Documentation (this feature)

```text
specs/011-sortable-results/
├── spec.md
├── plan.md              # this file
├── research.md          # decisions and alternatives
├── data-model.md        # the sort state, a run's sort keys
├── contracts/
│   └── run-sort.md      # window.RunSort's functions, and the table's markup contract
├── quickstart.md        # how to check it
├── tasks.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Web/wwwroot/
├── run-sort.js       # new (no BOM, CRLF): window.RunSort - COLUMNS, key(run, index, column), order(runs, sort), next(sort, column)
├── index.html        # <script src="run-sort.js"> after run-story.js, before app.js
├── app.js            # renderPerRunTable(result, sort): table.run-results, heading buttons, aria-sort and arrow on the sorted
│                     #   one, a tbody per run, rows in RunSort.order; initRunSort: the delegated click,
│                     #   view.sort = RunSort.next(...), applyRunSort moves the run tbodies and updates the headings;
│                     #   renderView passes view.sort
└── styles.css        # .sort-button (heading text as a button: pointer, hover, focus-visible), .sort-arrow (absolute, so
                      #   it takes no width)

tools/run-sort/run-sort.test.mjs                # new Node test (CI runs tools/*/*.test.mjs)
MonteCarloSimulation.Web.Tests/PagesTests.cs    # run-sort.js loads before app.js; app.js orders and toggles through RunSort
CLAUDE.md                                       # the Scenario runner's results: the sort (FR-015)
```

**Structure Decision**: existing projects; one new page script beside `run-story.js`, one new Node test folder beside `tools/run-story/`. `run-sort.js` calls no `t()`, so it doesn't join the i18n test's `SCRIPTS` list.

## Design

### 1. The ordering (`run-sort.js`, FR-002 to FR-005, FR-016)

- `COLUMNS`: `['run', 'endingBalance', 'lowestBalance', 'avgReturn', 'avgTaxRate', 'highestReturn', 'lowestReturn', 'failureYear']`, the `runner.table.*` key suffixes the headings already use.
- `key(run, index, column)`: the number the cell shows (research §1).
  - `run`: `index + 1`.
  - Amounts (`endingBalance`; `lowestBalance` from `lowestBalanceValue`): `Number(value).toFixed(0)` read back as a number, the whole dollars `formatCurrency` shows.
  - Rates (`avgReturn` from `averageAnnualReturn`, `avgTaxRate` from `averageTaxRate`, `highestReturn` from `highestReturnValue`, `lowestReturn` from `lowestReturnValue`): `(Number(value) * 100).toFixed(2)` read back, exactly `formatPercent`'s text.
  - A shown "-0" ("-$0", "-0.00%") is kept just below 0 (`-Number.MIN_VALUE`), so a value that reads negative sorts below one that reads $0, and equal texts compare equal.
  - `failureYear`: `run.failureYear` when `run.failed`, else `Infinity` (a survivor is later than any failure).
  - An unknown column throws.
- `order(runs, sort)`: the run indices in display order. No sort: `0..n-1`. Otherwise the keys are computed once, and indices sorted by key (`descending` flips the key comparison only), then by index ascending, so ties keep run-number order both ways. Comparisons use `<`/`>`, so `Infinity` ties with `Infinity`. `runs` is not changed.
- `next(sort, column)`: `{ column, direction }`: `descending` when `sort` is that column ascending, `ascending` otherwise (another column, no sort, or that column descending). Directions are the `aria-sort` values.
- It reads no page, document or text; it's a plain IIFE assigning `window.RunSort`, loaded in Node by `vm` like `run-story.js`.

### 2. The table (`app.js`, FR-001, FR-006, FR-007, FR-009, FR-014)

- `renderPerRunTable(result, sort)`:
  - The table gets a second class, `run-results`, so the page's script finds the per-run table and never a year table (which keeps `run-table` alone).
  - Each heading: `<th scope="col" data-column="key"[ aria-sort="ascending|descending"]><button type="button" class="sort-button" data-column="key">{t('runner.table.key')}</button>[<span class="sort-arrow" aria-hidden="true">▲|▼</span>]</th>`; only the sorted heading has `aria-sort` and the arrow.
  - Each run: `<tbody class="run-group" data-run="i">` holding its line (unchanged, the toggle's `data-run="i"`) and its `run-detail-row`, emitted in `RunSort.order(result.runs, sort)` order. Run numbers stay `i + 1`.
- `renderView` passes `view.sort` (undefined for new results).
- `initRunSort()`: one delegated click listener on `#results` for `.sort-button` (a native button, so Enter and Space click it). It sets `view.sort = RunSort.next(view.sort, column)` and calls `applyRunSort(table)`, which appends the table's own `tbody.run-group` elements (`:scope > tbody.run-group`, never a year table's) in the new order, and sets each heading's `aria-sort` and arrow. Moving a `tbody` keeps its rows, their open state, a built year table and anything open inside it; the `thead` doesn't move, so the activated button keeps focus.
- The year tables' headings (`renderRunDetailTable`) and the last successful run's table stay plain `th` text: no button, so nothing sorts there. `initRunToggles` is unchanged (it finds the detail row as the line's next sibling, still true inside the `tbody`).

### 3. Styles (`styles.css`)

- `.sort-button`: the heading's look (font inherited and bold, no background or border, padding 0, text-align left, colour inherited), `cursor: pointer`, underline on hover, `:focus-visible` outline in `--accent` as the summary's caret does.
- `.run-results th`: `position: relative`, and `.sort-arrow`: absolutely placed in the cell's right padding at a small size, so it adds no width: the table is no wider at 375 px and the columns don't jump when the arrow moves (research §4).

### 4. Lifetime (FR-003, FR-010)

`view.sort` belongs to the `view` object. A language or tier change re-runs `renderView` with the same `view`, so the table is redrawn in the same order (collapsed, as today). Every new result (Run, Optimize, Optimize Social Security, the hand-off, a shared link and Gordon all end in the form's submit handler, the one place a results `view` is made) assigns a new `view` without `sort`; errors, a failed request and loading assign views without results. Nothing is written to storage.

### 5. Verification

The Node test (`tools/run-sort/run-sort.test.mjs`) covers the rules; `PagesTests` checks `run-sort.js` is served and loads before `app.js`, that it has no DOM or `t(` in it, that `app.js` calls `RunSort.order(` and `RunSort.next(` and renders `aria-sort`, and that `app.js` still formats amounts and rates the way `RunSort.key` reads them; the browser check follows quickstart.md.

## Complexity Tracking

None: no constitution violations.
