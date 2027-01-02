# Tasks: Play the game, a first-person drive through your plan

**Input**: Design documents from `specs/036-play-the-game/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)

**Tests**: included. The constitution requires new behaviour to come with tests, and visible changes with browser tests kept in `tests/browser/flows/`.

**Organization**: by user story, in the three pull requests of plan.md. Each pull request ends with its own checkpoint: every test green, docs updated, nothing on screen that does nothing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story (US1 to US7) the task serves
- Web paths are under `MonteCarloSimulation.Web/wwwroot/` unless they start with a project folder

---

# Pull request A: the tile, the upload, the drive, the preview (stories 1 and 2)

## Phase 1: Setup

- [x] T001 Create `play.html` with the shared header (back arrow to `/`, title "Play the game", `#play-step`, the language and light/dark controls), `main#play[data-step="bank"]` and the script order of [contracts/play-page.md](contracts/play-page.md) (pull request A's scripts only) (FR-002); add `play.*` key stubs to `i18n/en.json` and `i18n/es.json`
- [x] T002 [P] Add the `--play-*` colour tokens as a light/dark pair, the page's layout and the third tile's styles to `styles.css`
- [x] T003 [P] Add `play.html` to the pages a browser-test worker loads first and to the offline fixture's known pages in `tests/browser/support/fixtures.js`

## Phase 2: Foundational (blocks stories 1 and 2)

- [x] T004 [P] Split `GameTrip.build` in `game-trip.js` into `pick` (as now) and `tripOf(view, run, opts)`, `build` calling both; extend `tools/game-trip/game-trip.test.mjs` so `tripOf` on the picked run equals `build` for every market and the preview
- [x] T005 Take the player out of `game.js` into `trip-player.js` (`window.TripPlayer`: position in years, state, speed and its cycle, play/pause/replay, frame stepping from `requestAnimationFrame` stamps with the frame cap, the progress bar's hold/release rules, step mode, the wall's and ending's stopping points); `game.js` uses it with no change in behaviour; add `trip-player.js` to `index.html` before `game.js`
- [x] T006 [P] Write `tools/trip-player/trip-player.test.mjs`: time advances only from stamps; speeds cycle from 0.5x; holding the bar pauses and release resumes only a playing trip; step mode lands on whole years; a trip stops at its ending
- [x] T007 Confirm `tests/browser/flows/game.spec.js` and `later-years.spec.js` pass unchanged after T004 and T005 (FR-039, SC-008)
- [x] T008 Write `plan-request.js` (`window.PlanRequest`, no DOM): `toRequest(inputs, { freeDefaults, can, rate })` giving the body `app.js`'s `runRequest()` posts (monthly spend × 12, mix as fractions, the plan's years from the age through `DateFields`, the account totals or splits, money arriving, the job, events through the file's shape, annuities with a payment from the injected rate fetcher and `AnnuityPayment` unless the visitor's own quote, `iterations` 99); `toInputs(request)`; `limit(inputs, me)` returning the kinds changed (FR-006, FR-013)
- [x] T009 [P] Write `tools/plan-request/plan-request.test.mjs`: each example file of `tools/inputs-file` converts to a pinned request; `toInputs(toRequest(x))` gives `x` back; a Free visitor's limits; an annuity's payment with and without an own quote; an `optimizer` file is reported as incomplete

## Phase 3: User Story 1 - Drive a saved plan through the windshield (P1)

**Goal**: a Plus visitor chooses the tile, uploads a file and drives it in any of five markets to an ending.

**Independent Test**: quickstart A, steps 1 to 5 and 7.

### Tests for User Story 1

- [x] T010 [P] [US1] `PagesTests` in `MonteCarloSimulation.Web.Tests`: the splash page has three tiles, the third to `play.html` with the `game` badge spot; `play.html` is served with `no-cache`, loads its scripts in the contract's order, and has the contract's ids; the `--play-*` pairs are identical between the media query and `data-theme`
- [x] T011 [P] [US1] `tests/browser/flows/play-drive.spec.js` (Plus, step mode): tile to bank to upload to road with no question; each year's marker shows the year, age and spent figure of the `/api/run` answer the page received, then the returns sign (a class with no allocation left out, a negative in red); the mirror shows the year before and nothing in the first year; gauges and the recharge line; five markets, the 50th first, a new market restarts at year one; a short year sets `data-rough` and the status line; a run with nothing left and nothing coming ends at `wall`, one with income still arriving at `arrived`; a lasting run at `finished` with the ending's four buttons; the progress bar and keyboard; English and Spanish, light and dark; a narrow window; a refused file's note; a version 1 file opening with the Scenario runner's note; leaving the page and coming back in the same tab keeps the plan; a failed `/api/run` said with a way to try again
- [x] T012 [P] [US1] In the same spec: the request the game posts for each example inputs file equals the request the Scenario runner posts after Upload inputs of the same file, and the same for a file saved after filling the runner's field inventory samples (plan.md, design note 4)

### Implementation for User Story 1

- [x] T013 [US1] Add the third tile to `splash.html`: a wrapper holding the link (`a#tile-play`, title and description with `data-i18n` keys) and, beside the link, the `game` badge spot with its flyout; load `paywall.js` on the splash page (FR-001)
- [x] T014 [P] [US1] Write the bank's outside in `play-scenes.js` (`window.PlayScenes.bank(svg)`: the car, the player walking, the e-Virtuant building; `role="img"` and a translated label; the walk is still under reduced motion) after `mockups/source/GameBank.dc.html`
- [x] T015 [US1] In `play.js`: the `bank` step (`#play-upload` and `#play-file` through `InputsFile.parse`, refusals and the loaded file's note in `#play-note` with the Scenario runner's messages; an `optimizer` file refused with the line pointing to the Scenario runner until pull request B); keep the plan in `sessionStorage.playPlan` and restore it on load; `await Paywall.ready`; `PlanRequest.limit`; post `/api/run`; on failure say so and offer to try again (FR-005, FR-006, FR-007, FR-040, edge cases)
- [x] T016 [US1] Write `drive.js` (`window.Drive`): the windshield in perspective (road, dashes, horizon, sun), signs placed by years ahead and scaled as they approach (mile marker, returns sign, phase and event boards, the next phase ahead with its years away, rough-road sign), potholes and smoke from under the hood in a short year, the wall, the finish and arrival signs; `data-state`, `data-year`, `data-rough`, `data-sign` as the contract says; after `mockups/source/FirstPerson.dc.html` (FR-014, FR-016, FR-017, FR-020, FR-021)
- [x] T017 [US1] In `drive.js`: the rear-view mirror (`#road-mirror`) and the dashboard (`#road-charge` with dollars, percent and the recharge line; `#road-spend` with the speedometer, the desired amount and its dollars' label, and the shortfall) (FR-018, FR-019, FR-025)
- [x] T018 [US1] In `play.js`: the `road` step: `#road-markets` (five radio buttons, 50th first, a new market rebuilding the trip from year one), `TripPlayer` wired to `#road-play`, `#road-speed`, `#road-progress` (with `aria-valuetext`), step mode with `#road-previous`, `#road-next` and `#road-status`, pausing when the page is hidden; redraw in place on `i18n:change` and resize (FR-015, FR-023, FR-024)
- [x] T019 [US1] In `play.js`: the endings (`#road-ending`: year, age, balance left, years that fell short) and their buttons: drive again, another market, save the plan (`InputsFile.build` and its file name), open in the Scenario runner (`ScenarioLink.encode` of the request), start a new plan (FR-022)
- [x] T020 [US1] Fill in the English and Spanish for every string of T013 to T019 in `i18n/en.json` and `i18n/es.json`; add `play.js`, `drive.js` and `play-scenes.js` to `SCRIPTS` in `tools/i18n/i18n.test.mjs`; run `node tools/i18n/review-sheet.mjs` (FR-004)

**Checkpoint**: story 1 works for a Plus visitor with a file.

## Phase 4: User Story 2 - A Free visitor previews the game (P2)

**Goal**: without `game`, three years of the 50th percentile, then a signpost; unlocking in place.

**Independent Test**: quickstart A, step 6.

- [x] T021 [P] [US2] `tests/browser/flows/play-preview.spec.js` (Free): the preview line at the bank; the 50th percentile only, four markets locked with the badge; three years; blank returns signs; no event signs; the trip ends at `preview-end` with the signpost's link to the access page carrying `return=`; a plan that hits the wall inside three years ends at `wall`; a file with inputs Free can't change keeps the Free values and the note names them; the `/api/run` answer the page received holds no class returns; unlocking (the tier broadcast) gives the full game with the plan kept; in Free Only mode no badge and no link
- [x] T022 [US2] In `play.js` and `drive.js`: the preview (`GameTrip.tripOf` with `preview`), `#play-preview-note`, locked market buttons with the badge, the signpost ending with `Paywall.subscribeHref`, and `paywall:change` rebuilding the trip in place from the kept plan; every check is `Paywall.can('game')`, never a tier (FR-003, FR-026, FR-027, FR-028)
- [x] T023 [US2] English and Spanish for the preview's strings; review sheet

## Phase 5: Pull request A's close

- [x] T024 Update `CLAUDE.md` (the splash page's third tile, the `play.html` page and its scripts, `trip-player.js`, `plan-request.js`, the `GameTrip` split, the new tests) and `README.md` where it lists the pages
- [x] T025 Run `dotnet test MonteCarlo.sln`, the Node tests from Git Bash and `npm test` in `tests/browser/`; record the time from choosing a file to the road (quickstart, Measurements)

---

# Pull request B: Thomas (story 3)

## Phase 6: User Story 3 - Set up the plan with Thomas at e-Virtuant (P3)

**Goal**: a visitor with no file builds a plan by answering Thomas, verifies the defaults, and drives it.

**Independent Test**: quickstart B.

### Tests for User Story 3

- [x] T026 [P] [US3] `RunCheckTests` in `MonteCarloSimulation.Web.Tests`: for a set of invalid and locked bodies `/api/run/check` answers with the status and body `/api/run` does; a valid body is 204 and runs nothing; the rate limit ([contracts/run-check.md](contracts/run-check.md))
- [x] T027 [P] [US3] `tools/thomas-script/thomas-script.test.mjs`: the script plays through with default answers to a plan equal to the Scenario runner's defaults (read from `index.html`); each essential writes its fields; Back restores; "Change it" on each default opens its questions; a question whose feature the visitor lacks is said, not asked; `when` skips the last day of work with no job; an `optimizer` file leaves only the spend and Social Security questions; **the guard**: every field of the file's `shared` and `runner` parts is asked, verified or in the fixed list
- [x] T028 [P] [US3] `tests/browser/flows/play-thomas.spec.js`: Go inside to the desk; the tab strip, `#thomas-fills`, `#thomas-count`; a wrong answer explained and asked again (a future birthdate, a last day of work before the plan start); correcting the money arriving to none; the summary; driving; saving and opening the file on the Scenario runner with every answer in its field; a Free visitor's locked defaults stated, not asked; switching language mid-interview keeps the answers; upload from the desk; an Optimizer file asks two questions; keyboard only

### Implementation for User Story 3

- [x] T029 [US3] Extract `/api/run`'s validation and locks in `MonteCarloSimulation.Web/Program.cs` into one method both endpoints call; add `MonteCarloSimulation.Web/RunCheckEndpoint.cs` (`POST /api/run/check`, the `run-check` fixed-window policy) (FR-010)
- [x] T030 [P] [US3] Move `ssShareOnDate` from `app.js` into `social-security-shape.js` (`window.SocialSecurityShape`, no DOM) with `tools/social-security-shape/social-security-shape.test.mjs` pinning its values at 62, 67 and 70 and between; `app.js` and `gordon.js` use it; add it to `index.html` and `play.html`
- [x] T031 [US3] Write `thomas-script.js` (`window.ThomasScript.create({ defaults, can, today })`, no DOM): the questions of [data-model.md](data-model.md) with their tabs, fields, inputs, defaults, `when` and `needs`; `current()`, `answer(value)`, `back()`, `summary()`, `plan()`; browser-side checks through `DateFields.range`, `LifePhases` and whole non-negative amounts (FR-008, FR-009, FR-011)
- [x] T032 [P] [US3] Write the desk scene in `play-scenes.js` (`PlayScenes.advisor(svg)`: the player and Thomas across the desk, the e-Virtuant sign, the window with the car) after `mockups/source/GameAdvisor.dc.html`, and the walk in from the bank (still under reduced motion)
- [x] T033 [US3] Write `thomas.js` (`window.Thomas`): the `advisor` step: `#thomas-says` with the question, the input for its kind (date, money with comma formatting, choice buttons, age, percent, and the row editors for money arriving, events and annuities), `#thomas-error`, `#thomas-fills`, `#thomas-tabs`, `#thomas-count`, Back and Next; after each answer `POST /api/run/check` with the plan so far and an error keyed to the question's fields said through `I18n.translateServerMessage`; the line that Thomas is part of the game and not a real advisor, and that the game is an illustration, not advice (FR-010, FR-011, FR-041)
- [x] T034 [US3] In `thomas.js` and `play.js`: the summary (`#thomas-drive`, `#thomas-save`, Back), `#thomas-upload`, showing `#play-go-inside`, accepting an `optimizer` file by asking its two questions, and keeping the interview's place in `sessionStorage.playPlan` (FR-007, FR-012)
- [x] T035 [US3] English and Spanish for Thomas's questions, answers, errors and summary; add `thomas.js` to the i18n test's `SCRIPTS`; review sheet

## Phase 7: Pull request B's close

- [x] T036 Update `CLAUDE.md` (Thomas, the script and its guard, `/api/run/check`, `social-security-shape.js`) and `README.md`
- [x] T037 Run all three test sets; time a first-time run through Thomas with default answers against SC-002

---

# Pull request C: the decisions (stories 4 to 7)

## Phase 8: Foundational for decisions (blocks stories 4 to 7)

- [x] T038 [P] Add `MonteCarloSimulation.Core/WorkPeriod.cs` and `SimulationParameters.ReturnToWork` (empty by default); `RetirementTimeline.Build` adds the periods' paychecks at the job's pay; copy it in `MonteCarloSimulation.Optimizer/ParametersCopy.cs` and `MonteCarloSimulation.StrategyLab/Scenario.cs`
- [x] T039 [P] `MonteCarloSimulation.Core.Tests/ReturnToWorkTests.cs`: empty is bit-identical to today on seeded runs; a period's wage months, payroll tax and Roth contribution equal a single job covering the same dates; the two copy tests gain the new property's case
- [x] T040 Add `MonteCarloSimulation.Core/MarketPath.cs` and `MonteCarloEngine.Replay(parameters, path)`: `RunSimulator`'s loop in report mode on given rates (class returns reported as given), the pair pinned, carrying on past a shortfall with the same rates; the engine's own path untouched
- [x] T041 `MonteCarloSimulation.Core.Tests/ReplayTests.cs`: replaying a seeded run's own rates gives the identical run (years, later years, short years) for lasting and failing runs and each pinned pair; with a plan changed only from a later January 1 (each kind of decision), every year up to the change is identical, on households with conversions, a job, a planned annuity, money arriving and a shortfall; `EngineFingerprint` and seeded engine runs unchanged (FR-030, FR-039)
- [x] T042 Write `MonteCarloSimulation.Web/GameDriveRequest.cs` (the plan, market and decisions, with the validation of [data-model.md](data-model.md)) and `MonteCarloSimulation.Web/GameDecisions.cs` (`Apply`: the parameters to replay, `planAsDriven`, `leftOut`, `claimOffers`)
- [x] T043 Add `MonteCarloSimulation.Web/GameEndpoints.cs` (`POST /api/game/drive`): the plan through `/api/run`'s shared validation and locks, 403 without `game`, the replay with decisions and the one without (`asSetUp`), the run serialized by `/api/run`'s own view
- [x] T044 [P] `MonteCarloSimulation.Web.Tests/GameDriveTests.cs`: the five guarantees of [contracts/game-drive.md](contracts/game-drive.md); each validation rule's 400 and key; the 403s
- [x] T045 [P] Write `drive-decisions.js` (`window.DriveDecisions`, no DOM): `offers(planAsDriven, trip, year)` by data-model's table, the decisions list (`add`, replacing a same-year spend; `clear`), and the market path from a run (`pathOf(run, output)`); with `tools/drive-decisions/drive-decisions.test.mjs`. **As built:** the server works the offers out (`GameDecisions.Offers`) and sends them with each replay; `drive-decisions.js` reads them (`offerIn`), see data-model.md
- [x] T046 In `play.js`: the replay loop: after a decision post `/api/game/drive`, swap the trip from the next year on through `GameTrip.tripOf` with the position and state kept, `aria-busy` while waiting and the trip never passing the year's end before the answer, a failed replay said and the decision dropped; "Start over" and a new market clearing the decisions after asking (FR-029, FR-030, FR-037, SC-005)

## Phase 9: User Story 4 - Change the monthly spend on the road (P4)

**Independent Test**: quickstart C, step 1.

- [x] T047 [P] [US4] `tests/browser/flows/play-decisions.spec.js`, spend: − and + change `#road-desired` at once by the step and never below zero; the next year onward follows the replay; the years before are unchanged; the ending lists the decision and compares with the plan as set up; moving back re-watches; Start over asks and clears; a Free visitor has no controls
- [x] T048 [US4] `#road-spend-less`, `#road-spend-more` and `#road-desired` in `drive.js` and `play.js` (FR-031, FR-042)
- [x] T049 [US4] The ending's decisions list (`#road-decisions`) and its comparison from `asSetUp`; save and open in the Scenario runner use `planAsDriven`, with the line naming anything in `leftOut` (FR-036, FR-038)

## Phase 10: User Story 5 - The retirement off-ramp, and back to work (P5)

**Independent Test**: quickstart C, step 2.

- [x] T050 [P] [US5] In `play-decisions.spec.js`, work: the off-ramp sign and button in a working year, naming the planned retirement; taking it stops pay the next year and ends the Working phase sign; Keep working at the planned last day; the on-ramp until 70 and pay returning; no ramps without a job; driving past changes nothing
- [x] T051 [US5] The `off-ramp`, `keep-working` and `on-ramp` signs in `drive.js` and their `#road-offers` buttons in `play.js`; the phase signs rebuilt from the plan as driven (FR-032, FR-035, FR-042)

## Phase 11: User Story 6 - The Social Security turn (P6)

**Independent Test**: quickstart C, step 3.

- [x] T052 [P] [US6] In `play-decisions.spec.js`, Social Security: the turn sign from 62 with the amounts for now and for waiting a year from `claimOffers`; taking it starts the recharge the next year at that amount and removes the offer; at 70 it is taken; the warning under 67 while working; no turn when the plan's claim has already started; the planned turn marked
- [x] T053 [US6] The `turn` sign in `drive.js` and its offer in `play.js` (FR-033, FR-035)

## Phase 12: User Story 7 - The annuity station (P7)

**Independent Test**: quickstart C, step 4.

- [x] T054 [P] [US7] In `play-decisions.spec.js`, annuity: the station sign while under three annuities and at a priced age; Pull in pauses (`data-state="station"`); the rate line says it is today's; the amount within the chosen money's balance; the rising payment refused for Tax Deferred money before 59½ with the planner's reason; buying lists the decision and names the income in the recharge line from the next year; leaving without buying changes nothing; a plan's own planned annuity is bought on its date and counts toward three
- [x] T055 [US7] `dialog#station` in `play.html` and `play.js`: the rate from `GET /api/spia-rate` for the age next January 1, the amount, Paid with, the rising-payment box and its rule, Buy and Leave; the `station` sign in `drive.js` (FR-034, FR-042)

## Phase 13: Pull request C's close

- [x] T056 English and Spanish for every string of T046 to T055; review sheet
- [x] T057 Update `CLAUDE.md` (`Replay`, `ReturnToWork`, `/api/game/drive`, `GameDecisions`, `drive-decisions.js`, the decisions on the page, the new tests) and `README.md`; check the constitution still agrees
- [x] T058 Run all three test sets; record `/api/game/drive`'s time and the engine's before and after (quickstart, Measurements); walk quickstart C by hand. **As done:** the three sets run and the times recorded; quickstart C's steps are each a browser test, and no person has walked them by hand

---

## Dependencies & Execution Order

- **Pull requests**: A, then B, then C. B and C each start from `master` after the one before merges. B needs A's page and `plan-request.js`; C needs A's drive (not B).
- **Within A**: T001 to T003, then T004 to T009 (T005 before T007; T008 before T009's pins), then story 1 (T013 to T019 in order, T014 and T016 in parallel with T015), then story 2, then the close.
- **Within B**: T029 and T030 first (parallel), T031 before T033, T032 in parallel, T034 last.
- **Within C**: T038 and T040 (Core) before T042 and T043; T045 in parallel; T046 before any story; stories 4, 5, 6, 7 in order (each adds to `play-decisions.spec.js` and `drive.js`), the station last so C can be split there.
- **Tests first**: each story's test tasks are written before its implementation and seen to fail.

## Implementation strategy

Stop after each pull request's close for the owner's review (gate 4 of `/feature` for each). The minimum worth shipping is pull request A: a visitor with a saved plan can drive it, and everyone else sees what the game is.
