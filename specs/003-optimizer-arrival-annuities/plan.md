# Implementation Plan: The Optimizer buys annuities with money that arrives later

**Branch**: `feature/115-optimizer-arrival-annuities` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/003-optimizer-arrival-annuities/spec.md` (issue #115)

## Summary

The Optimizer gains one search stage per money-arriving row, after today's Retire On purchase stage. Each stage weighs a SPIA bought on January 1 after the arrival's model year, paid only from that money.

**The purchase is the runner's own planned purchase.** It is represented exactly as #114's Scenario runner already runs it: an `Annuity` whose `Purchase` is a `PlannedPurchase` from `PurchaseSource.MoneyArriving` (research R1). Core lowers the arrival's deposit by the price, the same in every market, and pays the annuity like an owned one. So the Optimizer tests the same plan the runner runs after the hand-off, and Core's math is untouched.

**How a stage decides:**
- it screens every $100,000 size, level and with the COLA, at every claiming age, at the current plan's 82.5% spend;
- it searches the best level and the best COLA candidate in full;
- it keeps a purchase only if it strictly raises the 82.5% spend.

**Order and the cap.** Stages run in date order, each on top of the best plan so far. The plan holds at most three annuities. Owned and planned annuities count towards that cap, but no longer block a purchase.

**Rates.** The Web prices each arrival at the household's age on its purchase date with the existing payout model (null past 80) and passes the rates in `AnnuityPurchaseOptions.ArrivalRates`. Without them, the search is exactly today's.

**The result.**
- `SpendOptimum.Purchase` keeps its meaning: the Retire On decision.
- A new `ArrivalPurchases` list holds the kept arrival purchases.
- A derived `Purchases` list gives every kept purchase in date order.

**The pages.**
- **Optimal page:** lists each purchase, lowers each arrival row with a note, and adds it back before the next run.
- **Hand-off** (still version 3): carries arrival purchases as planned annuity rows paid with `arrivalN`. The arrival rows keep their full amounts.
- **Runner's Optimize:** appends purchases beside the rows the visitor already has, instead of replacing them.

## Technical Context

**Language/Version**: C# on .NET 10 (`net10.0`); browser JavaScript (ES2020, no framework, no build step); Node 22 for JS tests

**Primary Dependencies**: ASP.NET Core minimal API (existing). No new packages.

**Storage**: N/A. The hand-off stays in `sessionStorage`; nothing new is stored.

**Testing**:
- xUnit: `MonteCarloSimulation.Optimizer.Tests`, `MonteCarloSimulation.Web.Tests` and `MonteCarloSimulation.Core.Tests` (one helper).
- `node --test`: the i18n, scenario-link and Gordon suites.
- A browser check of both pages.

**Target Platform**: Azure App Service (Linux); current desktop and mobile browsers

**Project Type**: Web app over a simulation library (Core) and an optimizer library

**Performance Goals**: the Optimal page's defaults (one arrival) take 65 steps, at most about 1 s longer than today's 46 steps on 12 cores in Release (SC-002).

**Constraints**:
- **Unchanged results without arrival rates** (FR-012, SC-001). In these cases `Optimize` is exactly today's: the same steps, the same numbers and the same `Purchase`.
  - `ArrivalRates` is null or empty.
  - No arrival offers a candidate.
- **Core's financial math is unchanged.** Core gains only `MoneyArrival.PurchaseDate`, a date helper the Web already computes. The Strategy Lab and `EngineFingerprint` are unaffected.
- **Free tier unchanged** (FR-013). Arrival rates go only to visitors with the `annuity` feature. Free money-arriving rows are locked at 0 anyway.
- **English and Spanish** for every new string.

**Scale/Scope**:
- At most 3 arrival stages and at most 3 annuities in a plan.
- About 15 files:
  - Optimizer: `AnnuityPurchase.cs`, `OptimizationModels.cs`, `SpendingOptimizer.cs`;
  - Core: `MoneyArrival.cs`;
  - Web: `OptimalRequest.cs`, `OptimizerPurchases.cs`, `RunRequest.cs`, `AnnuityRequest.cs`, `Program.cs`;
  - pages: `optimal.html`, `optimal.js`, `app.js`, `gordon-script.js`;
  - i18n, and tests.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan meets it | Status |
|---|---|---|
| I. The goal decides | A purchase is kept only when it raises the 82.5% spend, the app's goal. No account-order, conversion or tax-funding rule changes, so the Strategy Lab needs no rerun; it never passes purchase options. | Pass |
| II. One engine | An arrival purchase is Core's own `PlannedPurchase` (#114): the Optimizer builds parameters and Core simulates them. The arrival purchase date moves into Core (`MoneyArrival.PurchaseDate`), and the Web's `AnnuityRequest.ArrivalPurchaseDate` calls it. | Pass |
| III. Tested before it ships | New Optimizer, Web and Core tests (see quickstart). `dotnet test` and the Node tests pass before the PR is ready. Both pages are checked in a browser. | Pass |
| IV. English and Spanish | New card lines, notes and hand-off sentences are `t()` keys in `en.json`/`es.json`, and new HTML uses `data-i18n`. The review sheet is regenerated. | Pass |
| V. Paid features in one place | `OptimizerPurchases.ForAsync` decides from `Access.Can(annuity / annuity-cola / annuity-gender)`, as today. Free gets no arrival rates, and the server already refuses Free arrival amounts. | Pass |
| Records | No prices, secrets or ids in committed files. Timings are reported as durations. | Pass |
| Workflow | Spec Kit runs in worktree `C:\src\MonteCarlo-115-optimizer-arrival-annuities` on `feature/115-optimizer-arrival-annuities`, and the owner merges. | Pass |

Post-design re-check: still passes. No new project, dependency or duplicated calculation.

## Project Structure

### Documentation (this feature)

```text
specs/003-optimizer-arrival-annuities/
├── spec.md
├── plan.md              # this file
├── research.md          # Phase 0 decisions (R1-R9)
├── data-model.md        # Phase 1 types and their changes
├── quickstart.md        # Phase 1 validation guide
├── contracts/
│   ├── optimal-result.md    # the stream's result event: purchase, arrivalPurchases, purchases
│   └── handoff-annuities.md # hand-off v3's annuity entries with paidWith/purchaseDate
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
└── MoneyArrival.cs                 # + PurchaseDate(retirementDate)

MonteCarloSimulation.Optimizer/
├── OptimizationModels.cs           # AnnuityPurchaseOptions.ArrivalRates; AnnuityPurchaseDecision.PurchaseDate/ArrivalIndex;
│                                   # SpendOptimum.ArrivalPurchases and derived Purchases; ArrivalOpportunity
├── AnnuityPurchase.cs              # cap of 3 replaces "an owned annuity blocks"; Apply appends; ArrivalOpportunities,
│                                   # ArrivalCandidates, ApplyArrival
└── SpendingOptimizer.cs            # arrival stages after the Retire On stage; TotalSteps; ScreenPurchases generalized

MonteCarloSimulation.Web/
├── AnnuityRequest.cs               # ArrivalPurchaseDate calls MoneyArrival.PurchaseDate
├── OptimalRequest.cs               # PurchaseOptionsAt prices each arrival (ArrivalRates)
├── OptimizerPurchases.cs           # takes birthdate, retirement date and arrivals; arrival rates only with `annuity`
├── RunRequest.cs                   # ToOptimizerInputs no longer drops purchases for an owned annuity
├── Program.cs                      # /api/optimal and /api/run/optimize call the new ForAsync
└── wwwroot/
    ├── optimal.html                # Annuity tab: list of arrival purchases (#bought-arrivals)
    ├── optimal.js                  # card lines, arrival notes and add-back, hand-off entries
    ├── app.js                      # hand-off applies every annuity; Optimize appends; hand-off note per purchase
    ├── gordon-script.js            # Optimize summary names each annuity bought
    └── i18n/en.json, es.json       # new keys; docs/i18n-review.csv regenerated

MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs
MonteCarloSimulation.Web.Tests/{OptimalEndpointTests,RunOptimizeEndpointTests,PagesTests}.cs
MonteCarloSimulation.Core.Tests/ (MoneyArrival.PurchaseDate)
tools/gordon/gordon-script.test.mjs
CLAUDE.md, README.md
```

**Structure Decision**: existing projects only. The search logic is in the Optimizer, pricing and access in the Web, and the one date rule in Core.

## Design

### Optimizer

1. **Opportunities** (`AnnuityPurchase.ArrivalOpportunities(template, options)`): one per `MoneyArrivals[i]`, in date order (ties by index), each with:
   - the date `arrival.PurchaseDate(template.RetirementDate)`;
   - the rate `options.ArrivalRates[i]`;
   - what's left: `arrival.Amount` less the prices of the template's planned purchases from arrival *i*;
   - its funding: Tax Deferred for a Tax Deferred arrival, else after-tax.

   An arrival is dropped when its rate is missing, null or not positive, when its date is on or after `RetirementDate.AddYears(Years)`, or when less than one `Step` is left.
2. **Candidates** (`ArrivalCandidates`): each `Step` up to what's left, level, and with the COLA when `ConsiderCola`.
3. **Apply** (`ApplyArrival`): copies the template and appends an `Annuity`:
   - `MonthlyPayment` = rate × (COLA ? 0.9 : 1) × amount ÷ 100,000, rounded to the cent like `MonthlyPayment`;
   - `FirstPayment` = the purchase date;
   - `Basis` = 0 for Tax Deferred money, the amount for after-tax money;
   - `AnnualIncrease` = the COLA's increase, or 0;
   - `Purchase` = `new PlannedPurchase(date, MoneyArriving, amount, i)`.

   `MoneyArrivals` isn't changed: Core takes the price from the deposit.
4. **The Retire On stage:**
   - `Apply` now appends to `template.Annuities` instead of replacing them.
   - `Steps`/`AfterTaxAmounts` return nothing once the template holds `MaxAnnuities` (3), instead of when it holds any.
   - With no annuities in the template, both behave exactly as today.
5. **The search** (`SpendingOptimizer.Optimize`): the plan without purchases, then the Retire On stage (unchanged, when it has candidates), then each opportunity in order, while the current plan holds fewer than 3 annuities. Each arrival stage:
   - screens its candidates at the current plan's 82.5% spend, at each claiming age, with that age's order and conversion line (`ScreenPurchases`, generalized to take the base template and an apply function);
   - takes the best level and the best COLA candidate (`GroupBy(Cola)`);
   - searches each in full (`Plan`);
   - keeps the winner only if its 82.5% spend is strictly higher. Its `AnnuityPurchaseDecision` goes into `ArrivalPurchases`.
6. **Steps** (`TotalSteps`): today's count, plus `1 + 9 × finalists` for each opportunity with candidates. That's 2 finalists with the COLA and 1 without, so 19 steps per arrival with the COLA, and 65 on the page's defaults.
   - The count assumes purchases still to come never reach the cap.
   - A stage skipped because the cap was reached reports its steps as done at once, so the progress still ends at the total announced up front.
7. **Result**:
   - `SpendOptimum.ArrivalPurchases`: the kept arrival purchases, in date order;
   - a derived `Purchases`: the Retire On purchase when its `Amount` is above 0, then the arrival purchases.

   The recommendation and the claiming ages describe the final plan.

### Web

- **Pricing.**
  - `OptimalRequest.PurchaseOptionsAt` takes the birthdate, retirement date and arrivals. It fills `ArrivalRates[i]` with `MonthlyPer100k` at the age on arrival *i*'s purchase date for the chosen sex (null outside 55–80).
  - `OptimizerPurchases.ForAsync` passes these from the endpoint's own request. It gives arrival rates only when the visitor `Can(annuity)` (FR-013).
- **Runner Optimize.** `RunRequest.ToOptimizerInputs` keeps the purchase options even when the scenario has annuities, and `Program.cs` drops the `HasAnnuity ? null` short-circuit. The cap is the Optimizer's.
- **Teaser.** `OptimalTeaserEvent.For` is unchanged: it reads `Purchase`.
- **Optimal page** (`optimal.js`):
  - **Card:** one line per arrival purchase (`optimal.purchase.arrival`/`.arrivalTaxDeferred`, plus the COLA sentence).
  - **Annuity tab:** lists them in `#bought-arrivals`.
  - **Arrival rows:** `applyPurchase` lowers each row's amount by what its purchase took, with a note under the row, and `readRequest` adds it back (the same pattern as `taken`). Adding or removing a row forgets the arrival add-backs, since the indexes no longer match.
  - **Hand-off:** `simulatorHandoff` appends one annuity entry per arrival purchase (`paidWith: 'arrivalN'`, `purchaseDate`, `type: 'spia'`, `taxDeferred` from the arrival's kind). The arrivals keep their full amounts.
- **Scenario runner** (`app.js`):
  - `applySimulatorHandoff` fills every annuity in the hand-off (`applyHandoffAnnuities`), passing `paidWith`/`purchaseDate` to `fillAnnuityRow`.
  - `applyOptimized` appends the Retire On purchase and each arrival purchase as new rows, keeping the rows the visitor had.
  - `handoffText` adds a sentence per arrival purchase.
- **Gordon.** The Optimize summary lists every annuity bought, from the hand-off detail's `annuities`.

## Complexity Tracking

No constitution violations.
