---

description: "Task list for #120: Roth IRA contributions from a job's pay in working years"
---

# Tasks: Roth IRA contributions from a job's pay in working years

**Input**: Design documents from `specs/005-roth-contributions/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Required. Constitution III says new behaviour ships with tests, and FR-008/SC-001 need unchanged-result checks.

**Organization**:
- **Phase 2** adds Core's types and the timeline's limits. Nothing reads them yet, so results can't change.
- **US1** is the engine step and the Scenario runner.
- **US2** is the Optimizer.
- **US3** is the Strategy Lab and Model Info.
- **Phase 6** happens only if the lab's bar fails, and starts with the owner.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 (working years put money in Roth), US2 (the Optimizer counts it), US3 (the Strategy Lab measures the rule)
- Paths are from the repo root (`C:\src\MonteCarlo-120-roth-contributions`)

---

## Phase 1: Setup (baselines)

**Purpose**: capture today's results and timing before any code changes (SC-001, SC-005).

- [X] T001 Write a throwaway test, `MonteCarloSimulation.Core.Tests/Baseline120.cs`, which is never committed. It saves to the session scratchpad as JSON, using the Web's serializer options:
  - seeded engine outputs (`MonteCarloEngine.Run(parameters, new Random(seed))`, every `RunYearDetail`) for the runner's default `RunRequest`, the `LeanRunTests` households, and the same households with #118's job;
  - the Optimal page's default `SpendOptimum`, with and without a job.
- [X] T002 [P] Time the Optimal page's default request with and without a $12,000/month job lasting 4 years (Release, 3 runs each). Record the durations in the scratchpad as `baseline120-timing.txt`.

---

## Phase 2: Foundational (Core types and limits)

**Purpose**: the rule's switch, the 2026 figures and the per-year limits. Nothing reads them yet.

- [X] T003 [P] Create `MonteCarloSimulation.Core/RothContributionRule.cs`: the public enum `RothContributionRule { MostAllowed, None }`, with a comment that it isn't a user input (the Strategy Lab's comparison sets `None`).
- [X] T004 [P] Create `MonteCarloSimulation.Core/RothIraLimits.cs` with the 2026 figures from IRS Notice 2025-67 (research R1):
  - limit 7,500 and catch-up 1,100 a person;
  - phase-out 153,000-168,000 single and 242,000-252,000 married filing jointly;
  - a `PhaseOut(FilingStatus)` accessor and `People(FilingStatus)` (1 or 2).
- [X] T005 Add `public RothContributionRule RothContributions { get; set; } = RothContributionRule.MostAllowed;` to `MonteCarloSimulation.Core/SimulationParameters.cs`, with a comment like `ConversionTaxFunding`'s: not a user input, and never set by `/api/run` or `/api/optimal`.
- [X] T006 [P] Copy `RothContributions` in `MonteCarloSimulation.Optimizer/ParametersCopy.cs` and in `Scenario.Copy` (`MonteCarloSimulation.StrategyLab/Scenario.cs`). Give the copier tests in `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs` and `MonteCarloSimulation.StrategyLab.Tests/StrategyLabTests.cs` a case for the new enum type.
- [X] T007 Add `Accounts.ContributeToRoth(double amount)` to `MonteCarloSimulation.Core/Accounts.cs` (Roth and RothBasis both rise by it), with a comment that contributions are basis, reachable at any age.
- [X] T008 Add `RothContributionLimit`, `RothPhaseOutLow` and `RothPhaseOutHigh` (default 0) to `RetirementYear` in `MonteCarloSimulation.Core/RetirementTimeline.cs`. `Build` sets them only for years with `WageIncome > 0`:
  - `limit = People × (7,500 + (CalendarYear − Birthdate.Year ≥ 50 ? 1,100 : 0)) × InflationFactor`;
  - the phase-out ends × `InflationFactor`.
- [X] T009 [P] Add to `MonteCarloSimulation.Core.Tests/RetirementTimelineTests.cs`:
  - the limit for single and married;
  - 49 against 50 by the calendar year;
  - inflation in a later year;
  - 0 in years without wages, and with no job at all.
- [X] T010 Add `RothContribution` and `RothContributionFromBrokerage` (doubles) to `MonteCarloSimulation.Core/RunYearDetail.cs`, with comments from [contracts/run-year.md](contracts/run-year.md). Nothing sets them yet. Run the Core tests: everything passes and results are unchanged.

**Checkpoint**: the types and limits exist, and every result is unchanged.

---

## Phase 3: User Story 1 - Working years put money in Roth (Priority: P1) 🎯 MVP

**Goal**: each year with wages contributes the most allowed, from the surplus first and then a Brokerage sale, and the runner shows it.

**Independent Test**: [quickstart.md](quickstart.md) §4. Also, without a job, the engine outputs equal the T001 baselines.

### Tests for User Story 1 ⚠️ write first, see them fail

- [X] T011 [P] [US1] Create `MonteCarloSimulation.Core.Tests/RothContributionTests.cs`: component tests of `RothContributionYear.Contribute` with exact values:
  - a surplus larger than the limit gives the full limit from the surplus, with no sale;
  - wages below the limit cap the contribution at the wages;
  - married gives two IRAs' worth, capped at the wages;
  - 50+ adds the catch-up;
  - inside the phase-out, the limit is reduced linearly; at or above the high end, nothing;
  - a conversion's amount isn't in the phase-out income;
  - no surplus means a grossed-up Brokerage sale: Brokerage falls by the contribution plus the sale's gains tax, `SaleGains = Sale × gain fraction`, and Roth and RothBasis rise by the contribution;
  - an empty Brokerage gives only the surplus part;
  - a partial working year gets the annual limit, capped at its wages.
- [X] T012 [P] [US1] Engine tests in `MonteCarloSimulation.Core.Tests/EmploymentTests.cs` (deterministic, `StdDev = 0`):
  - a job with a surplus contributes every working year and none after;
  - `RothContributions = None` saves everything to Brokerage exactly as before this feature;
  - a year that fails contributes nothing;
  - `RothContribution` and `RothContributionFromBrokerage` are reported, and `BrokerageWithdrawal` includes the sale.
- [X] T013 [P] [US1] Extend `MonteCarloSimulation.Core.Tests/CashFlowTests.cs`: for a job household under every order and conversion-tax rule, every year's withdrawals − taxes = spending + IRMAA + `IncomeSurplusToBrokerage` + `RmdSurplusToBrokerage` + `RothContribution`. Include a case where the contribution needs a Brokerage sale. In every year, also assert that `RothContribution` is no more than the year's limit and its wages (SC-002).
- [X] T014 [P] [US1] Extend `MonteCarloSimulation.Core.Tests/LeanRunTests.cs`: a job household (with a surplus, and with one needing a Brokerage sale) matches between lean and full runs, outcome and every final balance, for each order, conversion target and funding rule.

### Implementation for User Story 1

- [X] T015 [US1] Create `MonteCarloSimulation.Core/RothContributionYear.cs`: `internal readonly record struct RothContributionYear(double Amount, double FromSurplus, double Sale, double SaleGains)` with `None` and `Contribute(accounts, year, taxYear, wages, surplus, ordinaryIncome, conversionAmount, realizedGains)`, as in [data-model.md](data-model.md) and research R3/R4. It doesn't allocate. The comments explain the MAGI it uses and why it's measured before the sale and the harvest.
- [X] T016 [US1] Wire the step into `RunSimulator.SimulateYear` in `MonteCarloSimulation.Core/RunSimulator.cs`, after `purchase.PayGainsTax` and before `GainHarvest.Apply`:
  - it runs only when `wage.Gross > 0`, `RothContributions == MostAllowed`, and the year hasn't failed (no shortfall, unpaid purchase or negative balance);
  - `realizedGains += SaleGains`;
  - the surplus deposits are reduced by `FromSurplus` in the order wage, Social Security, annuity, RMD;
  - without a contribution, the deposits are the same four calls as before.
  - Add the step to `YearStep`. In `Report`, add the sale to `BrokerageWithdrawal`, set the new fields, and report the surplus fields as deposited.
- [X] T017 [US1] Run T011-T014 until they pass. Compare the T001 baselines: every output without a job is identical. Run all Core tests. This also covers the Strategy Lab's main, funding and schedules numbers, since their households have no job and run the same engine (FR-008).
- [X] T018 [P] [US1] In `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `withdrawalBreakdown` adds a `runner.money.netRoth` part ("{amount} to Roth") to the net's uses when `rothContribution > 0.5`;
  - the Brokerage line gets a superscript footnote (`runner.note.rothContribution`, numbered with the cell's other notes) when `rothContributionFromBrokerage > 0.5`;
  - read both with `?? 0`.
- [X] T019 [P] [US1] Add `runner.money.netRoth` and `runner.note.rothContribution` to `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`, then run `node tools/i18n/review-sheet.mjs`.
- [X] T020 [P] [US1] In `MonteCarloSimulation.Web.Tests/RunEndpointTests.cs`, a run with a job returns `rothContribution` and `rothContributionFromBrokerage`. In `MonteCarloSimulation.Web.Tests/FreeRunViewTests.cs`, a Free visitor's run keeps them in every year (not tax detail).

**Checkpoint**: US1 works on the Scenario runner, and without a job results equal the baselines.

---

## Phase 4: User Story 2 - The Optimizer's spend counts the contributions (Priority: P2)

**Goal**: Find optimal and the runner's Optimize use the engine's contributions, at about the same speed.

**Independent Test**: the Optimal page with a job finds a spend that reflects contributions, within 10% of T002's time.

- [X] T021 [P] [US2] In `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`:
  - with a job, the optimum under `MostAllowed` differs from the same inputs under `None` (the engine's contributions reach the search);
  - without a job, the result equals the T001 baseline.
- [X] T022 [US2] Time the Optimal page's default request with the same job as T002 (Release, 3 runs). Record it beside T002's in the scratchpad. It must be within 10% (SC-005).

**Checkpoint**: the Optimizer reflects contributions at the same speed.

---

## Phase 5: User Story 3 - The Strategy Lab measures the rule (Priority: P3)

**Goal**: the lab compares contributing against saving to Brokerage on households with a job, and Model Info shows it.

**Independent Test**: [quickstart.md](quickstart.md) §3 and §5.

### Tests for User Story 3 ⚠️ write first, see them fail

- [X] T023 [P] [US3] In `MonteCarloSimulation.StrategyLab.Tests/StrategyLabTests.cs`:
  - the `contributions` set: 16 combinations, W2+C1+R0 first, every app pair with R0 and R1, unique codes;
  - `ScenarioGenerator.WithJob`: deterministic for a seed; leaves every other parameter of the household unchanged; the job lies inside the window, pays 3,000-20,000 a month and lasts 1-15 years;
  - `PathRunner` with R0 runs exactly like `RothContributions = None`;
  - `Analysis.CompareContributions` on fixed rows: the mean, the shares and `PassesBar` at the 0.5%/5% bar;
  - the publish merge changes only `contributions` in a sample summary JSON.

### Implementation for User Story 3

- [X] T024 [US3] In `MonteCarloSimulation.StrategyLab/Candidates.cs`:
  - give `Combination` `RothContributionRule? Contribution`, its code ending `+R0` (none) or `+R1` (most allowed);
  - add `R0`/`R1` and `Candidates.Contributions` (`contributions`, with its pro-rata code `W1+C1+R0`);
  - `SetNamed` knows it.
- [X] T025 [US3] In `MonteCarloSimulation.StrategyLab/PathRunner.cs`, set `_parameters.RothContributions` from the combination when it's given.
- [X] T026 [US3] Add `ScenarioGenerator.WithJob(Scenario, int seed)` to `MonteCarloSimulation.StrategyLab/Scenario.cs` (research R5): its own `Random`, monthly gross log-uniform 3,000-20,000, from `RetirementDate` for 1-15 years inside the window. For this set, `scenarios.csv` gets two more columns, `JobMonthly` (the gross monthly pay) and `JobYears` (its whole years). The other sets' `scenarios.csv` is unchanged.
- [X] T027 [US3] Add `ContributionComparison` (data-model.md) and `Summary.Contributions` (nullable, last, defaulting to null) to `MonteCarloSimulation.StrategyLab/Analysis.cs`, plus `Analysis.CompareContributions(rows)`, using the existing interval helper.
- [X] T028 [US3] In `MonteCarloSimulation.StrategyLab/Program.cs`:
  - the `contributions` set uses `WithJob` households and prints the comparison;
  - `--publish` is allowed with that set, and merges only `contributions` into the published `strategy-lab.json`, keeping everything else;
  - the main set's `--publish` keeps an existing `contributions` section;
  - update the header comment and CLAUDE.md's command list.
- [X] T029 [US3] Run T023 until it passes. Run `dotnet run -c Release --project MonteCarloSimulation.StrategyLab -- --set contributions --quick` and check that the output is sensible.
- [X] T030 [US3] Run the full set: `--set contributions` (1,000 households, 200 paths), recording its duration. Read `passesBar`.
  - **If true:** run `--set contributions --publish` and check that `git diff` of `strategy-lab.json` touches only `contributions`.
  - **If false:** STOP. Go to Phase 6.
- [X] T031 [P] [US3] In `MonteCarloSimulation.Web/wwwroot/model-info.js`, add the "Roth contributions while working" section after the funding comparison when `s.contributions` exists:
  - the lede;
  - stat tiles: mean change with its interval, share lowered past 0.5%, share raised;
  - the verdict, naming the app's rule.
- [X] T032 [P] [US3] Add the `info.contributions.*` keys to `en.json` and `es.json`, then run `node tools/i18n/review-sheet.mjs`.

**Checkpoint**: Model Info shows the lab's comparison, and the app's rule is the one it supports.

---

## Phase 6: Conditional - per-household choice (only if T030's bar fails)

**Not needed (2026-12-08)**: T030's bar passed (1.1% of households lowered by more than 0.5%, against 5%), so T033 and T034 were skipped.

**Purpose**: FR-006's fallback. ⚠️ **Stop first**: report the lab's numbers to the owner and wait for their go-ahead. Building it changes the app's speed and its search (research R7).

- [ ] T033 Report to the owner: the comparison, the households lowered, and what the fallback would cost (twice the candidates for households with a job, in `AutomaticStrategy` and `SpendingOptimizer.BestCandidate`, with a timing estimate). Wait.
- [ ] T034 Only on the owner's go-ahead: make the rule a per-household choice.
  - Add `None`/`MostAllowed` as a candidate dimension in `MonteCarloSimulation.Core/AutomaticStrategy.cs` and `MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`, for households with a job only.
  - Report the choice (`SimulationRunOutput`, `ClaimingAgeResult`).
  - Add tests, rerun the lab with the app's own pick, and update the spec, the plan and this list first.

---

## Phase 6b: The owner's follow-up - sell Brokerage only at 0% (spec Clarifications, after implementation)

The bar passed, but the owner asked to measure contributing from the surplus only, then selling Brokerage only while its gains are taxed at 0%, and chose the 0% sale.

- [X] T040 In `MonteCarloSimulation.Core/RothContributionRule.cs`, the rules become `ZeroRateSale` (the app's, first), `None`, `AnySale` (the old `MostAllowed`) and `SurplusOnly`; `SimulationParameters.RothContributions` defaults to `ZeroRateSale`. `RothContributionYear.Contribute` takes the rule: `SurplusOnly` never sells, and `ZeroRateSale` caps the sale's net at `TaxYear.ZeroRateGainRoom / gain fraction`.
- [X] T041 Tests: `RothContributionTests` (the 0% cap with and without gains already realized, no room left, `AnySale`'s grossed-up sale, `SurplusOnly`, `None`), `EmploymentTests` (the sale is exactly the contribution and adds no tax), `CashFlowTests` (the identity under `ZeroRateSale` and `AnySale`), `LeanRunTests` (job households under `AnySale` and `SurplusOnly`).
- [X] T042 The lab's contributions set runs R0 none, R1 any sale, R2 surplus only and R3 the 0% sale (32 combinations). `Analysis.ContributionsSummary`: R3 against R0, with R1 and R2 against R0 as `Alternatives`. `ContributionsSetTests` updated. Rerun and `--set contributions --publish`.
- [X] T043 Model Info's section names the app's rule and shows every rule measured; the year table's footnote says the sale paid no tax (`en.json`, `es.json`, review sheet). CLAUDE.md, README, plan, research and data model follow.

## Phase 7: Polish & cross-cutting

- [X] T035 [P] Update `CLAUDE.md`:
  - the simulation model: a Roth contributions bullet (the rule, the limits, the surplus then Brokerage, the MAGI used, skipped in failing years, the switch);
  - the year step order;
  - the lab's `contributions` set and its publish;
  - Model Info's new section;
  - `RunYearDetail`'s new fields;
  - the year table's net.
- [X] T036 [P] Add a sentence to `README.md`'s Employment paragraph: working years contribute to a Roth IRA, up to the yearly limit.
- [X] T037 Run `node tools/i18n/review-sheet.mjs`, `dotnet test MonteCarlo.sln -c Release`, and, from Git Bash, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. Everything passes.
- [X] T038 Do the [quickstart.md](quickstart.md) browser check with headless Chrome: the runner as Plus and Free, a job with and without a surplus, married, Spanish, Model Info. Fix what it finds.
- [X] T039 Mark the tasks done, commit by phase (`#120 <what changed>`, staging by path, never `Baseline120.cs`), and push.

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1** before everything: the baselines must come from unchanged code.
- **Phase 2** before every story.
- **US1** (Phase 3) before US2 and US3: both need the engine step.
- **US2 and US3** can run in parallel after US1.
- **Phase 6** only if T030 fails its bar, and only after the owner says go.
- **Phase 7** last.

### Within each story

- Tests first, and see them fail.
- The Core step (T015) before the wiring (T016), and the wiring before the baseline compare (T017).
- In US3: Candidates, PathRunner and the generator before Analysis and Program; the full run before publishing and the page.

### Parallel opportunities

- T003, T004 and T006.
- T009 beside T010.
- T011-T014 (different test files).
- T018-T020 after T017.
- T021 with T023.
- T031 with T032.
- T035 with T036.

## Parallel Example: User Story 1

```text
T011 RothContributionTests.cs   T012 EmploymentTests.cs   T013 CashFlowTests.cs   T014 LeanRunTests.cs
then T015 -> T016 -> T017, then T018 app.js | T019 i18n | T020 Web tests
```

## Implementation Strategy

### MVP first (User Story 1)

Phases 1-3 give the engine step and the runner's display. Without a job, results stay identical.

### Incremental delivery

1. US1: the engine and the runner.
2. US2: the Optimizer's timing confirmed.
3. US3: the lab's measurement and Model Info, then publish.
4. The conditional Phase 6 only if the bar fails.

## Notes

- Never change results without a job: compare to the T001 baselines at T017 and T021.
- Commit after each phase as `#120 <what changed>`, staging by path.
- `docs/` stays local, except `docs/i18n-review.csv`.
