# Tasks: Carry on past a run's first shortfall

**Input**: Design documents from `specs/034-carry-on-past-shortfall/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: required by the constitution, so each story has its own.

Short names: `Core/`, `Web/` are the `MonteCarloSimulation.*` projects, with their `.Tests`; `www/` is `MonteCarloSimulation.Web/wwwroot/`. Keep each file's CRLF line endings and BOM state.

## Phase 1: Setup

- [x] T001 Merge `origin/master` into the branch if it moved. On the untouched code, save the baseline of research R10 in the scratchpad: year-by-year hashes of seeded engine runs for four plans (many early failures; a start before 59½ with little outside Tax Deferred; a job; annuities), the Optimizer's default result, the `/api/optimal` stream, the lab's fingerprints, and `/api/run`'s time and size as sent for a plan where every run lasts and one where most fall short.

## Phase 2: Foundational (blocks every story)

- [x] T002 In `Core/RunSummary.cs`, add `LaterYears` and `ShortYears` (data-model.md), both empty by default; every derived figure keeps reading `Years`.
- [x] T003 In `Core/Accounts.cs`, add `FloorAtZero()` (each balance and basis at least 0). In `Core/RunSimulator.cs`, give the loop a carry-on mode (research R1, R3, R4): after the first failed year it keeps simulating into a second list, drawing from the later years' `Random`; a year whose plan is short skips the conversion and the harvest, the first short year included; after a short year the balances are floored; it records each short year's index. `Survives` and the existing `Simulate` overloads don't carry on. The yearly loop stays allocation-free.
- [x] T004 In `Core/MonteCarloEngine.cs`, add the `carryOn` option to `Run` (off by default) and the optional later-years `Random` on the internal seeded overload. In `Web/Program.cs`, `/api/run` passes `carryOn: true`; no other endpoint does.
- [x] T005 [P] In `Core/RunYearDetail.cs` and `RunSimulator.Report`, add `AnnuityPaymentsEach` from the timeline's counts (research R9), allocated only for plans with annuities.
- [x] T006 [P] In `Core.Tests`, add `CarryOnTests.cs`: without `carryOn`, seeded runs equal T001's hashes bit for bit; with it, every year before each run's first short year and every failure year equal them, and runs that lasted are identical; `LaterYears` reaches the plan's last year; `ShortYears` starts with `FailureYear`; in every later year spending is at most the plan, no balance is below 0, and the net equals spending plus surcharge plus deposits (the `CashFlowTests` identity); a short year has no conversion, harvest or Roth contribution and leaves nothing reachable unspent, for both orders; a year that meets its plan after a short one converts again; deterministic cases: the portfolio empty with Social Security paying, locked money recovering at 59½, money arriving after the portfolio is empty, a planned purchase after a shortfall, a job still paying, a required minimum distribution and a Medicare surcharge in later years; the later-years `Random` leaves the shared one's draws untouched. Run `LeanRunTests`, `ComponentTests` and the lab's fingerprint test unchanged.
- [x] T007 [P] In `Web.Tests`: `/api/run`'s runs carry `laterYears` and `shortYears` (contracts/run-results.md); a Free visitor's later years follow the tax-detail preview and hold no class returns; `FreeRunViewTests`' reference path handles `laterYears` and still matches byte for byte; `/api/optimal`'s stream equals T001's; the Optimizer's bought-in-full count is unchanged.

**Checkpoint**: every existing test passes, T001's comparisons hold, and a failing run's JSON carries its later years.

## Phase 3: User Stories 1 and 2 - The year tables (P1) 🎯 MVP

**Goal**: a run that fell short lists every year, short ones in orange; a run with locked money shows its recovery.

**Independent test**: open a run that fell short; its table reaches the plan's last year and its orange rows are exactly `shortYears`.

- [x] T008 [US1] In `www/app.js`, build a failed run's year table from `years` then `laterYears` (research R5): the class `short-year` on each short row, the `.short-line` at the top of its Withdrawal cell from `RunStory.yearShortfall`, today's sentence kept at the table's end about the first short year, then the `.counted-zero-note`. The per-run table, its sorting, the failure trace, the summary and `RunStory` are not touched.
- [x] T009 [P] [US1] In `www/styles.css`, add the `--short-year` token in each light and dark block and the `tr.short-year` rule, its text meeting the page's contrast.
- [x] T010 [P] [US1] Wording for the year table in `www/i18n/en.json` and `es.json` (plan.md).
- [x] T011 [US1] Add `tests/browser/flows/later-years.spec.js`: a failing scenario's run lists every year to the plan's end; its orange rows are the run's `shortYears` and each has the short line; the note names the first short year; the per-run line still gives the first short year; a Free visitor sees the later years with the tax-detail preview; a run that lasted has no orange row; English and Spanish; light and dark.
- [x] T012 [US2] In the same spec file: a plan that starts before 59½ with little outside Tax Deferred has a run whose short years end by 59½ and whose later rows are plain and convert again. (The engine side is T006's locked-money case.)

## Phase 4: User Story 3 - The trip drives on (P1)

**Goal**: the car drives through short years and ends at the finish, the end sign or the wall.

**Independent test**: the worst-case trip's rough years are the year table's orange years.

- [x] T013 [US3] In `www/game-trip.js`, play `years` then `laterYears`; `rough` and `spent` for every short year; the `arrived` and `wall` endings and the wall's year (research R6); the preview's first three years with `wall` if sooner. Remove the `shortfall` ending.
- [x] T014 [P] [US3] In `tools/game-trip/game-trip.test.mjs`: a run that falls short and carries on with income; one that recovers; short, recover, short again; the wall's year, and no wall when income starts later or money arrives later; a year with nothing to spend that isn't the wall; the `arrived` count; a shortfall in the last year; the charge counting locked money in a short year; the preview driving on and the preview's wall; a failed run without `laterYears`.
- [x] T015 [US3] In `www/game.js` and `www/styles.css`: smoke and the rough road in every short year and none in the others; the `arrived` sign; the brick wall and the crash; the states of contracts/game-tab.md. Remove the fire and the `stopped` state. Reduced motion shows each with no animation.
- [x] T016 [P] [US3] Wording for the endings and the short-year status line in `en.json` and `es.json`; remove the keys of the shortfall ending.
- [x] T017 [US3] In `tests/browser/flows/game.spec.js`: replace the fire test; a failing scenario's worst case drives every year, `data-rough` matching the run's `shortYears`, and ends `arrived` with the count or `wall`; a wall scenario (no Social Security, a high withdrawal) ends at the wall in the right year; the Free preview drives on past a shortfall.

## Phase 5: User Story 4 - The progress bar (P2)

- [x] T018 [US4] In `www/index.html`, add `#game-progress` (contracts/game-tab.md). In `www/game.js`, bind it to `position` (research R8): the dot follows the trip; `input` moves the trip and redraws; dragging pauses and letting go resumes a trip that was playing; moving back from the end clears the ending; arrows, Home and End; `aria-valuetext`; disabled while parked; whole years in stepping mode; the preview's range.
- [x] T019 [P] [US4] In `www/styles.css`, style the bar with the game tokens, light and dark, with a dot large enough for touch at phone width.
- [x] T020 [US4] In `game.spec.js`: setting the bar to a year shows the same marker, gauges and signs as stepping to it; the end of the bar shows the ending and moving back clears it; arrows, Home and End; its spoken value; the preview's range; disabled before a run; the tile still fits at phone width.

## Phase 6: User Stories 5 and 6 - Speed and age (P2)

- [x] T021 [US5] In `www/game.js`, `SPEEDS = [0.5, 1, 2, 4]`, opening at 0.5×; the chosen speed survives new results, market buttons and language switches.
- [x] T022 [US6] In `www/game-trip.js`, each year's `age` is the calendar year less the birth year; in `www/game.js`, the marker reads `game.marker.year`; wording in `en.json` and `es.json`.
- [x] T023 [P] [US5] [US6] Tests: `game-trip.test.mjs` for the age (a birthday late in the year, a partial first year); `game.spec.js` for the speed's opening value and cycle, and a marker reading "2035 (63 yrs old)" and its Spanish.

## Phase 7: User Stories 7 and 8 - Red returns and recharge amounts (P3)

- [x] T024 [US7] In `www/game.js` and `www/styles.css`, the class `negative` on a returns figure that shows below zero, coloured by a new `--game-negative` token in each game token block (research R9).
- [x] T025 [US8] In `www/game-trip.js`, each recharge source as `{ key, amount }` (research R9); in `www/game.js`, the line "Recharging: {name} ({amount}), …"; wording in `en.json` and `es.json`.
- [x] T026 [P] [US7] [US8] Tests: `game-trip.test.mjs` for each source's amount (a first Social Security year of 5 payments, two annuities with different counts, pay, money arriving whole); `game.spec.js` for a red negative figure beside a plain positive one, a figure showing 0.0% not red, and the recharge line matching the year's data.

## Phase 8: Polish

- [x] T027 Run `node tools/i18n/review-sheet.mjs`; the i18n test passes.
- [x] T028 `Web.Tests/PagesTests.cs`: the new tokens' light and dark pairs agree; the Game panel has `#game-progress`.
- [x] T029 Run the browser suite. If the Game panel's new bar changes the chart tile's height, `npm run test:update` and review that only that changed.
- [x] T030 Update `CLAUDE.md` (the run's result shape, the failure paragraph, the year table, the Game tab section, the intentional quirks: the chart's $0) and the README's Game tab bullet.
- [x] T031 Measure against T001 (research R10) and record the figures in research.md: the comparisons of T006 on the four plans; the Optimizer's default result, the stream and the lab's fingerprints identical; the searches' time unchanged; `/api/run`'s time and size for the plan where most runs fall short against the plan where every run lasts (SC-013).
- [x] T032 Run every test: `dotnet test MonteCarlo.sln`, the Node tests from Git Bash, `npm test` in `tests/browser/`.
- [x] T033 Walk [quickstart.md](quickstart.md); record what was and wasn't checked by hand. **Record**: not walked by hand. Steps 1-8 are each checked by a browser test (`later-years.spec.js`, `game.spec.js`), in Spanish for the marker, the bar's name and the wording, with reduced motion throughout, and as a Free visitor for the preview; dark mode's colours are checked by the token-pair test only, and a click on the bar's line and a real pointer drag are left for the owner's review.

## Dependencies

- Phase 2 blocks everything. T003 before T004 and T006; T002 before T003.
- Phase 3 needs Phase 2. Phase 4 needs Phase 2 (and reads the same `shortYears`).
- Phases 5-7 touch only the Game tab and can follow Phase 4 in any order; T018 is easier after T015.
- [P] tasks touch different files from their neighbours.
