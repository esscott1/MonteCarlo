# Tasks: Sort the Scenario runner's results table by clicking a column heading

**Input**: Design documents from `specs/011-sortable-results/` (spec.md, plan.md, research.md, data-model.md, contracts/run-sort.md, quickstart.md)

**Tests**: required where the spec says they can exist ("How it's verified"): a Node test of the ordering, a `PagesTests` check, the i18n test; the page's behaviour is checked by hand in a browser.

**Format**: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Merge `origin/master` (PR #131) into the branch as `#132 Merge master` and push

## Phase 2: Foundational (blocks every story)

- [ ] T002 [P] Write the Node test tools/run-sort/run-sort.test.mjs (CRLF, no BOM; loads wwwroot/run-sort.js with `vm` like tools/run-story/run-story.test.mjs) on made-up runs: `COLUMNS` is the eight keys; `key` for each column (run number; amounts in whole dollars; rates as percent to two decimals; a survivor's failure year `Infinity`; a value reading "-$0" below one reading "$0"; an unknown column throws); `order` with no sort is run order; every column ascending and descending (16 orders), including values differing only below the shown precision (equal, run order kept), ties kept in run order in both directions, $9,500 before $10,200 and −2.10% before 0.50%, failures earliest first then survivors (ascending) and survivors then failures latest first (descending), one run, all survived, all failed with equal years, a negative ending balance below $0; `order` doesn't change its input; `next` follows FR-002 (none → ascending, same column toggles both ways, another column → ascending)
- [ ] T003 Create MonteCarloSimulation.Web/wwwroot/run-sort.js (no BOM, CRLF): `window.RunSort` with `COLUMNS`, `key`, `order`, `next` per contracts/run-sort.md and data-model.md; no DOM, no `t()`, no text

**Checkpoint**: `node --test tools/run-sort/run-sort.test.mjs` passes

## Phase 3: User Story 1 - Find the worst runs (P1) 🎯 MVP

**Goal**: clicking a heading sorts the per-run table ascending, again descending, with the arrow and `aria-sort` on that heading.

**Independent Test**: the Node test (Phase 2); quickstart.md steps 1-2 and 11.

- [ ] T004 [US1] In MonteCarloSimulation.Web/wwwroot/index.html load `<script src="run-sort.js"></script>` after run-story.js and before app.js
- [ ] T005 [US1] In MonteCarloSimulation.Web/wwwroot/app.js: `renderPerRunTable(result, sort)` renders `table.run-table.run-results`, each heading `th[scope=col][data-column]` holding `button.sort-button[data-column]` with the `runner.table.*` text, and on the sorted heading only `aria-sort` and `span.sort-arrow[aria-hidden=true]` (▲/▼); one `tbody.run-group[data-run]` per run (its line and detail row) in `RunSort.order(result.runs, sort)`; `renderView` passes `view.sort`
- [ ] T006 [US1] In MonteCarloSimulation.Web/wwwroot/app.js add `initRunSort()` (called beside `initRunToggles()`): a delegated click on `#results` for `.sort-button` sets `view.sort = RunSort.next(view.sort, column)` and `applyRunSort(table)` appends the table's `:scope > tbody.run-group` elements in `RunSort.order` and updates every heading's `aria-sort` and arrow
- [ ] T007 [P] [US1] In MonteCarloSimulation.Web/wwwroot/styles.css add `.sort-button` (heading look, pointer, hover underline, `:focus-visible` outline in `--accent`), `.run-results th { position: relative }` and `.sort-arrow` (absolute in the right padding, small, so it takes no width)
- [ ] T008 [US1] In MonteCarloSimulation.Web.Tests/PagesTests.cs add a test: `/run-sort.js` is served, has no `document`/`t(`; index.html loads it before app.js; app.js calls `RunSort.order(` and `RunSort.next(`, renders `aria-sort` and `sort-arrow`, and still formats amounts (`maximumFractionDigits: 0`) and rates (`(Number(value) * 100).toFixed(2)`) the way `RunSort.key` reads them; no heading text pinned

**Checkpoint**: commit `#132 The results table sorts by any column heading`

## Phase 4: User Story 2 - Sort from the keyboard or a screen reader (P1)

**Goal**: every heading is a focusable button that sorts with Enter or Space and keeps focus; only the sorted heading reports its direction.

**Independent Test**: quickstart.md step 3; the accessibility tree in both languages.

- [ ] T009 [US2] Check in MonteCarloSimulation.Web/wwwroot/app.js that the sort never re-renders the `thead` (focus stays on the activated button) and that unsorted headings have no `aria-sort` attribute at all (removed, not "none"); verified in the browser check (T014)

## Phase 5: User Story 3 - Open runs and redraws keep their place (P2)

**Goal**: open runs move with their rows and aren't rebuilt; the sort survives a language or tier redraw and resets for new results.

**Independent Test**: quickstart.md steps 4, 6-8.

- [ ] T010 [US3] Confirm in MonteCarloSimulation.Web/wwwroot/app.js that `initRunToggles` still finds each detail row inside its `tbody.run-group` and that the only `kind: 'results'` view is made fresh (no `sort`) in the submit handler, so every new result starts unsorted; verified in the browser check (T014)

## Phase 6: User Story 4 - Same for every tier (P2)

**Goal**: Free sorts as Plus does; Free's preview cells are unchanged after a sort.

**Independent Test**: quickstart.md step 10.

- [ ] T011 [US4] No code beyond Phases 3-5 (no feature check, no column differs by tier); verified as Free and as Plus in the browser check (T014)

## Phase 7: Polish & cross-cutting

- [ ] T012 [P] Describe the sort in CLAUDE.md's Scenario runner results paragraph (FR-015): `run-sort.js` (`window.RunSort`, no DOM, before app.js, `tools/run-sort/run-sort.test.mjs`), keys as shown, ties in run order, survivors after failures, `view.sort`'s lifetime, a `tbody.run-group` per run moved on a re-sort, `aria-sort` and the arrow
- [ ] T013 Run `node tools/i18n/review-sheet.mjs` (no change expected), `dotnet test MonteCarlo.sln -c Release` and, from Git Bash, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`; all pass
- [ ] T014 Browser check through the local web app with headless Chrome, per quickstart.md (99 runs; each column both ways, ties, Failure Year; Enter/Space, focus, `aria-sort` and the arrow; open runs not rebuilt; a re-sort with five open timed with `performance.now()` under 100 ms; Spanish; tier change; new run resets; 375 px; Free's preview cells); stop everything started
- [ ] T015 Commit, push, open the PR (`Closes #132`), wait for CI

## Dependencies

- T001 first. T002 and T003 together (test and module); Phase 3 needs T003. T004-T006 in order in two files; T007 and T008 alongside. Phases 4-6 are checks of Phase 3's code. T012 any time after T006; T013-T015 last.

## Parallel examples

- T002 (test) with T007 (styles): different files, no shared state.
- T008 (PagesTests) with T012 (CLAUDE.md).

## Implementation strategy

MVP is Phases 2-3: the ordering and the clickable headings, which also give keyboard sorting and the redraw behaviour by construction (native buttons, `view.sort`, moved `tbody`s). Phases 4-6 add no code of their own, only checks; the browser check (T014) records them in the PR.
