---

description: "Task list for #118: an Employment tab, a W-2 job's pay as income"
---

# Tasks: An Employment tab, a W-2 job's pay as income

**Input**: Design documents from `specs/004-employment/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Required. Constitution III says new behaviour ships with tests, and FR-012/SC-001 need unchanged-result checks.

**Organization**:
- **Phase 2** adds Core's types, payroll tax and the timeline fields. Nothing reads them yet, so results can't change.
- **US1** is the engine step and the Scenario runner.
- **US2** is the Optimizer: the start-age rule and the Optimal page.
- **US3** is shared links and Gordon.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 (a runner run counts the job), US2 (the Optimizer counts the job), US3 (links and Gordon)
- Paths are from the repo root (`C:\src\MonteCarlo-118-employment`)

---

## Phase 1: Setup (baselines)

**Purpose**: capture today's results and timing before any code changes (SC-001, SC-005).

- [X] T001 Write a throwaway test that isn't committed. It saves the following to the session scratchpad as JSON, using the Web's serializer options:
  - seeded engine outputs: `MonteCarloEngine.Run(parameters, new Random(seed))`, every `RunYearDetail`, for the runner's default `RunRequest` and the `LeanRunTests` households, each pinned order and conversion target;
  - the Optimal page's default `SpendOptimum` as Plus, priced with `TestSpiaRates`' seed figures, as `baseline-*.json`.
- [X] T002 [P] Time the Optimal page's default request (Release, 3 runs) and record the durations in the scratchpad as `baseline-timing.txt`.
- [X] T003 [P] Confirm the 2026 Social Security wage base (184,500) and the additional Medicare thresholds against SSA and IRS figures. Record the sources in the scratchpad.

---

## Phase 2: Foundational (Core types, payroll tax, timeline fields)

**Purpose**: the job's data and its precomputed per-year figures, unused by the year loop until US1.

- [X] T004 [P] Add the public record `Employment(double MonthlyGross, DateOnly Start, DateOnly End)` in `MonteCarloSimulation.Core/Employment.cs`. Comment that `MonthlyGross` is in today's dollars and that the end date is the last day worked.
- [X] T005 [P] Add `PayrollTax.For(double wages, double inflationFactor, FilingStatus status)` in `MonteCarloSimulation.Core/PayrollTax.cs`, per research R3. It adds three parts:
  - 6.2% × min(wages, `SocialSecurityWageBase2026` × inflationFactor);
  - 1.45% × wages;
  - 0.9% × max(0, wages − 200,000 single / 250,000 married).
  The constants are named and commented with their sources (T003).
- [X] T006 Add `Employment? Employment` (default null) to `MonteCarloSimulation.Core/SimulationParameters.cs`. Copy it in `MonteCarloSimulation.Optimizer/ParametersCopy.cs` and `MonteCarloSimulation.StrategyLab/Scenario.cs` (`Scenario.Copy`). Add an `Employment?` test value in `ParametersCopy_CopiesEverySettableProperty` (`MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`) and `ScenarioCopy_CopiesEverySettableProperty` (`MonteCarloSimulation.StrategyLab.Tests/StrategyLabTests.cs`).
- [X] T007 Add `WageMonths`, `WageIncome` and `PayrollTax` to `RetirementYear` in `MonteCarloSimulation.Core/RetirementTimeline.cs`. `Build` fills them per research R2:
  - `SocialSecurityPayments(job.Start, start, min(stop, job.End.AddDays(1)))`;
  - × `MonthlyGross × inflationFactor`;
  - `PayrollTax.For(...)`.
  All are 0 without a job.
- [X] T008 [P] Write `MonteCarloSimulation.Core.Tests/PayrollTaxTests.cs` with exact values:
  - below the wage base;
  - above it (the cap);
  - with an inflation factor of 1.2 (the cap scales);
  - above 200,000 single and 250,000 married (the 0.9%, whose thresholds don't scale);
  - 0 wages gives 0.
- [X] T009 [P] Write `MonteCarloSimulation.Core.Tests/EmploymentTests.cs` for the timeline's paycheck counts:
  - a job from the plan start for 4 years;
  - a start before the plan start (only paychecks in the plan count);
  - an end date on a payday (it counts);
  - an end mid-year (partial year);
  - an end after the plan ends;
  - a start day of 31 (month-end handling, as Social Security's);
  - `WageIncome` scales with `InflationFactor`.

**Checkpoint**: everything builds. All existing tests still pass, because the year loop doesn't read the new fields yet.

---

## Phase 3: User Story 1 - A Scenario runner run counts a job's pay (Priority: P1) 🎯 MVP

**Goal**: the engine pays, taxes and saves the job's pay, and the Scenario runner takes the job and shows it (FR-001 to FR-017, FR-022, FR-025).

**Independent Test**: on the Scenario runner, enter a job and run. Working years show wages, payroll tax and the surplus saved. Without a job, nothing changes.

### Tests for User Story 1 ⚠️ write first, see them fail

- [X] T010 [P] [US1] In `MonteCarloSimulation.Core.Tests/CashFlowTests.cs`, add households with a job: one paid more than its spending, one paid less, one ending mid-plan, single and married. Every non-failure year must satisfy: income (wages included) − (ordinary tax + capital gains tax + payroll tax) = spending + IRMAA + `IncomeSurplusToBrokerage` + `RmdSurplusToBrokerage`.
- [X] T011 [P] [US1] In `MonteCarloSimulation.Core.Tests/ComponentTests.cs`, extend `EveryYear_OrdinaryTaxSources_SumToOrdinaryTax` with `WageTax`, and add a household with a job.
- [X] T012 [P] [US1] In `MonteCarloSimulation.Core.Tests/LeanRunTests.cs`, add a `WithJob` household (a job that overlaps Social Security and an annuity), so lean and full runs agree for every order, target and funding rule.
- [X] T013 [P] [US1] Add a deterministic engine test (`StdDev = 0`) in `MonteCarloSimulation.Core.Tests/EmploymentTests.cs`:
  - a working year with pay above spending draws nothing from the accounts and deposits the exact surplus into Brokerage, with its basis rising by the same amount;
  - Roth conversions in a working year are smaller than without the job;
  - `Magi` includes the wages;
  - `RunSummary.LifetimeTaxesPaid` includes payroll tax.
- [X] T014 [P] [US1] In `MonteCarloSimulation.Web.Tests/RunEndpointTests.cs`:
  - every validation case in `contracts/employment-request.md`, with the keys and messages;
  - 0 pay with bad dates is accepted (no job);
  - `parameters.employment` is echoed;
  - the years carry `wageIncome`, `wageMonths`, `wageTax` and `payrollTax`;
  - a Free visitor is not refused.
- [X] T015 [P] [US1] In `MonteCarloSimulation.Web.Tests/FreeRunViewTests.cs`: `wageTax` is omitted from the teaser years and `payrollTax` kept, with bytes identical to the reference way.
- [X] T016 [P] [US1] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`:
  - six tabs on each page, with Employment between Other Income and Annuity;
  - the Employment panel's three fields;
  - no `data-requires` in it;
  - the "Plan start date" label key;
  - the money-arriving wording.
  Keep the regex attribute order the tests already use.

### Implementation for User Story 1

- [X] T017 [US1] Add `WageYear` (`Compute`, `None`) in `MonteCarloSimulation.Core/WageYear.cs`, per data-model.md.
- [X] T018 [US1] Add `baseIncome` (default 0) to `SocialSecurityYear.Compute` in `MonteCarloSimulation.Core/SocialSecurityYear.cs`. The tax is `IncrementalOrdinaryTax(baseIncome, taxable)` when the base is above 0, and otherwise `OrdinaryTax(taxable)` as today.
- [X] T019 [US1] In `MonteCarloSimulation.Core/RunSimulator.cs`:
  - the wage step comes first in `SimulateYear` (`WageYear.Compute` when `year.WageIncome > 0`, else `None`);
  - Social Security gets `wage.Need` and `wage.Gross`;
  - the annuity's base, the RMD's base and `baseOrdinaryIncome` add `wage.Gross`;
  - `DepositBrokerageCash(wage.Surplus)`;
  - `YearStep.Wage`;
  - `Report` sets `WageIncome`, `WageMonths`, `WageTax` and `PayrollTax`, adds `wage.Surplus` to `IncomeSurplusToBrokerage`, and adds wages to the blended rate's gross.
- [X] T020 [US1] Add the four fields to `MonteCarloSimulation.Core/RunYearDetail.cs`, updating the who-paid comment. Add `PayrollTax` to `LifetimeTaxesPaid` in `MonteCarloSimulation.Core/RunSummary.cs`.
- [X] T021 [US1] Compare the T001 baselines: every engine output without a job is identical. Run the Core tests.
- [X] T022 [P] [US1] Add `MonteCarloSimulation.Web/EmploymentRequest.cs`:
  - the properties, `Validate(planStart, years, planValid, errors)` per the contract, and `ToEmployment()` (null for 0 pay);
  - wire it into `RunRequest` (the property, `Validate`, `ToParameters`, the echo) and `OptimalRequest` (the property, `Validate`, `ToInputs`' template);
  - add `EmploymentRequest.cs` to the i18n test's server-message file list in `tools/i18n/i18n.test.mjs`, and add the `server.*` and `field.employment.*` keys.
- [X] T023 [P] [US1] Add `WageTax` to `FreeRunView.TaxDetailFields` in `MonteCarloSimulation.Web/FreeRunView.cs`.
- [X] T024 [US1] Change the wording:
  - `index.html`/`optimal.html`: `form.retireOn` label "Plan start date", `runner.retireOnTitle`, `runner.yearsTitle`, and the annuity purchase-date tooltips;
  - `form.arrivalYears` "Years after the plan starts";
  - `MoneyArrivalRequest.cs`' message and `AnnuityRequest.cs`' purchase-date message, with their `server.*` templates;
  - the pinned strings in `RunEndpointTests.cs`, `OptimalEndpointTests.cs` and `TierAccessTests.cs`;
  - the Spanish for each.
- [X] T025 [US1] Add the Employment tab to `index.html` and `optimal.html`, between Other Income and Annuity:
  - the tab button `tab-employment` and panel `panel-employment` (`tab-panel field-grid one-column`);
  - `employmentMonthlyGross` (`money-input`, value 0, `data-size-as="10,000"`), `employmentStartDate` and `employmentEndDate`;
  - the hint `form.employment.hint`;
  - on the runner, a hidden `#employment-ss-note` (`form.employment.earningsTest`);
  - on the Optimal page, `optimal.employment.agesNote`.
- [X] T026 [US1] In `MonteCarloSimulation.Web/wwwroot/inputs.js`, add the following and export them:
  - `initEmployment(form)`: the start follows `retirementDate` until edited; a custom validity message for an end date that is missing while pay > 0 (`inputs.employmentEndRequired`), and for an end not after the start;
  - `readEmployment(form)`: returns `{ monthlyGross, startDate, endDate }`, or null for 0;
  - `setEmployment(form, job)`: null resets to 0 and the plan start.
  Call `initEmployment` from `app.js` and `optimal.js` init.
- [X] T027 [US1] In `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `runRequest()` sends `employment`;
  - the earnings-test note toggles on the Social Security start date, the end date, the pay and the birthdate (FR-022);
  - `yearWithdrawals` adds `wageIncome`;
  - `withdrawalBreakdown` gets a Wages line;
  - `taxesBreakdown` gets a Payroll tax line, and the totals include it;
  - `ordinaryTaxSourcesNote` adds the wage part;
  - the net note names wage surplus;
  - `employmentLine` in More detail;
  - `applySimulatorHandoff` and `applyScenarioRequest` call `Inputs.setEmployment`.
- [X] T028 [P] [US1] In `MonteCarloSimulation.Web/wwwroot/run-story.js`, `yearShortfall` counts `wageIncome` among the income still received. `app.js`'s `stillReceivedText` gets a wages part (`runner.stillReceive.wages`). Extend `tools/run-story/run-story.test.mjs`.
- [X] T029 [US1] Add every new English key to `en.json` (or the HTML) and the Spanish to `es.json`. Run `node tools/i18n/review-sheet.mjs`.
- [X] T030 [US1] Run `dotnet test MonteCarlo.sln -c Release` and the Node tests, and fix what fails.

**Checkpoint**: US1 works on the Scenario runner. Without a job, results are identical to the baselines.

---

## Phase 4: User Story 2 - The Optimizer's spend counts the job (Priority: P2)

**Goal**: the Optimizer and Optimize Social Security use the job and weigh only the allowed start ages. The Optimal page shows the skipped ages, and the hand-off carries the job (FR-018, FR-019, FR-023, FR-024).

**Independent Test**: on the Optimal page, find optimal with and without a job. The spend is higher with one, the early ages show "Not weighed", and Run in Scenario runner carries the job.

### Tests for User Story 2 ⚠️ write first, see them fail

- [X] T031 [P] [US2] In `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`:
  - `AgesWeighed`:
    - no job: all of 62–70;
    - a job ending on the 64th birthday: 64–70;
    - a job ending at 69: 67–70;
    - a job ending at 75: 67–70.
  - With a job:
    - `ClaimingAges` holds only the weighed ages, and `NotWeighed` holds the rest;
    - `TotalSteps` equals the steps the listener hears;
    - the 82.5% spend is higher than the same plan without the job;
    - without a job, `NotWeighed` is empty and the result equals the T001 baseline.
  - `SocialSecurityOptimizer.BestClaim` with a job never picks a skipped age.
- [X] T032 [P] [US2] In `MonteCarloSimulation.Web.Tests/OptimalEndpointTests.cs` and `RunOptimizeEndpointTests.cs`:
  - the employment object is validated on `/api/optimal`;
  - the streamed `result` has `notWeighed` and `start.totalSteps` matches;
  - `/api/run/optimize` and `/api/run/optimize-social-security` use the runner's job;
  - the Free teaser still streams.

### Implementation for User Story 2

- [X] T033 [US2] In `MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`:
  - add `AgesWeighed(template)`;
  - use it in `Plan`, `TotalSteps`, `ArrivalSteps` and `ScreenPurchases` (the screening already reads `basePlan.Optimum.ClaimingAges`);
  - fill `NotWeighed` in `OptimumFor`.
  Add `NotWeighedAge` and `SpendOptimum.NotWeighed` (default empty) in `MonteCarloSimulation.Optimizer/OptimizationModels.cs`.
- [X] T034 [US2] Weigh `SpendingOptimizer.AgesWeighed(template)` in `MonteCarloSimulation.Optimizer/SocialSecurityOptimizer.cs`.
- [X] T035 [P] [US2] Make the first upper bound add `Σ year.WageIncome` in `MonteCarloSimulation.Optimizer/PathSimulator.cs` and `MonteCarloSimulation.StrategyLab/PathRunner.cs`.
- [X] T036 [P] [US2] Gross up the Brokerage sale on top of year 0's wages (research R8) in `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs` `AfterTaxAmounts`. Add a test that a working year 0 nets less from Brokerage.
- [X] T037 [US2] In `MonteCarloSimulation.Web/wwwroot/optimal.js`:
  - `readRequest` sends `employment`;
  - `renderClaimingTable` merges `notWeighed` rows by age, showing the age, start, benefit and total Social Security, then `optimal.table.notWeighed` across the spend, order and conversion columns;
  - `simulatorHandoff` adds `employment` when there's a job.
  Add the keys and the Spanish.
- [X] T038 [US2] Compare the Optimal default result with the T001 baseline: without a job it is identical, apart from the new empty `notWeighed`. Run the Optimizer and Web tests.

**Checkpoint**: US1 and US2 work. The Optimizer's recommendation reflects the job and never claims early while working.

---

## Phase 5: User Story 3 - Links and Gordon carry the job (Priority: P3)

**Goal**: shared links version 3 and Gordon's guided setup carry the job (FR-020, FR-021).

**Independent Test**: a shared link with a job reopens with it. Old links open with no job. Gordon fills the tab.

### Tests for User Story 3 ⚠️ write first, see them fail

- [X] T039 [P] [US3] In `tools/scenario-link/scenario-link.test.mjs`:
  - a link writes version 3, and a job round-trips, with pay of 0 writing no dates;
  - pin a version 3 link;
  - the pinned version 1 and 2 links still decode, with no `employment`;
  - `s=4.` decodes to null.
- [X] T040 [P] [US3] In `tools/gordon/gordon-script.test.mjs`:
  - the pinned conversation gains the job question, answered "no";
  - a new conversation answers with a pay and an end date, and checks the `setJobPay`/`setJobEnd` actions;
  - the example household asks nothing new.

### Implementation for User Story 3

- [X] T041 [US3] In `MonteCarloSimulation.Web/wwwroot/scenario-link.js`:
  - `VERSION = '3'`;
  - encode the job after the annuities;
  - `decode` accepts 1, 2 and 3 (`decodeV2` reused, then the job when it's version 3);
  - update the header comment.
- [X] T042 [US3] In `MonteCarloSimulation.Web/wwwroot/gordon-script.js`:
  - the steps `job` (parsing money or no) and `jobEnd` (`parseDate`), after the balances;
  - the plan-start question reworded (`gordon.ask.retirement`).
  In `MonteCarloSimulation.Web/wwwroot/gordon.js`, the page actions `setJobPay` and `setJobEnd`: the start date is the plan start, and the Employment tab is revealed. Add the keys and the Spanish.

**Checkpoint**: all three stories work.

---

## Phase 6: Polish & cross-cutting

- [X] T043 Run `node tools/i18n/review-sheet.mjs`. Then run `dotnet test MonteCarlo.sln -c Release` and, from Git Bash, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. Everything must pass.
- [X] T044 [P] Time the Optimal page's default request with and without a job (Release, 3 runs each), against T002. Record it for the PR (SC-005).
- [ ] T045 [P] Optional (skipped: the Strategy Lab's households have no job, and the no-job baseline compare was identical): run the Strategy Lab with `--quick` and confirm the summary's numbers equal the last published ones.
- [X] T046 Update `CLAUDE.md`:
  - "What this is";
  - the timeline (the plan start date, wages in year 0, replacing "no wages in the retirement year");
  - the simulation model (a wages bullet: paychecks, payroll tax, stacking first, surplus);
  - the result shape;
  - both pages' tab lists, the Optimizer's start-age rule and `notWeighed`;
  - the hand-off, shared links v3 and Gordon.
  Update `README.md`'s inputs list.
- [X] T047 Do the quickstart.md browser check with headless Chrome or the browser tools: Free and Plus, both pages, links, Gordon, Spanish. Fix what it finds.
- [X] T048 Mark the tasks done, commit by phase (`#118 <what changed>`, staging by path), and push.

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1** before everything: the baselines must come from unchanged code.
- **Phase 2** before every story: the types and the timeline fields.
- **US1** before US2 and US3: the engine step and `EmploymentRequest`, which both build on.
- **US2 and US3** are independent of each other once US1 is done.
- **Phase 6** last.

### Within each story

- Tests first, failing.
- Then Core, then the Web server code, then the pages, then the text.

### Parallel opportunities

- T002, T003; T004, T005; T008, T009.
- US1's test tasks T010–T016.
- T022 and T023.
- T035 and T036.
- US3's two test tasks.
- T044 and T045.

---

## Parallel Example: User Story 1

```text
Together: T010 (CashFlowTests), T011 (ComponentTests), T012 (LeanRunTests), T013 (EmploymentTests engine),
          T014 (RunEndpointTests), T015 (FreeRunViewTests), T016 (PagesTests)
Then: T017 → T018 → T019 → T020 → T021 (Core, in order)
Alongside the Core work: T022 (EmploymentRequest), T023 (FreeRunView)
```

---

## Implementation Strategy

### MVP first (User Story 1)

Phases 1–3 give a working Employment tab on the Scenario runner, with results unchanged without a job. Stop and check against the quickstart's runner steps.

### Incremental delivery

1. US1: the runner and the engine.
2. US2: the Optimizer and the Optimal page.
3. US3: links and Gordon.
4. Polish: docs, timing and the browser check.

All of this ships in one PR (#119).

## Notes

- Never change results without a job: compare to the T001 baselines after T021 and T038.
- Files are CRLF in the working copy; keep each file's BOM state, and give new `.cs` files none.
- Stage by explicit path. `docs/` stays local except `docs/i18n-review.csv`.
