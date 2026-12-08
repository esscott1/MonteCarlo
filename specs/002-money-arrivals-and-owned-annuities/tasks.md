---

description: "Task list for #114: money arriving later, several annuities, and planned annuity purchases"
---

# Tasks: Money arriving later, several annuities, and planned annuity purchases

**Input**: Design documents from `specs/002-money-arrivals-and-owned-annuities/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Required. The constitution (III) says new behaviour ships with tests, and FR-017 needs bit-identity checks.

**Organization**:
- **Phase 2** changes the model and request shapes for both lists, while the pages keep sending one row of each, so everything still builds and runs.
- **Each story** then adds its own rows, results and carriers.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on unfinished tasks)
- **[Story]**: US1 (money arriving), US2 (several owned annuities), US3 (links and Gordon), US4 (planned purchases, added 2026-12-08)
- Paths are from the repo root (`C:\src\MonteCarlo-114-money-arrivals`)

---

## Phase 1: Setup (baseline for bit-identity)

**Purpose**: capture today's numbers before any code changes (FR-017, SC-002).

- [X] T001 Write a throwaway console or test (not committed) that runs `MonteCarloEngine.Run` through the internal seeded overload, seeds 1–20, for the households in `MonteCarloSimulation.Core.Tests/CashFlowTests.cs` and `LeanRunTests.cs` and for the Scenario runner's default request (`RunRequest` defaults with $1,000,000 in year 10). Serialize each `SimulationRunOutput` to JSON with the Web's options, and save them under the session scratchpad as `baseline-engine/*.json`.
- [X] T002 [P] Run the Optimal default (`MonteCarloSimulation.StrategyLab` `OptimalDefaults`, or `SpendingOptimizer.Optimize` on the Optimal page's default `OptimalRequest.ToInputs` with `TestSpiaRates` seed figures), save its `SpendOptimum` JSON as `baseline-optimal.json` in the scratchpad, and time the request (Release).
- [X] T003 [P] Run `dotnet run -c Release --project MonteCarloSimulation.StrategyLab -- --quick` and copy its `summary.json` to the scratchpad as `baseline-lab-summary.json`.

---

## Phase 2: Foundational (the lists, with one row each)

**Purpose**: replace the single values with lists everywhere. Nothing changes for the visitor yet.

**⚠️ CRITICAL**: no story work starts until T018's bit-identity check passes.

**Core**
- [X] T004 Create `MonteCarloSimulation.Core/MoneyArrival.cs`:
  - the public `sealed record MoneyArrival(double Amount, int Year, MoneyKind Kind)` and the public enum `MoneyKind { AfterTax, TaxDeferred }`;
  - `public static int LastYear(DateOnly retirementDate, int years)`, which returns `end.Year − retirementDate.Year`, minus 1 when `end = retirementDate.AddYears(years)` is January 1 (research R3).
- [X] T005 In `MonteCarloSimulation.Core/SimulationParameters.cs`, replace `NewMoney`/`YearNewMoney` with `IReadOnlyList<MoneyArrival> MoneyArrivals { get; set; } = []` and `Annuity? Annuity` with `IReadOnlyList<Annuity> Annuities { get; set; } = []`. Update the doc comments.
- [X] T006 [P] Add `public void DepositTaxable(double amount) => Taxable += amount;` to `MonteCarloSimulation.Core/Accounts.cs`. It adds no basis.
- [X] T007 Update `MonteCarloSimulation.Core/RetirementTimeline.cs`:
  - `RetirementYear` gains `double[] AnnuityIncomeEach`, `double ArrivalAfterTax` and `double ArrivalTaxDeferred`.
  - `Build` calls `AnnuityYearIncome` per annuity:
    - `AnnuityIncome`/`AnnuityTaxable` start at 0 and add each annuity in list order;
    - `AnnuityPayments` is the largest count;
    - `AnnuityIncomeEach` holds each annuity's income.
  - `Build` sums the arrivals whose `Year == years.Count` into the two arrival fields by `Kind`.
- [X] T008 Update `MonteCarloSimulation.Core/RunSimulator.cs`:
  - the annuity gate becomes `year.AnnuityIncome > 0`;
  - replace `if (year.Index == parameters.YearNewMoney) accounts.DepositBrokerageCash(parameters.NewMoney);` with `accounts.DepositBrokerageCash(year.ArrivalAfterTax); accounts.DepositTaxable(year.ArrivalTaxDeferred);` in the same place;
  - in `Report`, set the new `RunYearDetail` fields from the `RetirementYear`.
- [X] T009 [P] Add `MoneyArrivedAfterTax`, `MoneyArrivedTaxDeferred` (double) and `AnnuityIncomeEach` (`IReadOnlyList<double>`) to `MonteCarloSimulation.Core/RunYearDetail.cs`. Update the `AnnuityPayments` comment to "the most payments any one annuity makes this year". None of the three fields is tax detail, so they stay out of `MonteCarloSimulation.Web/FreeRunView.cs`'s `TaxDetailFields`.

**Optimizer and Strategy Lab**
- [X] T010 [P] In `MonteCarloSimulation.Optimizer/`:
  - `ParametersCopy.cs` copies `MoneyArrivals` and `Annuities` (new list instances);
  - in `AnnuityPurchase.cs`, "the template owns an annuity" becomes `template.Annuities.Count > 0`, and `Apply` sets `bought.Annuities = [annuity]`;
  - `PathSimulator.cs`'s upper bound sums `Math.Max(0, a.Amount)` over every arrival;
  - update the doc comments in `OptimizationModels.cs`.
- [X] T011 [P] In `MonteCarloSimulation.StrategyLab/`:
  - `Scenario.Copy` copies both lists;
  - `ScenarioGenerator.One`/`PageDefault`, `OptimalDefaults` and `PathRunner`'s upper bound use one `MoneyArrival(amount, year, AfterTax)`, kept even at amount 0 so `LabCsv` always has a row to read (a zero deposit changes nothing);
  - `LabCsv` and `Analysis` read amount and year from `MoneyArrivals[0]`.

**Web**
- [X] T012 Create `MonteCarloSimulation.Web/MoneyArrivalRequest.cs`:
  - `{ Amount, Years, Kind }`, where `Kind` is `"afterTax"` or `"taxDeferred"`;
  - `Validate(int index, DateOnly retirementDate, int years, errors)`, giving errors keyed `moneyArrivals[i].amount` ("≥ 0"), `moneyArrivals[i].years` ("0 ≤ years ≤ `MoneyArrival.LastYear(retirementDate, years)`") and `moneyArrivals[i].kind`;
  - `ToMoneyArrival()`.
- [X] T013 Create `MonteCarloSimulation.Web/AnnuityRequest.cs` with `{ MonthlyAmount, Investment, Type, StartDate, TaxDeferred, Cola }`:
  - move today's `RunRequest.ValidateAnnuity` rules into it, keyed `annuities[i].<field>`: monthly "> 0", investment "≥ 0", type `"spia"` or `"dia"`, and a DIA's start on or after `EarliestDiaStart(today)`;
  - add `ToAnnuity(DateOnly retirementDate)`, which maps a row as `RunRequest.ToAnnuity` does today.
- [X] T014 Update `MonteCarloSimulation.Web/RunRequest.cs` and `OptimalRequest.cs`:
  - remove `NewMoney`/`YearNewMoney`, and from `RunRequest` also `IncludeAnnuity` and the `Annuity*` fields;
  - add `MoneyArrivals` (both) and `Annuities` (`RunRequest`), each "0–3", with more than 3 a 400 on `moneyArrivals`/`annuities`;
  - validate each row;
  - `ToParameters`/`ToInputs` map the lists;
  - in `ToOptimizerInputs`, `Purchase = Annuities.Count > 0 ? null : purchase`.
- [X] T015 Update `MonteCarloSimulation.Web/FreeTier.cs`:
  - `IPlanInputs` exposes `MoneyArrivals` in place of `NewMoney`;
  - `LockedInputs` refuses any arrival with `Amount != 0` without `inheritance` (key `moneyArrivals[i].amount`, message unchanged);
  - `LockedAnnuity` refuses non-empty `Annuities` without `annuity` (key `annuities`) and any row's `Cola` without `annuity-cola` (key `annuities[i].cola`).
  
  Check that `Program.cs`'s `/api/run/optimize` comment and its purchase check use `Annuities.Count > 0`.
- [X] T016 Make the pages send the new shapes from today's single fields, so the site works between phases:
  - in `MonteCarloSimulation.Web/wwwroot/app.js` (`runRequest`, `annuityRequest`), `optimal.js` (`readRequest`) and `inputs.js`, send `moneyArrivals: [{ amount: newMoney, years: yearNewMoney, kind: 'afterTax' }]` and `annuities: includeAnnuity ? [row] : []`;
  - `annuityLine` and the inheritance summary line read `parameters.annuities[0]` and `parameters.moneyArrivals[0]`;
  - the hand-off and `applyScenarioRequest` map to and from the lists;
  - `gordon.js` reads and writes through the lists.

**Tests and bit-identity**
- [X] T017 Update every test that builds `SimulationParameters` or a request with the old fields: Core tests (`CashFlowTests`, `LeanRunTests`, `ConversionCeilingTests`, `MonteCarloEngineTests`, `AnnuityTests`, `ComponentTests`, `MedicareIrmaaTests`), `OptimizerTests`, `StrategyLabTests`, and the Web tests (`RunEndpointTests`, `OptimalEndpointTests`, `RunOptimizeEndpointTests`, `TierAccessTests`, and `FreeRunViewTests`, which must still give identical bytes with the new fields).
  - Add list cases to `ParametersCopy_CopiesEverySettableProperty` and `ScenarioCopy_CopiesEverySettableProperty`, comparing the lists by sequence.
  - Then `dotnet test MonteCarlo.sln` must pass.
- [X] T018 Bit-identity check: rerun T001–T003's captures on this branch and compare them with the baselines.
  - Engine JSON must be byte-identical apart from the three new `RunYearDetail` properties: strip `moneyArrivedAfterTax`, `moneyArrivedTaxDeferred` and `annuityIncomeEach` before comparing, and rename `parameters.newMoney/yearNewMoney/annuity` to the lists.
  - The Optimal result and the Lab `summary.json` numbers must match exactly.
  - Stop and investigate any difference.

**Checkpoint**: the model holds lists and nothing visible has changed. Stories can start.

---

## Phase 3: User Story 1 - Money that arrives later, of either kind (Priority: P1) 🎯 MVP

**Goal**: up to 3 money-arriving rows, of either kind, on both pages. The runs deposit them, and the results show them.

**Independent Test**: on the Scenario runner, an after-tax row and a Tax Deferred row in different years land in their years and accounts. The defaults match today. A row past the horizon is refused.

### Tests for User Story 1

- [X] T019 [P] [US1] Create `MonteCarloSimulation.Core.Tests/MoneyArrivalTests.cs`:
  - `LastYear` equals `RetirementTimeline.Build(p).Count − 1` for a January 1 retirement and a mid-year one;
  - a Tax Deferred arrival of X raises `Taxable` by exactly X at the end of its year and leaves both bases unchanged (SC-004);
  - two after-tax arrivals in one year deposit their sum;
  - a Tax Deferred arrival before 59½ isn't withdrawn until eligible, and counts in the next year's RMD;
  - `RunYearDetail.MoneyArrivedAfterTax`/`MoneyArrivedTaxDeferred` report them.
- [X] T020 [P] [US1] Extend `MonteCarloSimulation.Core.Tests/CashFlowTests.cs` and `LeanRunTests.cs` with a household that has a Tax Deferred arrival and a second after-tax arrival. The cash-flow identity (SC-005) and lean/full equality must still hold.
- [X] T021 [P] [US1] In `MonteCarloSimulation.Web.Tests/RunEndpointTests.cs` and `OptimalEndpointTests.cs`, add cases:
  - 4 arrivals is a 400 on `moneyArrivals`;
  - a negative amount, `years` above `LastYear`, and an unknown kind are each 400s on their row key;
  - `parameters.moneyArrivals` is echoed;
  - the year JSON has the new fields.
- [X] T022 [P] [US1] In `MonteCarloSimulation.Web.Tests/TierAccessTests.cs`: a Free visitor's non-zero arrival in row 2 is a 403 on `moneyArrivals[1].amount`, and a Plus visitor's three arrivals run.

### Implementation for User Story 1

- [X] T023 [US1] Replace the Inheritance box in `MonteCarloSimulation.Web/wwwroot/index.html` and `optimal.html` with a "Money arriving" fieldset (`data-i18n` keys `form.moneyArriving*`, Plus badge `data-feature="inheritance"`). It holds:
  - one static first row, with amount `value="1,000,000"`, `data-requires="inheritance"` and `data-free-value="0"`; years `value=10`, `min=0`, labelled "Years after retiring"; and a kind select (After-tax/Tax Deferred, `data-requires="inheritance"`, free value `afterTax`);
  - a `<template>` for added rows;
  - an **Add** button (`data-requires="inheritance"`, `data-locked="hide"`) and a per-row **Remove**.
  
  Keep the field-grid layout that `PagesTests` pins (the box stays second in Other Income).
- [X] T024 [US1] Add `initMoneyArrivals(form)`, `readMoneyArrivals(form)` and `setMoneyArrivals(form, rows)` to `MonteCarloSimulation.Web/wwwroot/inputs.js`:
  - add and remove rows, with up to 3;
  - each row's years `max` uses the same rule as `MoneyArrival.LastYear`, and is reset on every row when a row is added and on `input`/`change` of the Horizon and Retire On fields;
  - in `MonteCarloSimulation.Web/wwwroot/i18n.js`, `I18n.fieldName` handles indexed keys: it strips `[i]`, translates the base (`field.moneyArrivals.amount`, `field.annuities.startDate`, …) and appends the row ("money arriving 2", "Annuity 2"; new `field.row.*` keys). Add a case to `tools/i18n/i18n.test.mjs` so every indexed server key has a template (FR-015);
  - `Paywall.decorate` runs on new rows;
  - the money formatting is reused.
  
  Wire them into `app.js` and `optimal.js` in place of T016's single-row mapping.
- [X] T025 [US1] Results in `MonteCarloSimulation.Web/wwwroot/app.js`:
  - the year table notes `moneyArrivedAfterTax` ("into Brokerage") and `moneyArrivedTaxDeferred` ("into Tax Deferred") in their year;
  - the summary lists every arrival from `parameters.moneyArrivals` whether or not runs fail (FR-009), replacing the failed-runs-only `runner.inheritance` line.
- [X] T026 [US1] Hand-off **version 3** for arrivals (contracts/handoff-v3.md):
  - `optimal.js`'s `simulatorHandoff` writes `version: 3` and `moneyArrivals`;
  - `app.js`'s `readSimulatorHandoff` accepts 2 and 3, mapping version 2's `newMoney`/`yearNewMoney` to one after-tax row when non-zero;
  - `applySimulatorHandoff` and `applyOptimized` call `Inputs.setMoneyArrivals`.
- [X] T027 [US1] Fix the wording to "years after retiring" in `index.html` (`runner.whenYears`), `en.json` and `es.json`.
  - Add every new key (labels, Add/Remove, kind names, the year-table notes, the summary lines, `field.moneyArrivals*` names for server messages) to `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`.
  - Run `node tools/i18n/review-sheet.mjs`.
- [X] T028 [US1] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, update:
  - `OptimalPage_InputsAreTabbed…`, `ScenarioRunner_InputsAreTabbed…` and `OtherIncome_PutsTheStandardDeductionInATaxesBoxUnderInheritance` for the new fieldset and field names;
  - `FreeValues_AreWhatThePagesLockTheInputsAt` for the amount's 0 and the kind's afterTax;
  - `EnabledBadges_HaveSpotsThatStayVisible` for the inheritance badge.

**Checkpoint**: User Story 1 works on its own (quickstart steps 1–3 and 6).

---

## Phase 4: User Story 2 - Several owned annuities (Priority: P2)

**Goal**: up to 3 owned annuities on the Scenario runner, each on its own terms, shown as "Annuity 1/2/3" in the results.

**Independent Test**: a pre-tax SPIA and an after-tax DIA starting later each pay and are taxed on their own terms. One annuity matches today exactly.

### Tests for User Story 2

- [X] T029 [P] [US2] Extend `MonteCarloSimulation.Core.Tests/AnnuityTests.cs`:
  - two annuities with different start dates and bases: the timeline's `AnnuityIncome`/`AnnuityTaxable` equal the sum of each one's `AnnuityYearIncome`, `AnnuityIncomeEach` holds each, and the DIA is 0 before its date;
  - an engine run taxes the pair stacked on Social Security, and `AnnuityTax` covers both.
- [X] T030 [P] [US2] Extend `ComponentTests.EveryYear_OrdinaryTaxSources_SumToOrdinaryTax` and `CashFlowTests` with two annuities, and `LeanRunTests` with a household holding two annuities.
- [X] T031 [P] [US2] In `MonteCarloSimulation.Web.Tests/TierAccessTests.cs` (annuity group) and `RunEndpointTests.cs`:
  - 4 annuities is a 400;
  - a second row's DIA start within two years is a 400 on `annuities[1].startDate`;
  - Free with any annuity is a 403 on `annuities`;
  - Free with a COLA is a 403 on `annuities[i].cola`;
  - Plus runs two annuities and `parameters.annuities` echoes both;
  - `RunOptimizeEndpointTests.AScenarioThatOwnsAnAnnuity_WeighsNoPurchase` passes with a two-item list.

### Implementation for User Story 2

- [X] T032 [US2] Turn the Annuity tab in `MonteCarloSimulation.Web/wwwroot/index.html` into rows. A `<template>` holds today's fields, with ids and names suffixed by row: Return, Investment, the SPIA rate box, SPIA/DIA with its start date, tax-deferred, COLA with its badge, and the footnotes. An **Add annuity** button (`data-requires="annuity"`, Plus badge, locked for Free) and a per-row **Remove** replace the Include checkbox. Each row is headed "Annuity 1/2/3".
- [X] T033 [US2] Make the annuity code in `MonteCarloSimulation.Web/wwwroot/app.js` work per row:
  - `initAnnuity` (each DIA's start `min`/default of two years out), `initAnnuityCola`/`setColaPriced` (per-row `data-priced`), `initAnnuityRate`/`renderAnnuityRate` (per-row rate and **Use this rate**), and `initFormFootnotes` for added rows;
  - `annuityRequest` returns the list;
  - `applyHandoffAnnuity` fills row 1 from a hand-off or Optimize decision (clearing the other rows).
- [X] T034 [US2] Results in `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `withdrawalBreakdown` shows one line per annuity from `annuityIncomeEach`, labelled "Annuity 1/2/3", or plain "Annuity" when there's one (FR-008);
  - `annuityFootnote` is computed per annuity from `parameters.annuities`;
  - `annuityLine` lists each annuity in the summary;
  - the who-paid note and `stillReceivedText` use the sum.
- [X] T035 [US2] Add the i18n keys for the rows, the numbered labels and the per-row errors (`field.annuities*`) to `en.json` and `es.json`, then run `node tools/i18n/review-sheet.mjs`.
- [X] T036 [US2] Update `MonteCarloSimulation.Web.Tests/PagesTests.cs`:
  - `ScenarioRunner_AnnuityTab_HasItsDefaultsAndNotes` for the template and the Add button;
  - `FreeValues…` for **Add annuity** locked and the COLA free value false;
  - `EnabledBadges…` for the annuity and COLA badges;
  - `ScenarioRunner_PricesTheCola_AsCoreDoes` stays.

**Checkpoint**: User Stories 1 and 2 both work (quickstart step 4).

---

## Phase 5: User Story 3 - Links and Gordon carry the new inputs (Priority: P3)

**Goal**: shared links version 2, with version 1 still decoding. Gordon fills row 1 and asks for years after retiring.

**Independent Test**: a link with 2 arrivals and 2 annuities round-trips. The pinned version-1 link opens as one row each. Gordon's conversation fills row 1.

### Tests for User Story 3

- [X] T037 [P] [US3] Extend `tools/scenario-link/scenario-link.test.mjs`:
  - version 2 round-trips 0–3 arrivals and 0–3 annuities;
  - a wrong count or a bad value decodes to `null`;
  - the pinned version-1 links (with and without an annuity) decode to the lists of contracts/scenario-link-v2.md;
  - a new pinned version-2 link;
  - `featuresNeeded` handles a non-zero arrival in any row, any annuity, and any COLA.
- [X] T038 [P] [US3] Extend `tools/gordon/gordon-script.test.mjs`: `setInheritance` fills row 1 as after-tax, the question asks for years after retiring, and Free visitors still aren't asked.

### Implementation for User Story 3

- [X] T039 [US3] Implement version 2 in `MonteCarloSimulation.Web/wwwroot/scenario-link.js` as specified in contracts/scenario-link-v2.md:
  - encode writes version 2;
  - decode reads 1 and 2;
  - update `featuresNeeded` for the lists.
- [X] T040 [US3] In `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `applyScenarioRequest` fills the rows through `Inputs.setMoneyArrivals` and the annuity rows, skipping locked inputs as today and moving a passed DIA date per row;
  - `sharedLinkDefaults` covers the lists.
  
  A past-horizon row fails form validation with its row named (the spec's Clarifications).
- [X] T041 [US3] In `MonteCarloSimulation.Web/wwwroot/gordon.js` and `gordon-script.js`:
  - `get()` reads row 1;
  - `setInheritance` sets row 1's amount and years, with kind afterTax;
  - `gordon.ask.inheritanceWhen` says "years after you retire" in `en.json` and `es.json`;
  - rerun the review sheet.

**Checkpoint**: all three stories work.

---

## Phase 6: Polish and cross-cutting

- [X] T042 Rerun T018's bit-identity comparison on the finished branch. Then time the Optimal default request against T002's; it must be no more than 5% slower (SC-006).
- [X] T043 [P] Update `CLAUDE.md`'s Architecture to describe the lists rather than the single values:
  - the `SimulationParameters` and `RunSimulator` paragraphs, and the inheritance, Annuity and RMD bullets;
  - `RunYearDetail`;
  - the Scenario runner's Other Income and Annuity tabs;
  - the shared links (version 2);
  - the hand-off (version 3);
  - Gordon;
  - the `FreeTier` rules.
- [X] T044 [P] Update `README.md`'s Free/Plus list for money arriving and several annuities.
- [X] T045 Run the full suite (`dotnet test MonteCarlo.sln -c Release`, and from Git Bash `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`). Then run `dotnet run -c Release --project MonteCarloSimulation.StrategyLab -- --quick` and confirm its numbers equal the baseline (no `--publish`).
- [X] T046 Browser check of quickstart.md steps 1–9 (Plus, Free and Spanish) with `dotnet run --project MonteCarloSimulation.Web`. Record anything that differs.

---

## Phase 7: User Story 4 - Plan an annuity purchase for a future date (Priority: P2, added 2026-12-08)

**Goal**: an annuity row in the Scenario runner can be bought on a purchase date, paid from Tax Deferred, Brokerage, Roth or a money-arriving row, and bought in part when the source runs short (spec FR-019 to FR-028; research R11 to R14).

**Independent Test**: quickstart step 10.

### Tests for User Story 4 (write first; they fail until T051-T055)

- [X] T047 [P] [US4] New `MonteCarloSimulation.Core.Tests/PlannedPurchaseTests.cs` (StdDev 0, so every market is the same). Each source:
  - **Tax Deferred**: in the purchase year Taxable falls by `price × (1 + rate × FractionAfter)`, no tax is due on the transfer, every payment is ordinary income, and nothing is paid before the purchase date;
  - **Brokerage**: realized gains include `gainFraction × sale`, the year's capital gains tax equals the tax on every gain at the year's final ordinary income, `AnnuityPurchaseTax` is the difference the purchase made, and the basis is the price;
  - **Roth before 59½**: limited to Roth basis, so it buys in part;
  - **in part**: payments and basis are exactly the share of the planned ones, and `AnnuityPurchaseShareEach` reports it;
  - **money arriving**: the deposit falls by the price, the annuity pays from January 1 after the row's year, its basis follows the row's kind, and two seeds give the same purchase;
  - **a planned DIA** pays nothing before its start date;
  - **two purchases from one source in one year** are paid in row order.
- [X] T048 [P] [US4] Extend `CashFlowTests`, `ComponentTests.EveryYear_OrdinaryTaxSources_SumToOrdinaryTax` and `LeanRunTests` with a household holding one planned purchase from each source (one bought in part). Withdrawals less taxes must equal spending plus surcharges and surpluses, with the price outside withdrawals. Lean and full runs must agree on outcome and final balances.
- [X] T049 [P] [US4] `MonteCarloSimulation.Web.Tests/RunEndpointTests.cs`:
  - 400s on `annuities[i].paidWith` (unknown value, a missing or zero money-arriving row), `annuities[i].purchaseDate` (missing, before Retire On, past the horizon), `annuities[i].startDate` (a planned DIA not after the purchase date, or more than 2 years after it) and `annuities[i].investment` (two purchases overdrawing one money-arriving row);
  - the echo of `purchase`, and `annuityPurchasedEach`/`annuityPurchaseShareEach` in `years[]`;
  - a planned purchase with `paidWith` missing runs as owned.
  
  Also: in `TierAccessTests`, Free with a planned purchase gets a 403 on `annuities`; in `FreeRunViewTests`, `annuityPurchaseTax` is held back after the teaser years; in `RunOptimizeEndpointTests`, a planned purchase weighs no Optimizer purchase.
- [X] T050 [P] [US4] `tools/scenario-link/scenario-link.test.mjs`:
  - v2 round-trips `paidWith` and `purchaseDate` for each source;
  - re-pin the v2 link with one planned purchase;
  - the pinned v1 link still decodes its annuity as owned.

### Implementation for User Story 4

- [X] T051 [US4] Core model: new `MonteCarloSimulation.Core/PlannedPurchase.cs` (`PlannedPurchase(DateOnly Date, PurchaseSource Source, int ArrivalIndex = -1)`, `PurchaseSource { TaxDeferred, Brokerage, Roth, MoneyArriving }`). Add `PlannedPurchase? Purchase` to `Annuity.cs`. Then check that `ParametersCopy` and `Scenario.Copy` carry it (records are copied by reference) and that their copy tests still pass.
- [X] T052 [US4] `MonteCarloSimulation.Core/RetirementTimeline.cs`:
  - a money-arriving purchase lowers its row's deposit by the price and joins the fixed annuity sums;
  - a balance-funded annuity's income and taxable part go to `PlannedIncome`/`PlannedTaxable` (per annuity, an `AmountList`), not the fixed sums;
  - `Purchases` lists that year's balance-funded purchases with `FractionAfter`.
  
  With no planned purchase every new field is empty and the sums are unchanged.
- [X] T053 [US4] New `MonteCarloSimulation.Core/PurchaseYear.cs` and `RunSimulator.cs` (research R11 to R13):
  - **per-run shares**: a `double[]`, allocated only when a balance-funded purchase exists;
  - **the purchase step**, after `ApplyReturn`: the price, the share against what the source can pay (Brokerage keeping room for 20% of its gains), and the withdrawal;
  - **move `AnnuityYear.Compute` after the return**, adding `PlannedIncome × share`;
  - **the RMD base** less a Tax Deferred transfer;
  - **the gains-tax step** after the conversion (a Brokerage sale grossed up on top of all the year's gains, Roth if Brokerage is short, a shortfall if both are);
  - **harvesting** then as now.
  
  `Report` fills `AnnuityPurchasedEach`, `AnnuityPurchaseShareEach` and `AnnuityPurchaseTax`, puts the tax sale in `BrokerageWithdrawal` and both sales' gains in `RealizedGains`, and scales `AnnuityIncomeEach`. Add the three fields to `RunYearDetail.cs`. Keep the per-year path allocation-free.
- [X] T054 [US4] `MonteCarloSimulation.Web/AnnuityRequest.cs` (`PaidWith`, `PurchaseDate`, validation per contracts/api-requests.md, mapping to `PlannedPurchase` with the money-arriving date derived and the basis set from the source), `RunRequest.cs` (cross-row money-arriving totals, error keys), and `FreeRunView` (`annuityPurchaseTax` as tax detail).
- [X] T055 [US4] `MonteCarloSimulation.Web/wwwroot/index.html` row template and `app.js`:
  - a **Paid with** select and a **Purchase date** field per row (research R14), with options for existing money-arriving rows only, kept in step as rows are added or removed;
  - the disabled tax-deferred box showing the source's treatment;
  - a planned DIA's `min`/`max`;
  - `refreshAnnuityRate` at the age on the purchase date;
  - `annuityRequest`, `fillAnnuityRow` and `applyScenarioRequest` carry both values;
  - `styles.css` as needed.
- [X] T056 [US4] Results in `app.js`:
  - the purchase year's note in the Withdrawal cell (source, price, and the share and payment when bought in part);
  - the scaled per-annuity lines;
  - the summary line per planned purchase (date, source, runs bought in full, the average share otherwise);
  - `annuityLine` naming the source and date;
  - the who-paid note counting `annuityPurchaseTax` among capital gains.
  
  All text through `t()` with `en.json`/`es.json`, then `node tools/i18n/review-sheet.mjs`.
- [X] T057 [US4] `MonteCarloSimulation.Web/wwwroot/scenario-link.js`: add `paidWith` and `purchaseDate` to v2's `ANNUITY_FIELDS`, and decode v1 annuities as owned.
- [X] T058 [P] [US4] `PagesTests`: the template's Paid with select and Purchase date field, and the locks for Free. `tools/gordon` needs no change (Gordon adds no annuities); confirm its tests still pass.

**Checkpoint**: all four stories work.

## Phase 8: Polish again after User Story 4

- [X] T059 Rerun T018's bit-identity comparison (no planned purchase), and time the Optimal default request again (SC-006).
- [X] T060 [P] `CLAUDE.md` (the Annuities bullet, the Annuity tab, `RunYearDetail`, the shared link's annuity group) and `README.md` (planned purchases) for User Story 4.
- [X] T061 Full suite (`dotnet test MonteCarlo.sln -c Release`, the Node tests from Git Bash), and a Strategy Lab `--quick` run matching the baseline (no `--publish`).
- [X] T062 Browser check of quickstart step 10, plus steps 4, 5 and 9 again (Plus, Free, Spanish).

---

## Dependencies and execution order

- **Setup (T001–T003)** comes first, on the unchanged code.
- **Foundational (T004–T018)** blocks every story:
  - T004–T009 (Core) come first;
  - then T010, T011, T012–T016 (they need the Core lists);
  - then T017 and T018.
- **US1 (T019–T028)** after Foundational.
- **US2 (T029–T036)** after Foundational. It's independent of US1 except that both edit `app.js` and the i18n files, so run them one after the other rather than in parallel.
- **US3 (T037–T041)** after US1 and US2, because links and Gordon carry both kinds of row.
- **Polish (T042–T046)** last.
- **US4 (T047–T058)** after Polish, on the finished branch: tests T047–T050 first, then T051 → T052 → T053 (Core, in order), T054, then T055–T057 (they share `app.js`), then T058.
- **Polish again (T059–T062)** last.

### Parallel opportunities

- T002 and T003 alongside T001.
- T006 and T009 beside T007/T008. T010 and T011 beside the Web tasks T012–T013.
- Within a story, its test tasks marked [P] run together (for example T019–T022), before or beside the implementation tasks in other files.
- T043 and T044 beside T045.

## Implementation strategy

- **MVP**: Setup, Foundational, then US1. Money arriving of either kind works on both pages, and the results show it.
- **Then**: US2 (several annuities), then US3 (links and Gordon), then Polish.
- **One PR (#116).** Commit after each phase, with messages `#114 <what changed>`, staged by path.
