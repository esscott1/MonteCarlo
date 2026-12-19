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
  - Amounts (`endingBalance`; `lowestBalance` from `lowestBalanceValue`): formatted by the module's own `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })`, the constructor and options of `app.js`'s `usdFormat` (behind `formatCurrency`), and read back from that text: the whole dollars the cell shows.
  - Rates (`avgReturn` from `averageAnnualReturn`, `avgTaxRate` from `averageTaxRate`, `highestReturn` from `highestReturnValue`, `lowestReturn` from `lowestReturnValue`): `(Number(value) * 100).toFixed(2)` read back, exactly `formatPercent`'s text.
  - Reading back keeps the digits, the decimal point and a leading "-". A text with a leading "-" that reads zero ("-$0", "-0.00") is kept just below 0 (`-Number.MIN_VALUE`), so it sorts below a shown "$0" and equal texts compare equal. Formatting with the cell's own formatter, not `toFixed(0)`, matters for an exact `-0`, which `Intl` prints as "-$0" and `toFixed` as "0" (research §1).
  - `failureYear`: `run.failureYear` when `run.failed`, else `Infinity` (a survivor is later than any failure).
  - An unknown column throws.
- `order(runs, sort)`: the run indices in display order, as a new array. No sort: `0..n-1`. Otherwise the keys are computed once (not inside the comparator), and indices sorted by key (`descending` flips the key comparison only), then by index ascending, so ties keep run-number order both ways. Comparisons use `<`/`>`, so `Infinity` ties with `Infinity`. `runs` is not changed.
- `next(sort, column)`: `{ column, direction }`: `descending` when `sort` is that column ascending, `ascending` otherwise (another column, no sort, or that column descending). Directions are the `aria-sort` values.
- It reads no page, document or text; it's a plain IIFE assigning `window.RunSort`, loaded in Node by `vm` like `run-story.js`.

### 2. The table (`app.js`, FR-001, FR-006, FR-007, FR-009, FR-014)

- `renderPerRunTable(result, sort)`:
  - The table gets a second class, `run-results`, so the page's script finds the per-run table and never a year table (which keeps `run-table` alone).
  - Each heading: `<th scope="col" data-column="key"[ aria-sort="ascending|descending"]><button type="button" class="sort-button" data-column="key">{t('runner.table.key')}</button>[<span class="sort-arrow" aria-hidden="true">&#9650;|&#9660;</span>]</th>`; only the sorted heading has `aria-sort` and the arrow.
  - Each run: `<tbody class="run-group" data-run="i">` holding its line (unchanged, the toggle's `data-run="i"`) and its `run-detail-row`, emitted in `RunSort.order(result.runs, sort)` order. Run numbers stay `i + 1`.
- `renderView` passes `view.sort` (undefined for new results). The drawing's cost is unchanged (CLAUDE.md, "Results performance"): one line per run as today plus one `RunSort.order` call over at most 99 runs, and year tables are still built only on a run's first expand (`initRunToggles`), never by a sort or a redraw.
- `initRunSort()` (called beside `initRunToggles()`): one delegated click listener on `#results` for `.sort-button` (a native button, so Enter and Space click it; a year table has no `.sort-button`, so its headings stay inert). Only while `view?.kind === 'results'`, it sets `view.sort = RunSort.next(view.sort, column)` and calls `applyRunSort(button.closest('table'))`, which moves the table's own groups (`:scope > tbody.run-group`, never a year table's `tbody`) with one `table.append(...groups)` in `RunSort.order(view.output.result.runs, view.sort)`, and sets each heading's (`:scope > thead th[data-column]`) `aria-sort` and arrow: `removeAttribute('aria-sort')` and no arrow on every heading but the sorted one. It never sets `innerHTML` on the table, the `thead` or a button. Moving a `tbody` keeps its rows, their open state, a built year table and anything open inside it (footnotes' `.open`, filled badges: `Paywall.decorate` needn't run again); the `thead` doesn't move, so the activated button keeps focus. The arrow is written `&#9650;`/`&#9660;`, like the run toggle's `&#9656;`.
- The year tables' headings (`renderRunDetailTable`) and the last successful run's table stay plain `th` text: no button, so nothing sorts there. `initRunToggles` is unchanged (it finds the detail row as the line's next sibling, still true inside the `tbody`).

### 3. Styles (`styles.css`)

- `.sort-button`: the heading's look: `font: inherit` (a button doesn't inherit the heading's bold or size by default), `color: inherit`, `text-align: inherit`, no background or border, padding 0, so the heading text looks and wraps as it does today; `cursor: pointer`, underline on hover, `:focus-visible` outline in `--accent` as the summary's caret does. Colours only from the existing tokens.
- `.run-results > thead th`: `position: relative` (the child combinator, so the year tables nested in the per-run table's rows aren't touched), and `.sort-arrow`: absolutely placed in the cell's 0.6rem right padding (about 0.6rem in size, vertically centred, `pointer-events: none`), so it adds no width: the table is no wider at 375 px and the columns don't jump when the arrow moves (research §4). The browser check looks for the arrow touching heading text.

### 4. Lifetime (FR-003, FR-010)

`view.sort` belongs to the `view` object. A language or tier change re-runs `renderView` with the same `view`, so the table is redrawn in the same order (collapsed, as today). Every new result (Run, Optimize, Optimize Social Security, the hand-off, a shared link and Gordon all end in the form's submit handler, the one place a results `view` is made) assigns a new `view` without `sort` (checked: `app.js` makes a `kind: 'results'` view only there; Optimize, Optimize Social Security, whether or not it improves the claim, the hand-off and a shared link all reach it through `form.requestSubmit()`, and Gordon through Run or Optimize). Loading, errors and a failed request assign views without results, including Optimize and Optimize Social Security stopping without one (`app.js`'s `view = { kind: 'errors' … }` / `{ kind: 'failed' … }` in `initOptimize` and the Social Security flyout). While Optimize works, the previous results stay on screen with their sort, and can still be sorted, until its run's loading view replaces them. Nothing is written to storage.

### 5. Verification

The Node test (`tools/run-sort/run-sort.test.mjs`, picked up by CI's `node --test "tools/*/*.test.mjs"`) covers the rules, including that each key equals the number in what the page's two formatters print for the same value, on rounding edges. `PagesTests` checks `run-sort.js` is served and loads after `run-story.js` and before `app.js`; that it has no `document`, no `I18n` and no call to `t` (a regex, `\bt\(`: a plain `t(` substring would match `next(` and `Set(`); that `app.js` calls `RunSort.order(` and `RunSort.next(`, renders `aria-sort` and `sort-arrow`; that the currency options `{ style: 'currency', currency: 'USD', maximumFractionDigits: 0 }` appear in both `app.js` and `run-sort.js` and `(Number(value) * 100).toFixed(2)` in both; and that `renderPerRunTable`'s cells still format the fields the keys read (`formatCurrency(run.endingBalance)` and the rest, data-model.md). No heading text is pinned. The browser check follows quickstart.md.

## Complexity Tracking

None: no constitution violations.

## Review notes (2026-12-18)

Reviewed by a separate agent against the approved spec and the code on this branch: `app.js` (`renderPerRunTable`, `renderRunDetailTable`, `initRunToggles`, `initFootnotes`, `renderView` and its `i18n:change`/`paywall:change` callers, every `view =` assignment, `formatCurrency`/`usdFormat`, `formatPercent`, Optimize and Optimize Social Security's endings), `index.html`'s script order, `styles.css`'s `.run-table` rules, `paywall.js`'s `decorate`, `PagesTests.cs`, `tools/i18n/` (its `SCRIPTS` list and key tests), `tools/run-story/` and `ci.yml`'s Node test glob.

Found right and kept: every FR and success criterion maps to a task with a file path; `view.sort` really is reset by every source of new results (the submit handler is the only place a results view is made, and Optimize, Optimize Social Security, the hand-off, shared links and Gordon all reach it by `requestSubmit`) and dropped by every error path, and kept by both redraws; one `tbody` per run breaks nothing (no CSS targets a `tbody` or row position on `.run-table`; `initRunToggles` finds the detail row as the next sibling and the run by the toggle's index; the failure trace has no links into the table; `Paywall.decorate` only fills badges, so moved ones stay filled); clicks on a year table's headings stay inert (no `.sort-button` there); a native button, `aria-sort` on the sorted `th` only and an `aria-hidden` arrow meet FR-006/FR-007; `run-sort.js` has no `t()`, so it rightly stays out of the i18n `SCRIPTS` list; CI's `node --test "tools/*/*.test.mjs"` picks up `tools/run-sort/run-sort.test.mjs`; no risk to the results' speed (year tables are still built on first expand).

Changed:

1. **The amount key uses the cell's own formatter, not `toFixed(0)`** (research §1, data-model, contract, §1 here, T003). The draft argued `toFixed(0)` rounds like `Intl`; checked in Node 22 it does on halves, but an exact `-0` prints "-$0" through `Intl` and "0" through `toFixed`, so such a cell would have sorted as $0, against FR-004 and the spec's negative-balance edge case. `run-sort.js` now holds an `Intl.NumberFormat` with `usdFormat`'s exact options (as `run-story.js` already does) and reads the key back from its text; rates keep `formatPercent`'s own expression. This answers "use the cells' functions, not a copy that could drift" as far as a DOM-free module can: the copy is the formatter itself, pinned equal in both files by `PagesTests`.
2. **Drift guards made real** (§5, T002, T008). The Node test now checks each key against what the two formatters print on rounding edges (halves, `-0.3`, `-0`, a rate like `0.012345`). `PagesTests` pins the currency options and the percent expression in both `app.js` and `run-sort.js`, and the six source fields in `renderPerRunTable`'s cells, so a change to a cell's field or format fails a test instead of silently mis-sorting.
3. **`PagesTests`' "no `t(`" check would always have failed**: `RunSort.next(` and `new Set(` contain `t(`. It's now a regex, `\bt\(`, plus no `I18n`; single-line substrings only, since CI reads the files with LF.
4. **CSS selector scoped** (§3, T007): `.run-results th` would also match the year tables' headings nested inside the per-run table; it's now `.run-results > thead th`. `.sort-button` gets `font: inherit`, `color: inherit` and `text-align: inherit` (a button doesn't inherit the heading's bold or size), so the headings look and wrap as today. The arrow's size and place are given (about 0.6rem in the 0.6rem right padding, `pointer-events: none`), written as `&#9650;`/`&#9660;` like the run toggle's `&#9656;`, and the browser check now looks for it touching the text.
5. **`applyRunSort` made exact** (§2, contract, T006): only while `view.kind === 'results'`; one `table.append(...)`; `removeAttribute('aria-sort')` on unsorted headings; no `innerHTML` on the table, `thead` or buttons; no second `Paywall.decorate`. `renderRunDetailTable` explicitly unchanged (T005).
6. **Lifetime evidence written down** (§4): which code paths make results and error views, and that results stay sortable while Optimize works.
7. **Quickstart completed**: the accessibility tree in both languages (SC-003), a concrete 100 ms timing recipe to record in the PR (FR-011), a measurable 375 px check (`scrollWidth`) at both widths, no request on a sort (FR-013), inert year-table headings and plain last-successful-run and Optimal tables (FR-014), and errors dropping the sort (FR-010).
8. **Tasks**: T008 now follows T006 (it pins what T004-T006 write); T012 places the CLAUDE.md text in the "Results performance" passage and says why `run-sort.js` isn't in `SCRIPTS`; T014 runs every quickstart step and records the timing; T015 checks for an existing PR and leaves merging to the owner.

spec.md is unchanged: nothing in it is factually wrong.

Point for the owner, not blocking: the spec's defaults in Clarifications still stand to be confirmed, the most visible being that the sort survives a language or tier switch while open runs close.

**Verdict: APPROVED**

### Implementation notes (2026-12-18, coding agent)

1. **A re-sort moves only the runs out of place, not every run with one `append`** (§2, contract, T006). In the browser check, with Plus, 99 runs and five open, one `append` of all 99 `tbody`s took a median 101-120 ms click to next frame (5-14 of 30 sorts under 100 ms, FR-011): a moved `tbody` is detached and re-attached, so each open year table is laid out again from scratch, which was most of the time (the script itself took about 20 ms). `run-sort.js` now also has `RunSort.moves(current, target, open)`, a pure function pinned by the Node test (it always yields the target order, moves nothing when already in order, moves the fewest runs, and keeps open runs in place where their order among themselves allows): the heaviest set of runs already in target order stays, an open run outweighing every closed one, and the rest are moved one `insertBefore` each. Measured alternately in the same session: a median of 61-66 ms, 25-30 of 30 sorts under 100 ms. Nothing else changes: no `innerHTML`, focus stays on the button, open runs stay open and aren't rebuilt. `PagesTests` also pins `RunSort.moves(` in `app.js`.
2. **The arrow is 0.5rem at `right: 0.05rem`, not about 0.6rem at 0.1rem** (§3, T007). The triangle is about 1em wide (9.5 px at 0.6rem), which overran the 9.6 px padding by 1.5 px and touched wrapped heading text at 375 px. At 0.5rem it clears the text by 0.9 px at 375 px.
