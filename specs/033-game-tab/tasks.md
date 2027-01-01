# Tasks: Game tab

**Input**: Design documents from `specs/033-game-tab/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: required by the constitution, so each story has its own.

Short names: `Core/`, `Web/` are the `MonteCarloSimulation.*` projects, with their `.Tests`; `www/` is `MonteCarloSimulation.Web/wwwroot/`. Keep each file's CRLF line endings and BOM state.

## Phase 1: Setup

- [x] T001 Merge `origin/master` into the branch if it moved. On the untouched code, save a baseline in the scratchpad: hashes of seeded engine runs (with and without an asset mix), the Optimizer's default result, the `/api/optimal` stream and a Free visitor's `/api/run` bytes for a seeded engine, the Strategy Lab's fingerprints, and for the page's defaults as a Plus visitor the time of `/api/run` (fastest of 12) and its size as sent.

## Phase 2: Foundational (blocks every story)

- [x] T002 In `Core/AssetMix.cs`, add a `ClassReturns` struct (stock, bond, cash) and `DrawReturn(Random, out ClassReturns)`, with `DrawReturn(Random)` calling it, as research R1 says. In `Core/RunYearDetail.cs`, add `StockReturn`, `BondReturn` and `CashReturn` (`double?`). In `Core/RunSimulator.cs`, the reporting mode keeps the year's class returns and `Report` sets them; the lean mode and `SeededReturns` don't change.
- [x] T003 [P] In `Core.Tests`, add `ClassReturnsTests.cs`: the three figures weighted by the mix equal `RateOfReturn` bit for bit in every year of seeded runs; they are null without a mix; seeded runs' every other figure equals T001's hashes; a failed run's last year has them. Run `LeanRunTests` unchanged.
- [x] T004 Add `Features.Game = "game"` to `Web/Features.cs` and `All`, and to Plus and Pro in `Web/appsettings.json`. Update the tests that list each tier's features (`Web.Tests/TierAccessTests.cs`, `SiteFlagsTests.cs` as they need) and the README's tier table.
- [x] T005 In `Web/FreeRunView.cs` and `Web/Program.cs`, write `/api/run`'s response through one view that takes both answers (tax detail, class returns), as research R3 and contracts/run-results.md say: the three properties skipped in every year without `game`; both features is the plain response.
- [x] T006 [P] In `Web.Tests/FreeRunViewTests.cs` (and a new `GameFeatureTests.cs` if clearer): a Plus visitor's years carry the three figures and they blend to `rateOfReturn`; a Free visitor's response has none in any year and equals T001's bytes for the same seeded output; the reference serialize-and-trim comparison still gives identical bytes for each of the four feature combinations; `/api/me` lists `game` for Plus.
- [x] T007 [P] In `www/run-story.js`, expose `ranked(runs)` and `at(ranked, share)` and have `facts` use them (research R5). Add their cases to `tools/run-story/run-story.test.mjs`; the existing cases pass unchanged.

**Checkpoint**: every existing test passes, T001's hashes match, and a Plus run's JSON carries the returns.

## Phase 3: User Story 1 - The trip (P1) 🎯 MVP

**Goal**: a Plus visitor plays the 50th percentile run: markers, gauges, finish or fire.

**Independent test**: each marker, the speedometer and the charge match the run's year table.

- [x] T008 [P] [US1] Add `www/game-trip.js` (`window.GameTrip`, no DOM or text) with `build(view, market, { preview })` for the fields in data-model.md except returns and signs: years, months, spent and desired, the monthly figures, balance and charge, recharge sources, `rough`, and the `finish` and `shortfall` endings (research R6).
- [x] T009 [P] [US1] Add `tools/game-trip/game-trip.test.mjs`: a lasting run and a failed run built by hand; partial first and last years; a shortfall in the first year; the charge at 75%, above 100% and with a starting balance of 0; a desired spend of 0; each recharge source; the shortfall agreeing with `RunStory.yearShortfall`; locked money before 59½.
- [x] T010 [US1] In `www/index.html`, inside `<section class="graph-tile" id="chart-tile"`, add the Graph and Game tabs and panels and the Game panel's markup from contracts/game-tab.md (scene, controls, gauges, status line, the empty line). Load `game-trip.js` and `game.js` before `app.js`. Update `Web.Tests/PagesTests.cs` for the tile (its existing patterns keep matching) and pin the new ids.
- [x] T011 [US1] Add `www/game.js` (`window.Game`): the tile's two tabs (click and arrow keys, Graph on every load), `Game.show(view)`, the SVG scene (road, car, mile markers, finish sign, shortfall sign), Play, Pause, Replay and the speed button, the frame loop on its own timestamps (research R7), the gauges with their numbers, the `data-` attributes and the status line.
- [x] T012 [US1] In `www/app.js`, call `Game.show` with each new `view`, on `i18n:change` and on a theme switch (same year kept), stop the trip on Hide chart and redraw the tab showing on Show chart; a failed request or validation keeps the last trip.
- [x] T013 [P] [US1] Styles in `www/styles.css` with the colour tokens, light and dark: the tile's tabs, the scene, the rough road, smoke and fire animations, the gauges, and the phone-width layout.
- [x] T014 [US1] Reduced motion (research R8): Previous year and Next year in place of Play, and no moving parts.
- [x] T015 [US1] Put all of plan.md's wording in place, for every story: the English in `www/i18n/en.json` and the HTML, the Spanish in `www/i18n/es.json`; add `game.js` to `SCRIPTS` in `tools/i18n/i18n-lib.mjs`.
- [x] T016 [US1] Add `tests/browser/flows/game.spec.js` as a Plus visitor: the two tabs and Graph unchanged; the empty state; with reduced motion, every year of the 50th percentile trip matching the run's year data (marker, monthly figures, charge); a lasting run's finish sign; a failing scenario's rough year, stopped state and shortfall sign with no later year; and one short plan driven at the fastest speed to its end, then Pause and Replay. No timeouts.

**Checkpoint**: the Game tab plays a run.

## Phase 4: User Story 2 - The market buttons (P1)

**Goal**: five buttons, each its run from the summary's ranking.

- [x] T017 [P] [US2] In `www/game-trip.js`, add `MARKETS` and `pick(runs, market)` on `RunStory.ranked`; in the Node tests: each button's index for 1, 5, 99 and 1,000 runs, ties, all lasting, all failing, and the 50th and 10th being the runs `RunStory.facts` describes.
- [x] T018 [US2] In `www/game.js` and `www/index.html`, the five buttons as a radio group (arrow keys), restarting the trip on a pick, back to the 50th percentile on a new result.
- [x] T019 [US2] In `tests/browser/flows/game.spec.js`: each button plays the run at its place (compared with the results' own data), the chosen button shows, and a new run resets it.

## Phase 5: User Story 3 - The returns signs (P2)

- [x] T020 [P] [US3] In `www/game-trip.js`, each year's `returns` from the results, a class with 0% allocation left out, null when the results carry none; cases in the Node tests.
- [x] T021 [US3] In `www/game.js`, a returns sign after each mile marker, a loss shown with a minus, and the figures in the status line.
- [x] T022 [US3] In `tests/browser/flows/game.spec.js`: every year's sign matches the results, and the three blend to the year's return as the year table shows it; a 100% stocks mix shows one class.

## Phase 6: User Story 4 - Phase and event signs (P2)

- [x] T023 [P] [US4] In `www/game-trip.js`, `signs` for phases (`LifePhases.phases` on the run's plan and `view.phaseAges`) and for every event in `view.request.spendingEvents`, in date order, none after the run's last year; Node tests for a phase under way at the start, a phase outside the plan, each kind of event, a phase and events in one year, and a run that ends before an event.
- [x] T024 [US4] In `www/game.js`, draw the signs with the Life Phases tab's own names; an Other event's name as plain text, shortened when long with the whole name in its title and the status line; an unnamed one with the kind's label.
- [x] T025 [US4] In `tests/browser/flows/game.spec.js`: a job, changed phase ages and one event of each kind give a sign in each right year; no events gives phase signs only.

## Phase 7: User Story 5 - The Free preview (P3)

- [x] T026 [P] [US5] In `www/game-trip.js`, `PREVIEW_YEARS = 3` and the preview: the 50th percentile only, three years, no returns, no event signs, ending `preview` unless the run fell short sooner; Node tests.
- [x] T027 [US5] In `www/game.js` and `www/index.html`: without `game` (`Paywall.can`), the four other buttons locked with the badge, blank returns signs, and the closing sign "Try Plus for full game mode" with the badge and its offer; no sign, badge or offer when no tier offers the feature; `paywall:change` locks or unlocks in place and stops a trip.
- [x] T028 [US5] In `tests/browser/flows/game.spec.js` (and `tiers.spec.js` if it lists locked controls): the Free preview end to end, a shortfall inside the three years, a Plus page beside it, and a code entered in another tab unlocking the tab in place, with the returns signs appearing after the next run.

## Phase 8: Polish

- [x] T029 [P] Keyboard and screen reader pass over the tab (FR-027, SC-009) with a browser test for reaching every control by keyboard; check `language.spec.js`, `theme.spec.js` and `chart-toggle.spec.js` still hold and extend them for the Game tab (a switch during a trip keeps its year; Hide chart stops it). Confirm the saved-inputs, shared-link and hand-off tests pass untouched (FR-028).
- [x] T030 [P] Layout: run the layout tests; if the tile's tabs changed a baseline, `npm run test:update` and review the diff.
- [x] T031 Run `node tools/i18n/review-sheet.mjs`.
- [x] T032 Measure against T001: hashes identical, a Free response's bytes identical, `/api/run` within 5% (fastest of 12, alternated), a Plus response's size within 20%. Record the figures in research.md. **Result: hashes, a Free response and the size pass; the time is 7% longer for a Plus visitor, over the 5% (research.md, Measured). The owner accepted 7% on 2027-01-01.**
- [x] T033 Update `CLAUDE.md` (the tile's tabs, the two scripts, the feature, the returns, the response view) and the README's feature list.
- [ ] T034 Run everything in quickstart.md's Automated section, then its By hand list. **Automated section done; the By hand list is left for the owner's review (its items are covered by `game.spec.js`, apart from watching the animation itself).**

## Dependencies

- Phase 2 before every story. T002 before T003, T005; T004 before T005, T006.
- US1 before US2-US5 (they add to `game-trip.js` and `game.js`). US2-US5 are independent of each other.
- US3 needs T002 and T005; US4 and US5 don't.
- Within a story, the `[P]` tasks touch different files and can run side by side.

## MVP

Phases 1-3: a Plus visitor plays the 50th percentile trip.
