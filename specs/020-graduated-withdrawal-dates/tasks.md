---

description: "Tasks for graduated withdrawals by date (#153)"
---

# Tasks: Graduated withdrawals by date, changing mid-year (Plus)

**Input**: `specs/020-graduated-withdrawal-dates/` (spec.md, plan.md, research.md R1-R7, data-model.md, contracts/, quickstart.md)

**Tests**: required (constitution III). Write each phase's tests first and see them fail before the code.

**Working rules** (CLAUDE.md):
- Work in `C:\src\MonteCarlo-153-graduated-withdrawal-dates`.
- CRLF; keep each file's BOM state (new `.cs` files have none).
- Stage by explicit path. Commit after each phase as `#153 <what changed>`, ending with the `Co-Authored-By` line.
- Run Node tests from Git Bash.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup (baseline)

- [ ] T001 Before any code change, record baselines in the scratchpad folder `C:\Users\erics\AppData\Local\Temp\claude\s\158505104858\scratchpad\153-baseline\` (not the repo), using a scratch test file `MonteCarloSimulation.Core.Tests/Baseline153.cs` that is never staged and is deleted in T040:
  - hashes of every `RunYearDetail` field of seeded `MonteCarloEngine.Run` outputs (internal `Run(parameters, Random)`, three seeds each) for: no changes; changes in years 5 and 20 with plan starts January 1, 2027, July 1, 2026 and July 15, 2026; each with Tax-optimized and Pro-rata pinned, conversions on and off; one scenario that fails before 59½ (`BridgeAware` funding);
  - the Optimal page's default `/api/optimal` result bytes and the main set's `EngineFingerprint`.

---

## Phase 2: Foundational (engine by date, request by date, date conversions)

**Purpose**: changes are dates in Core and the API, a change inside a year splits it, and the page has the pure conversions. Every story depends on this.

### Tests first

- [ ] T002 [P] Rewrite `MonteCarloSimulation.Core.Tests/WithdrawalChangeTests.cs` for `WithdrawalChange(DateOnly Date, double Amount)` (deterministic `StdDev = 0` runs unless noted):
  - a change dated January 1 of a model year sets `RetirementYear.WithdrawalChange` from that year on and makes no `WithdrawalSplit` in any year; each year's `RunYearDetail.Withdrawal` equals amount in force × `InflationFactor` × `Fraction` exactly;
  - SC-001: plan July 1, 2026, Withdrawal 90,000, change 72,000 dated 2034-03-01 → 2034's `Withdrawal` = (90,000 × 2/12 + 72,000 × 10/12) × inflation₂₀₃₄ (tolerance 1e-9 relative); 2033 at 90,000 and 2035 at 72,000 exactly as whole years;
  - year 0 remainder: plan July 1, 2026 and July 15, 2026, change 2026-10-01 → the change's part is 3/12 and the Withdrawal part `Fraction − 3/12`;
  - last-year remainder: plan July 15, 2026, 30 years, change 2056-03-01 → Withdrawal part 2/12, change part `Fraction − 2/12`;
  - two changes in one year (2034-03-01 and 2034-09-01) → three parts 2/12, 6/12, 4/12;
  - out-of-order input gives the same timeline as sorted input;
  - a change equal to the amount before it changes `Withdrawal` by at most 1e-9 relative;
  - `BridgeNeed` (a `BridgeAware` run before 59½) sums the split spending.
- [ ] T003 [P] Add timeline cases to `MonteCarloSimulation.Core.Tests/ComponentTests.cs`: `WithdrawalSplit.WithdrawalShare` and `ChangeAmount` for the data-model.md example ("`WithdrawalShare` 1/6, `ChangeAmount` 60,000"), and `WithdrawalShare` = 0 when a change was already in force at the year's start.
- [ ] T004 [P] Add mid-year cases to `MonteCarloSimulation.Core.Tests/LeanRunTests.cs` (`WithWithdrawalChanges` becomes dates, plus a variant with 2029-05-01 and 2040-11-01): lean `Survives` matches full `Simulate` (outcome and every final balance) for each order, conversion target and funding rule.
- [ ] T005 [P] Add SC-002 to `MonteCarloSimulation.Core.Tests/WithdrawalChangeTests.cs`: on the same seeded markets (200 runs, order pinned, conversions off), survival with a lower change dated 2034-07-01 is ≥ survival with it on 2035-01-01 and ≤ survival with it on 2034-01-01.
- [ ] T006 [P] Rewrite `MonteCarloSimulation.Web.Tests/GraduatedWithdrawalsTests.cs` to the contract in `contracts/run-request.md`: a valid request with `date`s runs and echoes `parameters.withdrawalChanges[i].date` sorted; 400s keyed `withdrawalChanges[i].date` for "`date` missing", "not the 1st", "on or before the plan start, or on or after the plan end" (message `Must be from {first} to {last}.`), "same date as another row"; `amount` < 0 and more than 5 rows as today; the Free 403 per row. Update `MonteCarloSimulation.Web.Tests/TierAccessTests.cs` lines ~534 and ~554 to `Date = new DateOnly(...)`.
- [ ] T007 [P] Add the conversions to `tools/date-fields/date-fields.test.mjs` per `contracts/date-fields.md`: `yearsAfter`, `dateAfterYears`, `firstOfMonth`, `nearestFirstOfMonth` (tie to the earlier), `formatYears`, `range('graduatedDate', …)`; the round-trip property over every allowed change date for plan starts 2026-01-01, 2026-07-01, 2026-07-15 and 2028-02-29 (30-year horizon); `yearsAfter('2026-07-01','2030-10-01')` → 4.25 to 2 decimals; `dateAfterYears('2026-07-01', 4.3)` snapped → `2030-11-01`, whose `formatYears` is `"4.34"`; `yearsAfter('2026-07-01','2034-03-01')` → `"7.67"`.

### Implementation

- [ ] T008 Change `MonteCarloSimulation.Core/WithdrawalChange.cs` to `public sealed record WithdrawalChange(DateOnly Date, double Amount)` ("`Date` | `DateOnly` | First of a month; after `RetirementDate`, before `RetirementDate.AddYears(Years)` (validated by the web)"), keeping `MaxChanges = 5`; update its comment and the one on `SimulationParameters.WithdrawalChanges`.
- [ ] T009 In `MonteCarloSimulation.Core/RetirementTimeline.cs` add `internal sealed record WithdrawalSplit(double WithdrawalShare, double ChangeAmount)` and `RetirementYear.WithdrawalSplit` (default null); replace `WithdrawalChangeIn` with a by-date version: the amount of the latest change with `Date ≤ year.Start` (null when none), and, when any change has `year.Start < Date < year.End`, a split per data-model.md (parts at each inside change; shares whole months ÷ 12; the remainder part `Fraction − Σ others` is the first in model year 0 and the last otherwise; `WithdrawalShare` the part spent at Withdrawal; `ChangeAmount` Σ share × amount) with `WithdrawalChange` left null. Computed once in `Build`, no per-year allocation in `RunSimulator`.
- [ ] T010 In `MonteCarloSimulation.Core/RunSimulator.cs` add `PlannedSpending(parameters, year)` = split ? `(parameters.Withdrawal * s.WithdrawalShare + parameters.WithdrawalChangeScale * s.ChangeAmount) * year.InflationFactor` : `PlannedWithdrawal(parameters, year) * year.InflationFactor * year.Fraction` (today's expression, character for character), and use it for `spending` (line ~143) and in `BridgeNeed` (line ~415).
- [ ] T011 [P] Update the other constructions of `WithdrawalChange` to dates so the solution builds: `MonteCarloSimulation.StrategyLab.Tests/StrategyLabTests.cs` (~134), `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs` (~952), `MonteCarloSimulation.Optimizer.Tests/GraduatedOptimizeTests.cs` (each year N → January 1 of the plan start's year + N, so its expectations hold).
- [ ] T012 Change `MonteCarloSimulation.Web/WithdrawalChangeRequest.cs`: `public DateOnly? Date` replaces `Year`; `ToChanges` sorts by date; `Validate` takes the plan start and horizon as today and applies the rules and messages in `contracts/run-request.md` ("Required; the 1st; after the plan start; before the plan end; unique (`withdrawalChanges[i].date`). Checked once the plan start and horizon are valid."). Update the call in `MonteCarloSimulation.Web/RunRequest.cs` if its signature changes.
- [ ] T013 [P] Add `server.*` templates for the new messages (`Must be the first of a month.`, `Must be from {first} to {last}.`, `Each date can have only one withdrawal change.`) to `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and Spanish to `es.json`; drop the server template for the old year-range message if nothing else uses it.
- [ ] T014 [P] Add to `MonteCarloSimulation.Web/wwwroot/date-fields.js`: `yearsAfter`, `dateAfterYears`, `firstOfMonth`, `nearestFirstOfMonth`, `formatYears`, `graduatedDate` in `KINDS` and its `range` case ("min: the first 1st after the plan start, max: the last 1st before the plan end, `EARLIEST`/`LATEST` when a fact isn't plausible"); export them.
- [ ] T015 Run `dotnet test MonteCarlo.sln` and the Node tests: T002-T007 pass. Rerun `Baseline153.cs` with each whole-year change constructed as January 1 of its calendar year: every hash equals T001's; the Optimal default bytes and `EngineFingerprint` equal T001's. Commit `#153 Withdrawal changes by date; a change inside a year splits it`. (Until T017 the page still sends `year`, so its rows get a 400 on this branch; nothing is deployed before the PR merges.)

**Checkpoint**: the engine and API take dates; old whole-year behaviour is bit-identical.

---

## Phase 3: User Story 1 - A change in the month it happens (Priority: P1) 🎯 MVP

**Goal**: a Plus visitor enters a change by date and the run splits that year.

**Independent Test**: quickstart.md browser steps 1, 3, 4, 5, 7: a change dated March 17, 2034 becomes March 1, runs, the 2034 year shows the split with its footnote, More detail lists it, a duplicate date is flagged.

- [ ] T016 [US1] In `MonteCarloSimulation.Web/wwwroot/index.html`'s `#graduated-row-template`, add the date field (`<input type="date" name="graduatedDate" required data-requires="graduated-withdrawals">` in a label with `data-i18n="runner.graduated.date"` and a title key) before the years field, make the years field `type="number" step="any" min="0"` (so the decimal year counts T017 writes are valid), and update `runner.graduated.intro` so it no longer says changes start on January 1 (they start on the 1st of a month).
- [ ] T017 [US1] In `MonteCarloSimulation.Web/wwwroot/app.js`: `withdrawalChangeInput` finds `Date`; `readWithdrawalChanges` sends `{ date, amount }`; `setWithdrawalChanges` fills each row from `change.date` (and its year count via `DateFields.yearsAfter`/`formatYears`); leaving the date field moves it to `DateFields.firstOfMonth` (through `Inputs.setDate`); `Inputs.initDateFields` picks the new field up by its kind (pass `retirementDate`/`years` facts if the shared code needs them).
- [ ] T018 [US1] Replace `updateWithdrawalChanges`' year checks in `app.js` with an `Inputs.addDateRule` on the date fields: a date another row also holds gets `inputs.graduated.duplicate` (by date, each repeat flagged); the range comes from the shared date behaviour; the age line shows the age on the change date (`runner.graduated.age`, whole years from the birthdate, only for a plausible date), removing `ageOnJanuaryFirst` if unused.
- [ ] T019 [US1] Update `graduatedLine` in `app.js` to sort by `date` and list each change's monthly amount, date (`formatAsOf`) and year count (`DateFields.formatYears(DateFields.yearsAfter(retirementDate, date))`) through `runner.graduatedLine.change`.
- [ ] T020 [US1] In the year table (`withdrawalBreakdown` in `app.js`), add a footnote on a year that a change splits (a change whose `date` is after the year's start and before its end, from `parameters.withdrawalChanges`): each part's start date and monthly amount in today's dollars (`runner.note.withdrawalSplit`), numbered with the cell's other notes.
- [ ] T021 [P] [US1] English and Spanish for every new or changed key used in T016-T020 (`runner.graduated.date`, its title, `runner.graduated.intro`, `runner.graduated.age`, `inputs.graduated.duplicate`, `runner.graduatedLine.change`, `runner.note.withdrawalSplit`) in `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`; remove keys no longer used (`runner.graduated.when`, `runner.graduated.whenAge`, `inputs.graduated.yearRange`).
- [ ] T022 [P] [US1] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, pin the row template: a `type="date"` field named `graduatedDate` with `data-requires="graduated-withdrawals"`, and `graduatedDate` in `date-fields.js`'s `KINDS`.
- [ ] T023 [US1] Run the tests and quickstart browser steps 1, 3, 4, 5, 7; commit `#153 Graduated Withdrawals: a date for each change`.

**Checkpoint**: US1 works with the years field following the date.

---

## Phase 4: User Story 2 - Date and years stay in step (Priority: P1)

**Goal**: either field can be typed in; the other follows; nothing drifts.

**Independent Test**: quickstart.md browser steps 2 and 6.

- [ ] T024 [US2] In `index.html`, the years field's title key (`runner.graduated.yearTitle`) says it counts from the Plan start date and may be a decimal (its `step="any" min="0"` came in T016).
- [ ] T025 [US2] In `app.js`, years → date: on `input` in a row's years field, a valid number sets its date to `DateFields.nearestFirstOfMonth(DateFields.dateAfterYears(planStart, years))` through `Inputs.setDate`; on `change` (leaving), rewrite the years field to `DateFields.formatYears(DateFields.yearsAfter(planStart, date))`. Date → years: on `input` in the date field, a plausible date sets the years field from `DateFields.firstOfMonth(date)` (the years field isn't focused, so it may be written). Neither handler writes the field that has focus.
- [ ] T026 [US2] In `app.js`, on Plan start date `input`/`change` (plausible dates only), each row keeps its date and its years field is rewritten from the new plan start; horizon changes only refresh the ranges (shared date behaviour).
- [ ] T027 [US2] In `addWithdrawalChangeRow` (`app.js`), a new row's default is the Monthly Withdrawal's amount on the nearest 1st five years after the latest row's date (or the plan start), clamped to the last allowed 1st, with its years field filled from it.
- [ ] T028 [P] [US2] English and Spanish for the years field's changed title in `en.json`/`es.json`.
- [ ] T029 [US2] Run the tests and quickstart browser steps 2 and 6; commit `#153 Graduated Withdrawals: date and years kept in step`.

---

## Phase 5: User Story 3 - Shared links and old scenarios still work (Priority: P2)

**Goal**: links carry dates (version 5); version 4 links open on January 1.

**Independent Test**: quickstart.md browser step 8; `scenario-link.test.mjs`.

- [ ] T030 [P] [US3] In `tools/scenario-link/scenario-link.test.mjs`: the pinned version 4 link now decodes to `withdrawalChanges` with `date` = January 1 of (the plan start's year + year); add a pinned version 5 link with a 2034-03-01 change and a round trip of a request with two mid-year changes (`contracts/scenario-link-v5.md`).
- [ ] T031 [US3] In `MonteCarloSimulation.Web/wwwroot/scenario-link.js`: `VERSION = '5'`; version 5's change fields are the monthly amount then `date` (yyyymmdd, `date` encoding); `decode` accepts `'4'` and `'5'`, version 4 mapping each change's year to January 1 of (the decoded `retirementDate`'s year + year); update the header comment.
- [ ] T032 [US3] Run the Node tests and quickstart step 8; commit `#153 Shared links version 5: withdrawal changes by date`.

---

## Phase 6: User Story 4 - Optimize keeps each change's date (Priority: P2)

**Goal**: Optimize scales every amount by one factor and keeps the dates; Optimize Social Security holds them.

**Independent Test**: quickstart.md browser step 9; `GraduatedOptimizeTests`.

- [ ] T033 [P] [US4] Add to `MonteCarloSimulation.Optimizer.Tests/GraduatedOptimizeTests.cs`: with a mid-year change, a probe at the template's spend runs exactly as the plan entered (scale 1), a probe at 1.1× spends 1.1× in the split year (1e-9 relative), and `SocialSecurityOptimizer.BestClaim` holds the changes on their dates.
- [ ] T034 [US4] In `app.js`'s Optimize hand-off (~line 2023), scale each change keeping its `date` (`{ date: change.date, amount: … }`); the start-only case unchanged.
- [ ] T035 [US4] Run the tests and quickstart step 9; commit `#153 Optimize keeps each withdrawal change's date`.

---

## Phase 7: Polish & cross-cutting

- [ ] T036 Run `node tools/i18n/review-sheet.mjs` and check `docs/i18n-review.csv` changed only for this feature's keys; `tools/i18n/i18n.test.mjs` passes.
- [ ] T037 Update `CLAUDE.md`: the Graduated Withdrawals tab paragraph (date and years fields, sync, first of a month, 2 decimals), Core's "Withdrawal changes" paragraph (`WithdrawalChange(Date, Amount)`, `WithdrawalSplit`, the remainder part, bit-identity without a split), `/api/run`'s `withdrawalChanges[i].date`, the date fields list (12 with the change date; `graduatedDate`'s range), and shared links (version 5; version 4's changes open on January 1).
- [ ] T038 Run quickstart.md browser steps 10 and 11 (Free lock, Spanish) and the whole list once more as a Plus visitor.
- [ ] T039 Run `dotnet test MonteCarlo.sln -c Release` and `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs` from Git Bash; all pass.
- [ ] T040 Delete the scratch `MonteCarloSimulation.Core.Tests/Baseline153.cs` (never staged); commit `#153 CLAUDE.md, review sheet`; push.

---

## Dependencies & execution order

- Phase 1 → Phase 2 (blocks everything) → US1 → US2. US3 and US4 depend only on Phase 2 and can run beside US1/US2 (different files, except `app.js`, which US1, US2 and US4 all touch: do those in order).
- Within Phase 2: T002-T007 (tests, parallel) → T008 → T009 → T010 → T011 (build) → T012/T013/T014 → T015.

## Parallel examples

- Phase 2 tests: T002, T003, T004, T005, T006, T007 together (separate files; T002 and T005 share a file, so write them in one pass).
- T013 and T014 beside T012.
- US3's T030-T031 beside US1 (scenario-link files only).
- T021/T022 beside T017-T020.

## Implementation strategy

- **MVP**: Phases 1-3 (dates in the engine and API, the date field, the split year shown). The years field follows the date but can't yet be typed into as a decimal.
- Then US2 (two-way sync), US3 (links) and US4 (Optimize), each committed and tested on its own.
