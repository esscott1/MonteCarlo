# Tasks: Play the game - dashboard fixes (two speedometers with fixed scales, balance arrow, shorter spend wording) and overhead life-phase signs

**Input**: Design documents from `/specs/038-game-dashboard/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/dashboard.md, quickstart.md

**Tests**: included. The constitution (III) requires new behaviour to come with tests, and visible changes with browser tests kept in `tests/browser/`.

**Paths**: `W` = `MonteCarloSimulation.Web/wwwroot`. Work in the worktree `C:\src\MonteCarlo-197-game-dashboard`. Nothing in `MonteCarloSimulation.Optimizer` or `MonteCarloSimulation.StrategyLab` changes.

## Phase 1: Setup

No setup: no new project, dependency or tool.

## Phase 2: Foundational (the figures every story's drawing reads)

- [X] T001 Add `InflationFactors` (`IReadOnlyList<double>`, empty by default) to `MonteCarloSimulation.Core/SimulationRunOutput.cs` and fill it in `MonteCarloEngine.Run` from the timeline it already builds, one `InflationFactor` per `RetirementYear`
- [X] T002 Test it in `MonteCarloSimulation.Core.Tests` (FR-010, SC-005): one factor per model year; a plan starting in 2026 has 1.0 first; each year's equals the planned spending of a plan without events ÷ (withdrawal × the year's fraction); a seeded run's years are the same with the property as the values pinned before it
- [X] T003 In `W/game-trip.js` `tripOf`: each year's `inflation` (from `view.output.inflationFactors` by the year's place; 1 without the list), `monthlySpentToday`, `monthlyDesiredToday` and `balanceDirection` (`'up'`, `'down'` or null against the year before's balance in whole dollars, null in the first year); the trip's `startMonthly` (`view.parameters.withdrawal / 12`). Add `dials(trip)` and `maxLabel(value)` as in data-model.md, and export them
- [X] T004 Test them in `tools/game-trip/game-trip.test.mjs`: a year's today's-dollars figures; no list gives the future figures; the direction up, down, equal as shown, and the first year, on a run that carries on too; `dials` for a $8,000 start (16,000 and 32,000) and for a start of 0; `maxLabel` for 16000, 13200, 32000, 900 and 0. The Game tab's existing trip tests pass unchanged

**Checkpoint**: the Core tests and `node --test tools/game-trip/game-trip.test.mjs` pass.

## Phase 3: User Story 1 - Two speedometers that move the way the dollars move (P1)

**Goal**: a today's-dollars dial beside the future-dollars one, each on a fixed, labelled scale.

**Independent Test**: a plan at $8,000 a month reads "0" to "16K" with the needle up, and "0" to "32K"; minus never moves anything right.

- [X] T005 [US1] In `W/play.html`: add the today's-dollars dial `#road-spend-today` before `#road-spend` with the ids in contracts/dashboard.md; give both dials their caption and the two end labels inside the SVG; move `#road-spend-change` under the today's-dollars dial
- [X] T006 [US1] In `W/drive.js`: keep the two scales from `GameTrip.dials` when a trip is set with a restart and leave them when a replay swaps the trip (`setTrip`'s caller in `W/play.js` says which); in `showDashboard` place both needles and marks at `amount ÷ max`, write the texts (`game.monthly`, `play.desired`, `play.desiredToday`), the end labels (`GameTrip.maxLabel`) and each dial's `data-spent`, `data-desired` and `data-max`; redraw the captions and labels on a language switch
- [X] T007 [P] [US1] In `W/styles.css`: the dashboard's row with two dials, the captions and end labels, and the two-row layout below the narrow breakpoint, using the existing `--play-*` tokens
- [X] T008 [P] [US1] Add `play.dial.today`, `play.dial.future` and `play.desiredToday` to `W/i18n/en.json` and `W/i18n/es.json`
- [X] T009 [US1] Browser tests in `tests/browser/flows/play-drive.spec.js`: each year's two dials match the trip (`data-spent`, `data-desired`, `data-max`, the texts); the end labels and captions; the today's-dollars dial reads the starting spend in every year of a plan without events that meets its plan (SC-006); the needle at the right end above the maximum; at the narrow size nothing on the dashboard overflows or overlaps
- [X] T010 [US1] Browser tests in `tests/browser/flows/play-decisions.spec.js` (SC-001, SC-002): after minus, neither dial's needle or mark angle is greater than before in the current year or in the next years, and after plus none is smaller; `data-max` and the end labels are the same after several decisions and at the last year
- [X] T011 [P] [US1] In `tests/browser/flows/play-preview.spec.js`: a Free visitor's preview shows both dials with their scales and no minus and plus
- [X] T012 [P] [US1] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`: the new ids in the game page's list

**Checkpoint**: User Story 1 works by itself.

## Phase 4: User Story 2 - An arrow says whether the balance is rising or falling (P2)

**Independent Test**: step a year at a time; each arrow agrees with the two balances.

- [X] T013 [US2] In `W/play.html` add `span#road-charge-arrow` (`role="img"`, hidden) beside the balance; in `W/drive.js` `showDashboard` set its text, `data-direction`, `aria-label` and `hidden` from the year's `balanceDirection`, and `data-direction` on `#road-charge`
- [X] T014 [P] [US2] In `W/styles.css` add `--play-up` and `--play-down` to each theme block that holds the `--play-*` tokens (the dark pair identical, as the theme test requires) and colour the arrow by `data-direction`
- [X] T015 [P] [US2] Add `play.balance.up` and `play.balance.down` to `W/i18n/en.json` and `W/i18n/es.json`
- [X] T016 [US2] Browser test in `tests/browser/flows/play-drive.spec.js`: in every year driven the arrow's direction, label and visibility agree with the trip's balances (SC-003), none in the first year; after a decision the arrows follow the replayed balances (`play-decisions.spec.js`); `PagesTests` gets the new id

**Checkpoint**: User Stories 1 and 2 work.

## Phase 5: User Story 3 - The spend control says only the amount (P3)

- [X] T017 [US3] Change `play.spend.desired` in `W/i18n/en.json` and `W/i18n/es.json` to the amount a month in today's dollars, without `{year}`, and drop the year from its call in `W/play.js`
- [X] T018 [US3] In `tests/browser/flows/play-decisions.spec.js`: the text between minus and plus is exactly the key filled with the amount, before and after a press, and holds no year

## Phase 6: User Story 4 - Life phases and events on a sign over the road (P2)

**Independent Test**: each life sign has a post at the left, an arm across and its board over the road; the car passes under it.

- [X] T023 [US4] In `W/drive.js`: draw `lifeSign` as a gantry (`.drive-gantry-post` at the left roadside, `.drive-gantry-arm` across, the board centred over the road, `data-overhead="true"`), stand it on the road's centre line before the year's roadside signs, hold the board within the road's width at its depth (smaller text for a long name), and keep the lines' attributes, the years-ahead line and the waiting-on-the-horizon behaviour
- [X] T024 [P] [US4] In `W/styles.css`: the post and arm in the existing sign colours
- [X] T025 [US4] Browser tests in `tests/browser/flows/play-drive.spec.js` (SC-007): in view, each life sign's board centre is within the road's edges and above the road, its post is left of the road, and every marker, returns, rough and offer sign is outside the road's edges; the board never overlaps `#road-dash` or `#road-mirror` through a whole trip stepped a year at a time; a 40-character event name stays inside the board; the narrow size; a Free preview's phase sign is overhead

**Checkpoint**: all four stories work.

## Phase 7: Polish

- [X] T019 Run `node tools/i18n/review-sheet.mjs` and commit `docs/i18n-review.csv`
- [X] T020 Update `CLAUDE.md`: Play the game's dashboard (the two dials, their scales, the arrow, the ids), the overhead life sign and `SimulationRunOutput.InflationFactors` in the result shape; note that the Game tab is unchanged
- [X] T021 Run every test: `dotnet test MonteCarlo.sln`, the Node tests from Git Bash, and `npm test` in `tests/browser/`; walk quickstart.md's by-hand list through the browser tests' screenshots at both widths and in dark mode
- [X] T022 Compare `/api/run`'s response size and fastest time with `master`'s for the default plan (Release, 99 runs), and record the two in quickstart.md

## Dependencies

- T001 → T002, T003; T003 → T004, T006, T013.
- T005 → T006 → T009, T010, T011. T007, T008 and T012 can run beside them.
- User Story 2 needs T003 only; User Stories 3 and 4 need nothing before them.
- T019 after T008, T015 and T017; T021 last but for T022.

## Implementation Strategy

Build in story order. User Story 1 alone fixes the wrong-way needle and is worth shipping; the four stories go in one pull request.
