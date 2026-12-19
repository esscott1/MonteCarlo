# Tasks: Sort the Scenario runner's results table by clicking a column heading

**Input**: Design documents from `specs/011-sortable-results/` (spec.md, plan.md, research.md, data-model.md, contracts/run-sort.md, quickstart.md)

**Tests**: required where the spec says they can exist ("How it's verified"): a Node test of the ordering, a `PagesTests` check, the i18n test; the page's behaviour is checked by hand in a browser.

**Format**: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Merge `origin/master` (PR #131) into the branch as `#132 Merge master` and push

## Phase 2: Foundational (blocks every story)

- [X] T002 [P] Write the Node test tools/run-sort/run-sort.test.mjs (CRLF, no BOM; loads wwwroot/run-sort.js with `vm` like tools/run-story/run-story.test.mjs) on made-up runs: `COLUMNS` is the eight keys; `key` for each column (run number; amounts in whole dollars; rates as percent to two decimals; Lowest Balance by amount and Highest/Lowest Return by rate, whatever their years; a survivor's failure year `Infinity`; values reading "-$0" (`-0.3`, and an exact `-0`) equal to each other and below one reading "$0" (`0.3`, `0`), and "-0.00%" below "0.00%"; an unknown column throws); each amount and rate key equals the number in what the page's formatters print for the same value (the test builds `new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })` and `(Number(v) * 100).toFixed(2)`, as app.js does) on rounding edges: halves (`2.5`, `-2.5`, `-0.5`, `1234567.5`), just under a half, `-0.3`, `-0`, a rate like `0.012345`; `order` with no sort is run order; every column ascending and descending (16 orders), including values differing only below the shown precision (equal, run order kept), ties kept in run order in both directions, $9,500 before $10,200 and −2.10% before 0.50%, failures earliest first then survivors (ascending) and survivors then failures latest first (descending), one run, all survived, all failed with equal years, a negative ending balance below $0; descending is not the ascending order reversed when there are ties; `order` returns a new array and doesn't change its input; `next` follows FR-002 (none → ascending, same column toggles both ways, another column → ascending)
- [X] T003 Create MonteCarloSimulation.Web/wwwroot/run-sort.js (no BOM, CRLF; a plain IIFE assigning `window.RunSort`, like run-story.js): `COLUMNS`, `key`, `order`, `next` per contracts/run-sort.md and data-model.md; amounts formatted by its own `Intl.NumberFormat` with app.js's `usdFormat` options and read back from that text (not `toFixed(0)`, which prints "0" for `-0`), rates by `(Number(value) * 100).toFixed(2)`; keys computed once per sort, not in the comparator; no DOM, no `I18n`, no `t()`, no text

**Checkpoint**: `node --test tools/run-sort/run-sort.test.mjs` passes

## Phase 3: User Story 1 - Find the worst runs (P1) 🎯 MVP

**Goal**: clicking a heading sorts the per-run table ascending, again descending, with the arrow and `aria-sort` on that heading.

**Independent Test**: the Node test (Phase 2); quickstart.md steps 1-2 and 11.

- [X] T004 [US1] In MonteCarloSimulation.Web/wwwroot/index.html load `<script src="run-sort.js"></script>` after run-story.js and before app.js
- [X] T005 [US1] In MonteCarloSimulation.Web/wwwroot/app.js: `renderPerRunTable(result, sort)` renders `table.run-table.run-results`, each heading `th[scope=col][data-column]` holding `button.sort-button[data-column]` with the `runner.table.*` text, and on the sorted heading only `aria-sort` and `span.sort-arrow[aria-hidden=true]` (`&#9650;`/`&#9660;`); one `tbody.run-group[data-run]` per run (its line and detail row, both unchanged, the toggle keeping `data-run` = the run's index) in `RunSort.order(result.runs, sort)`; `renderView` passes `view.sort`; `renderRunDetailTable` (the year tables and the last successful run's table) is not changed
- [X] T006 [US1] In MonteCarloSimulation.Web/wwwroot/app.js add `initRunSort()` (called beside `initRunToggles()`): a delegated click on `#results` for `.sort-button`, only while `view?.kind === 'results'`, sets `view.sort = RunSort.next(view.sort, column)`, and `applyRunSort(button.closest('table'))` moves the table's `:scope > tbody.run-group` elements with one `table.append(...)` in `RunSort.order(view.output.result.runs, view.sort)` and updates every `:scope > thead th[data-column]`: `aria-sort` and the arrow on the sorted one, `removeAttribute('aria-sort')` and no arrow on the rest; no `innerHTML` on the table, `thead` or buttons, no `Paywall.decorate` call (plan §2)
- [X] T007 [P] [US1] In MonteCarloSimulation.Web/wwwroot/styles.css add `.sort-button` (`font: inherit`, `color: inherit`, `text-align: inherit`, no background, border or padding; pointer, hover underline, `:focus-visible` outline in `--accent`), `.run-results > thead th { position: relative }` (child combinator: the nested year tables keep their headings as they are) and `.sort-arrow` (absolute in the 0.6rem right padding, about 0.6rem, vertically centred, `pointer-events: none`, so it takes no width); existing colour tokens only
- [X] T008 [US1] In MonteCarloSimulation.Web.Tests/PagesTests.cs add a test: `/run-sort.js` is served, has no `document` or `I18n` and no call to `t` (`Assert.DoesNotMatch(@"\bt\(", …)`: a plain `t(` substring matches `next(`); index.html loads it after run-story.js and before app.js; app.js calls `RunSort.order(` and `RunSort.next(`, renders `aria-sort` and `sort-arrow`; `{ style: 'currency', currency: 'USD', maximumFractionDigits: 0 }` and `(Number(value) * 100).toFixed(2)` appear in both app.js and run-sort.js; app.js's per-run cells still read `formatCurrency(run.endingBalance)`, `formatCurrency(run.lowestBalanceValue)`, `formatPercent(run.averageAnnualReturn)`, `formatPercent(run.averageTaxRate)`, `formatPercent(run.highestReturnValue)`, `formatPercent(run.lowestReturnValue)` (the fields the keys read); single-line substrings only (CI reads LF files); no heading text pinned

**Checkpoint**: commit `#132 The results table sorts by any column heading`

## Phase 4: User Story 2 - Sort from the keyboard or a screen reader (P1)

**Goal**: every heading is a focusable button that sorts with Enter or Space and keeps focus; only the sorted heading reports its direction.

**Independent Test**: quickstart.md step 3; the accessibility tree in both languages.

- [ ] T009 [US2] Review MonteCarloSimulation.Web/wwwroot/app.js after T006: the sort never re-renders the `thead` or a button (focus stays on the activated button) and unsorted headings have no `aria-sort` attribute at all (removed, not "none"); verified with the keyboard and the accessibility tree, in English and Spanish, in the browser check (T014, quickstart step 3)

## Phase 5: User Story 3 - Open runs and redraws keep their place (P2)

**Goal**: open runs move with their rows and aren't rebuilt; the sort survives a language or tier redraw and resets for new results.

**Independent Test**: quickstart.md steps 4, 6-8.

- [ ] T010 [US3] Confirm in MonteCarloSimulation.Web/wwwroot/app.js that `initRunToggles` still finds each detail row inside its `tbody.run-group` and that the only `kind: 'results'` view is made fresh (no `sort`) in the submit handler, so every new result starts unsorted; verified in the browser check (T014)

## Phase 6: User Story 4 - Same for every tier (P2)

**Goal**: Free sorts as Plus does; Free's preview cells are unchanged after a sort.

**Independent Test**: quickstart.md step 10.

- [ ] T011 [US4] No code beyond Phases 3-5 (no feature check, no column differs by tier); verified as Free and as Plus in the browser check (T014)

## Phase 7: Polish & cross-cutting

- [ ] T012 [P] Describe the sort in CLAUDE.md's Scenario runner "Results performance" passage, where the per-run table is described (FR-015): `run-sort.js` (`window.RunSort`, no DOM, before app.js, not in the i18n `SCRIPTS` since it has no `t()`, `tools/run-sort/run-sort.test.mjs`), keys as the cells show them (its own copy of the currency format, which `PagesTests` keeps equal to app.js's), ties in run order, survivors after failures, `view.sort`'s lifetime (kept by language and tier redraws, gone with new results), a `tbody.run-group` per run moved on a re-sort so open runs aren't rebuilt, `aria-sort` and the arrow; and that the year tables don't sort
- [ ] T013 Run `node tools/i18n/review-sheet.mjs` (no change expected), `dotnet test MonteCarlo.sln -c Release` and, from Git Bash, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`; all pass
- [ ] T014 Browser check through the local web app with headless Chrome, every step of quickstart.md (99 runs; each column both ways, ties, Failure Year; Enter/Space, focus, the accessibility tree in both languages, `aria-sort` and the arrow; open runs not rebuilt; a re-sort with five open timed under 100 ms; Spanish; tier change; new run resets; errors reset; 375 px and desktop widths; Free's preview cells; year-table headings inert; no request on a sort); record the results and the timing for the PR; stop everything started
- [ ] T015 Commit, push, open the PR (`Closes #132`; first check none exists for the branch) with the browser check's results, wait for CI to pass; never merge (the owner does)

## Dependencies

- T001 first. T002 and T003 together (test and module); Phase 3 needs T003. T004-T006 in order in two files; T007 alongside them; T008 after T006, since it pins what T004-T006 write. Phases 4-6 are checks of Phase 3's code. T012 any time after T006; T013-T015 last, in order.

## Parallel examples

- T002 (test) with T007 (styles): different files, no shared state.
- T008 (PagesTests) with T012 (CLAUDE.md).

## Implementation strategy

MVP is Phases 2-3: the ordering and the clickable headings, which also give keyboard sorting and the redraw behaviour by construction (native buttons, `view.sort`, moved `tbody`s). Phases 4-6 add no code of their own, only checks; the browser check (T014) records them in the PR.
