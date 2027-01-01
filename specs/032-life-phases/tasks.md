# Tasks: Life Phases

**Input**: Design documents from `specs/032-life-phases/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: required by the issue and the constitution, so each story has its own.

Short names: `Core/`, `Opt/`, `Web/` are the `MonteCarloSimulation.*` projects, with their `.Tests`; `www/` is `MonteCarloSimulation.Web/wwwroot/`. Keep each file's CRLF line endings and BOM state.

## Phase 1: Setup

- [x] T001 Merge `origin/master` into the branch if it moved (#180 touches the same page). On the untouched code, save a baseline in the scratchpad: hashes of seeded engine runs, the Optimizer's default result, the `/api/optimal` stream and `/api/run` JSON for the pages' defaults, the Strategy Lab's fingerprints, and the time of a default search. Run the scripts side by side.

## Phase 2: Foundational (blocks every story)

- [x] T002 In `Core/SpendingEvent.cs`, add the record `SpendingEvent(DateOnly Date, double Amount, bool FutureDollars)` with `MaxEvents = 7` ("At most 7 events, at most one of them Medicare"), and in `Core/SimulationParameters.cs` add `SpendingEvents`, empty by default. Delete `Core/WithdrawalChange.cs`, `WithdrawalChanges`, `WithdrawalChangeScale` and `WithdrawalChangesAreOffsets`.
- [x] T003 In `Core/RetirementTimeline.cs`, replace `WithdrawalChange` on `RetirementYear` with `EventSpending`, summed in `Build` as research R2 says. In `Core/RunSimulator.cs`, one method gives the year's spending, `max(0, Withdrawal × InflationFactor × Fraction + EventSpending)`, used by `SimulateYear` and `BridgeNeed`.
- [x] T004 In `Opt/PathSimulator.cs`, drop the scale; delete `Opt/WithdrawalOffsets.cs`; update `Opt/ParametersCopy.cs`, `MonteCarloSimulation.StrategyLab/Scenario.cs` and the comment in `Opt/StopWorkModels.cs`.
- [x] T005 Add `Core/MedicareCosts.cs` with one person's monthly figures for the tables' year (Part B 202.90, Part D 38.99, supplement 190 or the figure the owner approves), each with its source, and point to it from the Medicare surcharge comment in `Core/FederalTaxBrackets.cs`.
- [x] T006 Add `Web/SpendingEventRequest.cs` with the checks in contracts/requests.md, `ToEvents`, and the Medicare date and net worked out again on the server. Use it in `Web/RunRequest.cs` and `Web/OptimalRequest.cs`, rename the lock in `Web/FreeTier.cs` to `LockedSpendingEvents` and its uses in `Web/Program.cs` and `Web/StopWorkEndpoint.cs`, and update the comment in `Web/Features.cs`. Delete `Web/WithdrawalChangeRequest.cs`.
- [x] T007 [P] Add `www/life-phases.js` (`window.LifePhases`, no DOM or text): the phases of a plan, the Medicare date, whether Medicare is offered, and the net change, with `tools/life-phases/life-phases.test.mjs` covering spec story 3, a January 1 birthday, working past 75, starting at 78, a job ending December 31 and a phase outside the plan.
- [x] T008 [P] In `www/date-fields.js`, replace the kind `graduatedDate` with `eventDate` ("from the plan's start to the day before it ends"), with its cases in `tools/date-fields/date-fields.test.mjs`.

**Checkpoint**: the app and lab projects build, and T001's hashes match with no events. The test projects build again once T009, T010, T017 and T018 replace the old tests, so each group's tests run from the end of its story, and the browser suite from T030.

## Phase 3: User Story 1 - Events on the Scenario Runner (P1) 🎯 MVP

**Goal**: a Plus visitor adds events and the run uses them.

**Independent test**: one event of each kind; each year's planned spending matches a hand calculation.

- [x] T009 [P] [US1] Replace `Core.Tests/WithdrawalChangeTests.cs` with `Core.Tests/SpendingEventTests.cs`: today's and future dollars, a prorated first year, nothing changed before the date, several events together, the floor at 0, partial first and last plan years, and bit-identical runs without events. Update the cases in `Core.Tests/LeanRunTests.cs`.
- [x] T010 [P] [US1] Replace `Web.Tests/GraduatedWithdrawalsTests.cs` with `Web.Tests/SpendingEventsTests.cs`: every check in contracts/requests.md, the 403 per event for Free, a wrong Medicare date refused, and the run matching the engine. Update `Web.Tests/TierAccessTests.cs`.
- [x] T011 [US1] Report the first calendar year in which events take spending below 0 (R7): a helper in `Core/RetirementTimeline.cs`, `SpendingBelowZeroYear` on the output built in `Core/MonteCarloEngine.cs`, left out of the JSON when there is none. Cover it in `Core.Tests/SpendingEventTests.cs`.
- [x] T012 [US1] Replace the tab's contents in `www/index.html`: a phases block for story 3, the Events section with its Plus badge, the Add an event menu, and row templates for the three kinds with the hints in plan.md. Remove the badge from the tab. The estimate's figures are attributes on the Medicare row, and its total is a link whose details show on hover, focus or tap, built like the page's footnotes.
- [x] T013 [US1] Add `www/spending-events.js` (`window.SpendingEvents`), the tab's behaviour for both pages: add, remove, number, check as the server does, read and fill rows; the Medicare date following the birthdate; the estimate following the filing status until edited; the net change; the flag when Medicare no longer applies; rows cleared when Plus is lost. Names are only ever set as plain text. Load it and `life-phases.js` before `www/app.js`.
- [x] T014 [US1] In `www/app.js`, remove the withdrawal-change code and send `spendingEvents`. Show the spending-below-zero message with the results.
- [x] T015 [P] [US1] Styles for the phases block and event rows in `www/styles.css`, using the colour tokens, laid out so a graphic can sit above them later.
- [x] T016 [US1] Put the English in `www/i18n/en.json` and the HTML, the Spanish from plan.md in `www/i18n/es.json`; remove the unused `graduated` keys; add the new scripts to `SCRIPTS` in `tools/i18n/i18n.test.mjs` as needed.

**Checkpoint**: the Scenario Runner works with events.

## Phase 4: User Story 2 - Events on the Spending Optimizer (P1)

**Goal**: the Optimizer finds the starting spend with every event at its exact dollars.

**Independent test**: optimize with two events, hand over, and compare each year's planned spending.

- [x] T017 [P] [US2] Replace `Opt.Tests/WithdrawalOffsetsTests.cs` and `Opt.Tests/GraduatedOptimizeTests.cs` with `Opt.Tests/SpendingEventOptimizeTests.cs`: events keep their dollars at every spend tried, a reduction never lowers the answer, the lean search agrees with the full engine, and Optimize Social Security uses them. Update `Opt.Tests/OptimizerTests.cs` and `Opt.Tests/StopWorkSolverTests.cs`, naming a fast test for any marked slow.
- [x] T018 [P] [US2] Replace `Web.Tests/OptimalGraduatedTests.cs` with `Web.Tests/OptimalEventsTests.cs`: the checks, the 403, the result matching the Optimizer, and the same bytes for `[]` and no field. Update `Web.Tests/StopWorkEndpointTests.cs`.
- [x] T019 [US2] Carry `SpendingBelowZeroYear` on the result in `Opt/OptimizationModels.cs` and `Opt/SpendingOptimizer.cs`, left out when there is none.
- [x] T020 [US2] Put the same tab markup in `www/optimal.html`, and in `www/optimal.js` remove the old rows, use `SpendingEvents`, send the events, and show the spending-below-zero message on the card. Delete `www/graduated-plan.js` and `tools/graduated-plan/`.
- [x] T021 [US2] Hand-off version 4 with `spendingEvents` and the phase ages: written by `www/optimal.js`, read by `www/app.js`. Versions 2 and 3 still open without their changes.
- [x] T022 [US2] In `www/app.js`, the runner's Optimize fills only the Monthly Spending and leaves the events; remove the scaling sentences from its note and both translation files.

**Checkpoint**: both pages work with events.

## Phase 5: User Story 3 - The named phases (P2)

**Goal**: every visitor sees their phases; nothing about them changes a result.

**Independent test**: different birthdates, jobs and plan lengths give the right rows.

- [x] T023 [US3] Show the phases on both pages from `www/spending-events.js`, updated on the birthdate, Balances as of date, last day of work, plan-through age and either phase age. Check the two ages as data-model.md says: "whole numbers, the second above the first. An age the visitor typed must fall inside the plan." A wrong age shows a message and doesn't stop a run.
- [x] T024 [P] [US3] In `Web.Tests/PagesTests.cs`, replace the old tab checks and pin the tab on both pages: the two sections, the badge on Events and not on the tab, and the estimate's attributes equal to `MedicareCosts`.

## Phase 6: User Story 4 - Save and upload (P2)

**Goal**: a saved file holds the ages and every event, on both pages.

**Independent test**: save, reload, upload, compare; then upload on the other page.

- [x] T025 [US4] Version 2 in `www/inputs-file.js`, as contracts/inputs-file-v2.md says, bringing version 1 up to it. In `tools/inputs-file/`, add `version-2-runner.json` and `version-2-optimizer.json`, keep the version 1 files, and test both versions, the limits and the left-out flag.
- [x] T026 [US4] Read and fill the ages and events in `Inputs.readShared`/`fillShared` in `www/inputs.js`, and drop them from each page's own part in `www/app.js` and `www/optimal.js`. In `www/saved-inputs.js`, replace the two life-phase kinds with one for events, add the sentence for old changes left out, have Undo restore an estimate that was still followed, and list the new row buttons.
- [x] T027 [US4] In `tests/browser/flows/saved-inputs.spec.js`, cover the round trip with each kind of event, a file from the other page, a Free visitor's upload, Undo, and a version 1 file with changes.

## Phase 7: User Story 5 - Results and links (P3)

**Goal**: the events can be read in the results and shared.

**Independent test**: run, read More detail, share, open the link.

- [x] T028 [US5] List each event (name, date, age then, monthly change, today's or future dollars) in More detail in `www/app.js` and on the card in `www/optimal.js`, names escaped.
- [x] T029 [US5] Version 5 in `www/scenario-link.js` as contracts/shared-link-v5.md says, used by `www/app.js`. In `tools/scenario-link/scenario-link.test.mjs`, pin a version 5 link with a name holding `~`, an accent and an emoji, and versions 1 to 4 opening without changes.

## Phase 8: Polish

- [x] T030 [P] In `tests/browser/`: the new inputs in `fields/runner.js`, `fields/optimizer.js` and `support/fields.js`; `plan-start.spec.js` and `plan-through-age.spec.js` moved to events; and `flows/life-phases.spec.js` with the phases, each kind of event, the estimate, the hand-off, the card, Free's lock and Spanish.
- [x] T031 Rewrite the layout baselines with `npm run test:update` in `tests/browser/` and review the diff: only the Life Phases tab may change.
- [x] T032 [P] Update `CLAUDE.md` and `README.md`: events and phases in place of withdrawal changes, file version 2, link version 5, hand-off version 4, and the yearly update of `MedicareCosts`.
- [x] T033 Regenerate the review sheet with `node tools/i18n/review-sheet.mjs`, and search the repository for leftovers of the removed names.
- [x] T034 Compare with T001: every hash without events is identical. Time searches with and without events, alternated, fastest of several, for SC-005 (1.25 times at most).
- [x] T035 Run every suite in parallel groups (the .NET projects including the slow set, Node from Git Bash, browser), then quickstart.md by hand.

## Dependencies

- Phase 2 blocks everything. T002 comes before T003, T004 and T006; T005 before T012 and T024.
- US2 needs T012, T013 and T016 from US1. US3 needs T012 and T020. US4 needs US2 and US3. US5 needs US2.
- T030 follows all stories, T031 follows T030, and T034 and T035 come last.

## Parallel examples

- Phase 2: T007 and T008 beside the C# work.
- US1: T009, T010 and T015 together.
- US2: T017 and T018 together.

## Implementation strategy

MVP: phases 1 to 3, events on the Scenario Runner. Removing the old changes breaks the Spending Optimizer's tab until phase 4, so the two P1 stories are committed separately but ship together, in one PR with the rest.
