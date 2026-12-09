---

description: "Task list for #115: the Optimizer buys annuities with money that arrives later"
---

# Tasks: The Optimizer buys annuities with money that arrives later

**Input**: Design documents from `specs/003-optimizer-arrival-annuities/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Required. Constitution III says new behaviour ships with tests, and FR-012/SC-001 need unchanged-result checks.

**Organization**:
- **Phase 2** adds the shared types and the date rule. Nothing changes for any caller yet.
- **US1** is the Optimizer's arrival stages and the Optimal page.
- **US2** carries the purchases to the Scenario runner.
- **US3** lifts the "an owned annuity blocks purchases" rule and adds the cap of three.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 (buy with arriving money), US2 (hand-off to the runner), US3 (annuities already in the plan)
- Paths are from the repo root (`C:\src\MonteCarlo-115-optimizer-arrival-annuities`)

---

## Phase 1: Setup (baselines)

**Purpose**: capture today's results and timing before any code changes (SC-001, SC-002).

- [X] T001 Write a throwaway test that isn't committed. It runs `SpendingOptimizer.Optimize` on the Optimal page's default `OptimalRequest` as Plus, priced with `TestSpiaRates`' seed figures through `OptimalRequest.PurchaseOptions(..., cola: true, afterTax: true)`, in two cases:
  - with `moneyArrivals: []`;
  - with the default $1,000,000 after-tax arrival in year 10.

  Do the same for the runner's default `RunRequest.ToOptimizerInputs` with the arrival amount 0. Save each `SpendOptimum` as JSON (the Web's serializer options) to the session scratchpad as `baseline-optimal-*.json`.
- [X] T002 [P] Time the Optimal page's default request (Release, 3 runs, 46 steps today) and record the durations in the scratchpad as `baseline-timing.txt`.

---

## Phase 2: Foundational (types and the date rule)

**Purpose**: the shared pieces every story uses, with no change in behaviour.

**⚠️ CRITICAL**: no story work starts until T008 passes.

- [X] T003 [P] Add `public DateOnly PurchaseDate(DateOnly retirementDate) => new(retirementDate.Year + Year + 1, 1, 1);` to `MonteCarloSimulation.Core/MoneyArrival.cs`, with a comment: January 1 after the model year, when arriving money can first buy an annuity. Add a test to `MonteCarloSimulation.Core.Tests/ComponentTests.cs` (or the existing money-arrival test file), checking that a 2027-06-15 retirement with year 10 gives 2038-01-01 and year 0 gives 2028-01-01.
- [X] T004 Make `AnnuityRequest.ArrivalPurchaseDate(retirementDate, years)` in `MonteCarloSimulation.Web/AnnuityRequest.cs` return `new MoneyArrival(0, years, MoneyKind.AfterTax).PurchaseDate(retirementDate)`, or call a static overload added in T003. It must give the same date as today.
- [X] T005 [P] Extend the types in `MonteCarloSimulation.Optimizer/OptimizationModels.cs`, with comments:
  - `AnnuityPurchaseOptions` gets `IReadOnlyList<double?>? ArrivalRates = null`, as the last positional parameter. "Indexed like `Template.MoneyArrivals`. A null list, a missing index, a null entry or a value ≤ 0 means no purchase from that arrival."
  - New record `ArrivalOpportunity(int ArrivalIndex, DateOnly Date, double MonthlyPer100k, double Available, AnnuityFunding Funding)`.
  - `AnnuityPurchaseDecision` gets `DateOnly? PurchaseDate = null` and `int? ArrivalIndex = null`.
  - `SpendOptimum` gets `IReadOnlyList<AnnuityPurchaseDecision>? ArrivalPurchases = null`, exposed as never null (an empty list), and a derived get-only `Purchases`: `Purchase` when its `Amount > 0`, then `ArrivalPurchases`.
  - Update the comments of `OptimizationInputs.Purchase` and `OptimizationListener`, which describe the steps.
- [X] T006 [P] In `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs`:
  - add `public const int MaxAnnuities = 3;`;
  - add `public static double MonthlyPayment(double monthlyPer100k, double amount, bool cola)`, the same rounding as today. The existing `MonthlyPayment(options, amount, cola)` calls it.
- [X] T007 In `MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`, generalize `ScreenPurchases` to take the base template, the candidate list, a `Func<AnnuityCandidate, SimulationParameters>` that applies a candidate, and a finalist rule (the existing level/COLA/funding kinds rule).
  - Today's Retire On call passes `c => AnnuityPurchase.Apply(template, options, c.Amount, c.Cola, c.Funding)` and today's rule, so the result is unchanged.
  - In the Retire On decision, set `PurchaseDate = template.RetirementDate` (`ArrivalIndex` stays null).
- [X] T008 Run `dotnet test MonteCarlo.sln -c Release`. Rerun T001's no-arrival cases, and compare each with its baseline: identical apart from the new `purchaseDate`, `arrivalIndex`, `arrivalPurchases` (`[]`) and `purchases` fields.

**Checkpoint**: the types are in place and nothing has changed.

---

## Phase 3: User Story 1 - The Optimizer buys an annuity when money arrives (Priority: P1) 🎯 MVP

**Goal**: on the Optimal page, as Plus, the Optimizer weighs a SPIA bought with each money-arriving row on January 1 after it arrives. It keeps the purchase only if it raises the 82.5% spend, and the card, the Annuity tab and the arrival row show it.

**Independent Test**: the Optimal page's defaults, Find optimal. The progress counts 65 steps. A kept arrival purchase is listed with its date, its money, the amount, the payment and the spend without and with it, and the arrival row is lowered with a note. Running again uses the full amount.

### Tests for User Story 1 ⚠️ write first, see them fail

- [X] T009 [P] [US1] In `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`, add `ArrivalOpportunities` tests. Each arrival:
  - is dropped when its rate is missing, null or ≤ 0;
  - is dropped when its date is on or after `RetirementDate.AddYears(Years)`;
  - is dropped when less than one `Step` is available;
  - is ordered by date, then index;
  - has `Available` = amount minus the template's own planned purchases from that arrival;
  - has funding by kind: `TaxDeferred` for a Tax Deferred arrival, else `AfterTax`.

  Also test `ArrivalCandidates`: steps up to `Available`, level then COLA only with `ConsiderCola`.
- [X] T010 [P] [US1] In `OptimizerTests.cs`, add an `ApplyArrival` test. It appends one `Annuity` with:
  - `Purchase == new PlannedPurchase(date, PurchaseSource.MoneyArriving, amount, index)`;
  - `FirstPayment == date`;
  - `Basis`: 0 for Tax Deferred money, the amount for after-tax money;
  - the COLA's `AnnualIncrease` and its 90% first payment.

  `MoneyArrivals` is unchanged. An engine run through `MonteCarloEngine.Run(parameters, new Random(1))` (internal overload) deposits the arrival less the price in its year.
- [X] T011 [P] [US1] In `OptimizerTests.cs`, add these search tests:
  - **No `ArrivalRates`:** `Optimize` equals the result without them (same `Recommended`, `ClaimingAges` and `Purchase`; `ArrivalPurchases` empty).
  - **A large after-tax arrival at a generous rate:** a purchase is kept, with `SpendWith > SpendWithout`, `PurchaseDate`, `ArrivalIndex` 0, a zero-amount `Source` with `AfterTax` funding, and the final `Recommended` equal to a plain search of the applied template.
  - **A rate of 1:** nothing is kept and the result equals the no-rate result.
  - **A Tax Deferred arrival:** the decision's `Source.Funding` is `TaxDeferred`.
- [X] T012 [P] [US1] In `OptimizerTests.cs`, add a steps test. `TotalSteps` is 46 + 19 per arrival with candidates on the default kinds (COLA, after-tax), and today's count + 10 per arrival when the COLA isn't offered. The listener's last call is `(TotalSteps, TotalSteps)`, and its count never exceeds the total.

### Implementation for User Story 1

- [X] T013 [US1] In `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs`, implement `ArrivalOpportunities(template, options)`, `ArrivalCandidates(opportunity, options)` and `ApplyArrival(template, opportunity, amount, cola)` as `data-model.md` defines them. Use `ParametersCopy.Of` and append to `template.Annuities`, keeping the existing ones.
- [X] T014 [US1] In `MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`:
  - **Restructure `Optimize`.** The plan without a purchase comes first. The Retire On stage runs when it has candidates (unchanged). Then each opportunity, in order, on top of the best plan so far.
  - **Each arrival stage** screens with the generalized `ScreenPurchases` (finalists: the best of each `Cola` value), searches each finalist with `Plan`, and keeps one only if its `SpendAtMidpoint` is strictly higher. It records an `AnnuityPurchaseDecision` with:
    - the rate, `RateAsOf` and `AmountsConsidered` (the stage's candidates);
    - the spend and money left before and after;
    - `AnnualIncrease`;
    - `Source = new AnnuitySource(funding, 0, 0, 0, 0, 0, 0)`;
    - `PurchaseDate` and `ArrivalIndex`.
  - **Skipping a stage.** Skip it while `current.Annuities.Count >= AnnuityPurchase.MaxAnnuities`, reporting its steps done at once.
  - **`TotalSteps`** adds `1 + 9 × (ConsiderCola ? 2 : 1)` per opportunity with candidates.
  - **Comments.** Update the class and method comments.
- [X] T015 [US1] In `MonteCarloSimulation.Web/OptimalRequest.cs`, extend `PurchaseOptionsAt` with `DateOnly birthdate, DateOnly retirementDate, IReadOnlyList<MoneyArrivalRequest>? arrivals`. For each arrival:
  - the date is `AnnuityRequest.ArrivalPurchaseDate(retirementDate, arrival.Years)`;
  - the age is `(date.DayNumber - birthdate.DayNumber) / 365.25`;
  - `ArrivalRates[i] = figures.Model.MonthlyPer100k(age, sex)?.Monthly`, null outside 55-80.

  With no arrivals, `ArrivalRates` stays null. Keep the `PurchaseOptions` instance method calling it with the request's own fields.
- [X] T016 [US1] Make the Web pass the arrivals:
  - In `MonteCarloSimulation.Web/OptimizerPurchases.cs`, add the birthdate, retirement date and arrivals to `ForAsync`, and pass arrivals on only when `access.Can(Features.Annuity)` (FR-013: the Free teaser gets none). Update its comment.
  - Update both callers in `MonteCarloSimulation.Web/Program.cs` (`/api/optimal`, `/api/run/optimize`) to pass the request's `Birthdate`, `RetirementDate` and `MoneyArrivals`.
- [X] T017 [US1] In `MonteCarloSimulation.Web.Tests/OptimalEndpointTests.cs`, add tests as Plus with `TestSpiaRates.Use`:
  - **The default arrival:** `start.totalSteps` equals `SpendingOptimizer.TotalSteps` of the inputs with the arrival rates, and the `result` matches `SpendingOptimizer.Optimize` byte for byte.
  - **An arrival dated when the household is over 80:** it gets a null rate, so no stage runs.
  - **Free:** the teaser equals the one without arrival rates.
  - **"Consider buying an annuity" unticked** (`considerAnnuities: false`): no purchase stage at all, so `totalSteps` is 9.
  - **A Pro visitor asking for a woman's rate:** each arrival's rate is the model's female rate at the age on its date.
- [X] T018 [P] [US1] In `MonteCarloSimulation.Web/wwwroot/optimal.html`, add an `<ul id="bought-arrivals" class="span-all" hidden>` to the Annuity tab, under the bought fields, with a heading line (`data-i18n="optimal.annuity.arrivalsHeading"`: "Bought with money arriving").
- [X] T019 [US1] In `MonteCarloSimulation.Web/wwwroot/optimal.js`:
  - **Card.** `purchaseLine` keeps the Retire On line, and a new `arrivalPurchaseLine(decision)` adds one line per `optimum.arrivalPurchases`. It uses `optimal.purchase.arrival` (after-tax) or `optimal.purchase.arrivalTaxDeferred`, with `{amount}`, `{date}` (formatted), `{n}` (`arrivalIndex + 1`), `{payment}`, `{asOf}`, `{without}` and `{with}`, plus `optimal.purchase.cola` when `annualIncrease > 0`. Each line ends with `optimal.purchase.futureRate` (FR-016): "This uses today's rate for your age then. Buying years from now may get a higher or lower rate."
  - **Annuity tab.** `renderPurchaseNotes` fills `#bought-arrivals` with the same facts, one `<li>` each, and hides it when there are none.
- [X] T020 [US1] In `MonteCarloSimulation.Web/wwwroot/optimal.js`, show what each arrival purchase took:
  - `bought` keeps the result's `arrivalPurchases`, and `arrivalTaken(i)` sums them by `arrivalIndex`.
  - `applyPurchase` lowers each arrival row's amount field (`arrivalAmount{i}`) by `arrivalTaken(i)`, and puts a note under that row: `optimal.arrivalPurchaseNote`, "{amount} of this buys an annuity on {date}; Find optimal adds it back".
  - `readRequest` adds `arrivalTaken(i)` back to `moneyArrivals[i].amount`.
  - An `arrivals:change` event that changes the row count clears the arrival add-backs and notes.
  - A result without arrival purchases restores the full amounts.
- [X] T021 [P] [US1] Add the new keys to `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`, with Spanish text: `optimal.purchase.arrival`, `optimal.purchase.arrivalTaxDeferred`, `optimal.purchase.futureRate`, `optimal.annuity.arrivalsHeading`, `optimal.annuity.arrivalItem` (if used) and `optimal.arrivalPurchaseNote`. Run `node tools/i18n/review-sheet.mjs`.
- [X] T022 [US1] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, pin that `optimal.html` has `#bought-arrivals` on the Annuity tab, and run the i18n tests (`node --test tools/i18n/i18n.test.mjs`).

**Checkpoint**: US1 works on the Optimal page on its own.

---

## Phase 4: User Story 2 - The purchases carry over to the Scenario runner (Priority: P1)

**Goal**: Run in Scenario runner and the runner's own Optimize fill one runner row per purchase. An arrival purchase becomes a planned purchase paid with Money arriving N, and the arrival rows keep their full amounts.

**Independent Test**: after a result with an arrival purchase, press Run in Scenario runner. The Annuity tab has a row paid with Money arriving 1, with the Optimizer's investment, payment and COLA. The arrival row is at full amount, the year table notes the purchase in the arrival's year, and survival lands near 82.5%.

### Tests for User Story 2

- [X] T023 [P] [US2] In `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`, add a test: a Plus runner request with a $1,000,000 after-tax arrival, as Plus with `TestSpiaRates.Use`, streams `totalSteps` equal to `TotalSteps(request.ToOptimizerInputs(options))`, and a `result` whose `arrivalPurchases` matches `SpendingOptimizer.Optimize`.
- [X] T024 [P] [US2] In `tools/gordon/gordon-script.test.mjs`, add a conversation whose `optimized` detail carries `annuities` with an arrival purchase. Gordon's summary names it, with its amount and the money that paid.

### Implementation for User Story 2

- [X] T025 [US2] In `MonteCarloSimulation.Web/wwwroot/optimal.js` `simulatorHandoff`, append one entry per `optimum.arrivalPurchases` after the Retire On entry, following `contracts/handoff-annuities.md`:
  - `investment`, `monthlyPayment` and `cola`;
  - `taxDeferred: source.funding !== 'AfterTax'`;
  - `type: 'spia'`, `paidWith: 'arrival' + (arrivalIndex + 1)` and `purchaseDate`.

  `moneyArrivals` stays `q.moneyArrivals`, the full amounts.
- [X] T026 [US2] In `MonteCarloSimulation.Web/wwwroot/app.js`:
  - **New `applyHandoffAnnuities(list)`.** It replaces the version 3 path's `h.annuity = h.annuities?.[0]` use. It clears the rows, then for each entry calls `fillAnnuityRow(addAnnuityRow(), { monthlyAmount: e.monthlyPayment, investment: e.investment, type: e.type ?? 'spia', taxDeferred: e.taxDeferred !== false, cola: !!e.cola, paidWith: e.paidWith, purchaseDate: e.purchaseDate })`, then `refreshAnnuityRate()`.
  - **Order.** `Inputs.setMoneyArrivals` runs first, so `syncPaidWithOptions` has the `arrivalN` options.
  - **Version 2.** Its single `annuity` still goes through as a one-item list.
  - **The hand-off note.** It still reads `h.annuity`, the first owned entry.
- [X] T027 [US2] In `MonteCarloSimulation.Web/wwwroot/app.js` `applyOptimized`, build the arrival entries from `optimum.arrivalPurchases` as in T025, and add them as rows. They lower no balance.
  - Set `handoff.annuities` to every purchase made, keeping `handoff.annuity` as the Retire On one.
  - In `handoffText`, add one sentence per arrival purchase: `runner.handoff.arrivalAnnuity` / `runner.optimized.arrivalAnnuity`, "It also plans a {amount} annuity bought on {date} with money arriving {n}, paying {payment}/month{cola}: the Annuity tab shows it." Use the existing `runner.optimized.cola` fragment. When there is at least one arrival purchase, the note ends with `runner.handoff.futureRate` once (FR-016): "Annuities bought years from now use today's rates for your age then; the real rate may be higher or lower."
- [X] T028 [US2] In `MonteCarloSimulation.Web/wwwroot/gordon-script.js`, the Optimize summary lists every annuity in `detail.annuities`:
  - the Retire On one as today;
  - each arrival purchase with a new `gordon.optimized.arrivalAnnuity`: amount, payment, money arriving N, date.

  Add both new runner keys and the Gordon key to `en.json`/`es.json`, then run `node tools/i18n/review-sheet.mjs` and the Gordon and i18n Node tests.

**Checkpoint**: US1 and US2 work together. An arrival purchase runs in the runner as the Optimizer measured it.

---

## Phase 5: User Story 3 - Annuities already in the plan don't stop more purchases (Priority: P2)

**Goal**: a scenario that owns or plans annuities is still offered purchases, up to three annuities in all.

**Independent Test**: on the Scenario runner, add one owned annuity and press Optimize. Purchases are weighed, and a kept one is added beside the owned row, which is unchanged. With three rows, Optimize counts only 9 steps.

### Tests for User Story 3

- [X] T029 [P] [US3] In `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`, replace `NoSizesToTry_WithAnOwnedAnnuity_ARateOfZero_OrNoTaxDeferred` with these tests:
  - **One owned annuity:** `Amounts` is the full list, and `Apply` keeps the owned annuity and appends the new one.
  - **Three annuities:** `Amounts`, `AfterTaxAmounts` and `ArrivalOpportunities` are empty, and `TotalSteps` is 9.
  - **The cap during the run:** use two owned annuities, two arrivals at generous rates, and no Tax Deferred, Brokerage or Roth money, so there is no Retire On purchase. Only the earlier arrival's purchase is kept, and the listener still ends at `TotalSteps`.
  - **A rate of 0 or no Tax Deferred:** still no sizes.
- [X] T030 [P] [US3] In `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`, replace `AScenarioThatPlansAPurchase_WeighsNoPurchase` with two tests:
  - **One owned annuity:** the stream's `totalSteps` is more than 9 and its `result.purchase` is not null.
  - **Three annuities:** `totalSteps` is 9.

### Implementation for User Story 3

- [X] T031 [US3] In `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs`:
  - `Steps` and `AfterTaxAmounts` return none only when `template.Annuities.Count >= MaxAnnuities` (was: `> 0`).
  - `Apply` sets `bought.Annuities = [.. template.Annuities, newAnnuity]`.
  - Update the comments. Also update `OptimizationInputs.Purchase`'s comment ("Ignored when the template already has an annuity").
- [X] T032 [US3] Let a scenario with annuities be optimized with purchases:
  - In `MonteCarloSimulation.Web/RunRequest.cs`, `ToOptimizerInputs` sets `Purchase = purchase` (no `HasAnnuity` test), and its comment says owned and planned annuities count towards the Optimizer's cap of three.
  - In `MonteCarloSimulation.Web/Program.cs` `/api/run/optimize`, always call `OptimizerPurchases.ForAsync`.
- [X] T033 [US3] In `MonteCarloSimulation.Web/wwwroot/app.js` `applyOptimized`, stop clearing the visitor's rows. Append the Retire On purchase (an owned SPIA, balances lowered as today) and the arrival purchases after the existing rows. Do this with an `appendHandoffAnnuities(list)` helper shared with T026, whose clearing version is used only by the Optimal page's hand-off.

**Checkpoint**: all three stories work.

---

## Phase 6: Polish & cross-cutting

- [ ] T034 [P] Update `CLAUDE.md`'s Architecture paragraphs:
  - the Optimizer's annuity purchase: arrival stages, rates per arrival, the cap of 3 instead of "none when the template already has an annuity", `ArrivalPurchases`/`Purchases`, and `TotalSteps` 65 on the Optimal page;
  - `/api/run/optimize`: no longer skipping owned annuities;
  - the Optimal page's Annuity tab and arrival rows;
  - the hand-off's annuity entries (`paidWith`, `purchaseDate`) and the runner's Optimize appending rows;
  - Gordon's summary.
- [ ] T035 [P] Update `README.md`'s description of the Optimizer and Plus (purchases with money arriving).
- [ ] T036 Run `dotnet test MonteCarlo.sln -c Release`, then from Git Bash `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. All must pass.
- [ ] T037 Check that results are unchanged:
  - Rerun T001's no-arrival cases and compare with the baselines (SC-001: identical apart from the new empty or null fields).
  - Confirm that `git diff --stat origin/master -- MonteCarloSimulation.Core MonteCarloSimulation.StrategyLab` shows only `MoneyArrival.cs`'s new date helper. Core's math and the Lab are then untouched, so `EngineFingerprint` and the Lab's numbers can't change, and no Lab rerun is needed.
- [ ] T038 Time the Optimal page's default request (Release, 3 runs) against `baseline-timing.txt`. The increase must be at most about 1 s (SC-002). Record the durations for the PR.
- [ ] T039 Browser check per `quickstart.md` §4 (Optimal page, Run in Scenario runner, Tax Deferred arrival, runner Optimize with one and three annuities, Free teaser, Spanish), with screenshots of the card and the runner's Annuity tab.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: first, before any code changes.
- **Foundational (Phase 2)**: after Setup. It blocks every story until T008 passes.
- **US1 (Phase 3)**: after Phase 2.
- **US2 (Phase 4)**: after US1. It hands off what US1 decides: T025 needs T019/T020's `bought.arrivals`, and T027 needs the result shape from T014.
- **US3 (Phase 5)**: after Phase 2.
  - Its Optimizer part (T029, T031) is independent of US1.
  - T033 builds on T026/T027.
- **Polish (Phase 6)**: after all stories.

### Within each story

- Tests first; they must fail before the implementation.
- Optimizer before Web, and Web before pages.

### Parallel opportunities

- **Setup and Phase 2:** T002 alongside T001; T003, T005 and T006 together.
- **US1:** tests T009–T012 together. T018 and T021 alongside T019/T020, which are the same file (`optimal.js`), so run those two in sequence.
- **US2:** T023 and T024 together.
- **US3:** T029 and T030 together.
- **Polish:** T034 and T035 together.

## Parallel Example: User Story 1

```text
Task: "T009 ArrivalOpportunities/ArrivalCandidates tests in MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs"
Task: "T010 ApplyArrival test in MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs"   # same file: write together, one edit session
Task: "T018 #bought-arrivals in MonteCarloSimulation.Web/wwwroot/optimal.html"
Task: "T021 i18n keys in MonteCarloSimulation.Web/wwwroot/i18n/en.json and es.json"
```

## Implementation Strategy

### MVP first (User Story 1)

1. Phases 1–2: baselines, types, and the unchanged-result check.
2. Phase 3: the Optimizer's arrival stages and the Optimal page.
3. **Stop and validate.** On the Optimal page's defaults the progress counts 65, and the card shows a kept arrival purchase.

### Incremental delivery

1. US1: the Optimal page decides and shows arrival purchases.
2. US2: Run in Scenario runner, and the runner's Optimize, carry them as planned purchases.
3. US3: owned or planned annuities stop blocking, with a cap of 3.
4. Polish: docs, the full test run, unchanged-result and timing checks, the browser check.

Commit after each phase as `#115 <what changed>`, staging by path.

## Notes

- `[P]` tasks touch different files and depend on no unfinished task.
- `OptimizerTests.cs`, `optimal.js` and `app.js` are each edited by several tasks, so those tasks run in sequence.
- Core's math must not change. The only Core edit is `MoneyArrival.PurchaseDate` (T003).
