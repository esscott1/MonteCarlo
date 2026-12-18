# Implementation Plan: Remove "money arriving" as a way to pay for an annuity

**Branch**: `feature/125-no-arrival-annuity-source` (stacked on `feature/124-cola-tax-deferred-59`) | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/008-no-arrival-annuity-source/spec.md`

## Summary

Every planned annuity purchase is paid from a balance (Tax Deferred, Brokerage or Roth) on its purchase date; paying straight from a money-arriving row is removed from the engine, the server, the Scenario runner and the Optimizer. The Optimizer's arrival stage stays, re-based: on January 1 after a row's year it weighs a purchase from the account that money landed in (Brokerage for after-tax, Tax Deferred for Tax Deferred), as an ordinary balance purchase. Old shared links and hand-offs map a money-arriving purchase to that account and date.

## Technical Context

**Language/Version**: C# / .NET 10 (Core, Optimizer, Web); vanilla JavaScript (wwwroot); Node test runner for the JS tools

**Primary Dependencies**: none new

**Storage**: none (links live in the URL hash, hand-offs in sessionStorage)

**Testing**: xUnit (Core, Optimizer, Web test projects), `node --test` (`tools/scenario-link`, `tools/gordon`, `tools/i18n`, `.github/scripts`), a browser check

**Target Platform**: Azure App Service (Linux), browsers

**Project Type**: web app + engine library

**Performance Goals**: the Optimizer's run time for the defaults within about 10% of today's (balance purchases allocate a shares array per run; measure)

**Constraints**: bit-identical results for every plan without a money-arriving purchase; Optimizer results bit-identical with no money arriving or no purchases; version-3 link format unchanged

**Scale/Scope**: about 18 source files plus tests and docs; net code removal in Core and the runner

## Constitution Check

| Principle | How this plan meets it |
|---|---|
| I. The goal decides | The Optimizer keeps searching the purchase after money arrives and keeps it only when it raises the 82.5% spend; nothing becomes a user setting. The Strategy Lab never buys annuities: no rerun. |
| II. One engine | The purchase is Core's existing balance purchase (`PurchaseYear`); the Optimizer and the runner only build `PlannedPurchase`s. Removed engine code is removed once. The link/hand-off mapping's date is `MoneyArrival.PurchaseDate`'s rule, presentation only (the server then validates the purchase like any other). |
| III. Tested before it ships | Core, Optimizer, Web and Node tests updated and added; full suites run; browser check. |
| IV. English and Spanish | Reworded and new keys in both files; unused keys removed; review sheet regenerated. |
| V. Paid features in one place | No feature check changes (`annuity`, `annuity-cola`, `inheritance`). |

Gate: passes.

## Project Structure

### Documentation (this feature)

```text
specs/008-no-arrival-annuity-source/
├── spec.md
├── plan.md          # this file
├── quickstart.md
├── tasks.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── PlannedPurchase.cs        # PurchaseSource: TaxDeferred, Brokerage, Roth; PlannedPurchase(Date, Source, Price); no FromBalance
├── RetirementTimeline.cs     # no arrival-paid deduction (PurchasedFrom); PlannedYear(Income, Purchases) without ArrivalPurchasedEach
├── RunSimulator.cs           # Purchases.For: no purchased[i] from ArrivalPurchasedEach
└── MoneyArrival.cs, RunYearDetail.cs  # comments only
MonteCarloSimulation.Optimizer/
├── AnnuityPurchase.cs        # ArrivalOpportunities (no PlannedWith), ApplyArrival -> balance purchase
├── OptimizationModels.cs     # ArrivalOpportunity / AnnuityPurchaseDecision comments
└── SpendingOptimizer.cs      # BuyWithArrival decision Source (comment updates)
MonteCarloSimulation.Web/
├── AnnuityRequest.cs         # paidWith: owned | taxDeferred | brokerage | roth; arrival branches and ArrivalPurchaseDate gone;
│                             # ToAnnuity/ToAnnuities/Validate lose their arrivals parameter
├── RunRequest.cs             # the ToAnnuities and Validate calls (lines ~56 and ~105) drop MoneyArrivals
├── OptimalRequest.cs, OptimizerPurchases.cs  # comments only, where they say "buy with money arriving"
└── wwwroot/
    ├── app.js                # Paid with fixed list; no syncPaidWithOptions/arrivalSource/arrivalPurchaseDate/arrival note;
    │                         # runner Optimize hand-off (arrivalHandoffAnnuities, arrivalAnnuitiesText); old hand-off mapping
    ├── index.html            # the row template's arrival-date note removed; Paid with title reworded
    ├── inputs.js             # arrivals:change dispatch removed once nothing listens (see 5)
    ├── optimal.js / optimal.html  # no arrivalTaken/arrivalRowsChanged; purchase text; hand-off items; heading reworded
    ├── scenario-link.js      # decode maps old 1-3 (mapArrivalPurchase); encode never emits them
    ├── gordon-script.js      # optimized message for a purchase after money arrives
    └── i18n/en.json, es.json
tests: Core.Tests (PlannedPurchaseTests, CashFlowTests, LeanRunTests), Optimizer.Tests/OptimizerTests.cs,
       Web.Tests (RunEndpointTests, PagesTests; RunOptimizeEndpointTests, OptimalEndpointTests and TierAccessTests
       compare against SpendingOptimizer.Optimize and should pass unedited), tools/scenario-link/scenario-link.test.mjs,
       tools/gordon/gordon-script.test.mjs (the full list is under 9)
docs: CLAUDE.md, README.md (lines ~44 and ~52 describe paying with money arriving); docs/i18n-review.csv
```

**Structure Decision**: existing projects and files only.

## Design

### 1. Core: every planned purchase comes from a balance

- `PurchaseSource` loses `MoneyArriving`; `PlannedPurchase(DateOnly Date, PurchaseSource Source, double Price)` loses `ArrivalIndex` and `FromBalance`. Update every use (`grep -rn "FromBalance\|ArrivalIndex\|MoneyArriving" MonteCarloSimulation.Core`). `PurchaseYear.Buy`'s `_ =>` Brokerage default stays correct.
- `RetirementTimeline.Build`: remove `PurchasedFrom` and the deduction that calls it (around line 129), and `PlannedYear.ArrivalPurchasedEach` (third constructor argument, around line 164); arrivals are always deposited in full. `anyFromBalance` becomes `anyPlanned` (allocate `plannedIncome` when any annuity has a `Purchase`; skip it in the plain sums for every planned annuity). Keep the rest of `PlannedYear`.
- `RunSimulator.Purchases.For`: remove `purchased[i] = planned.ArrivalPurchasedEach[i]` and the `share[i] = 1` beside it (around line 398); `AnnuityPurchasedEach` then reports balance purchases only. Remove anything else used only by arrival-paid purchases (follow the compiler).
- `RunYearDetail` fields stay (`AnnuityPurchasedEach`, `AnnuityPurchaseShareEach`, `AnnuityPurchaseTax`). `/api/run` echoes `parameters.annuities[i].purchase`, which loses its `arrivalIndex` and `fromBalance` properties; `app.js` reads only `purchase.source` (and the object's presence), so nothing else follows.
- Bit-identical: for plans with only balance purchases, the removed terms were exact zeros (`amount - 0`, `0 + shares × price`), so they take exactly the same path. Prove it with the existing seeded `CashFlowTests`/`LeanRunTests` balance-purchase cases, which must pass unchanged.
- **Timing (checked against the code)**: an arrival in model year k is deposited at the end of `SimulateYear` for year k (after the year's withdrawals). Its purchase date, `MoneyArrival.PurchaseDate` = January 1 of (plan start year + k + 1), is the first day of model year k + 1 (`ScheduledIn` takes dates in [start, stop), and a model year after the first starts on January 1), so the purchase is scheduled in year k + 1 with `FractionAfter` = that year's whole fraction. `PurchaseYear.Buy` runs right after year k + 1's return, taking `price × (1 + rate × FractionAfter)`, which is the price leaving on January 1 grown to year end, from a balance that already holds the arrival grown the same way. No off-by-one; a row in the plan's last model year has no purchase date before the plan ends (the Optimizer already skips it). The purchase now shows in the year table of calendar year k + 1, not the arrival's year.
- Tests: replace the arrival-paid cases rather than only deleting them, so the new shape is covered:
  - `PlannedPurchaseTests.MoneyArriving_PaysAsItArrives_TheSameInEveryMarket` (theory on kind) becomes a balance purchase from the account the money lands in (Tax Deferred for a Tax Deferred row, Brokerage for after-tax) dated 2033-01-01: the arrival year (2032) reports the full $1,000,000 arrived and no purchase; 2033 reports the purchase and its share; the Tax Deferred case buys in full on every seed (Tax Deferred holds it); the Brokerage case's share is `AnnuityPurchaseShareEach` (may be below 1, see 2).
  - `CashFlowTests.EveryYear_WithAPlannedPurchase_...`: `Purchases()` enumerates `PurchaseSource`, so it shrinks by itself; drop the `MoneyArriving` date and `ArrivalIndex` ternaries, keep the March 2033 balance cases' numbers, and add one Brokerage case dated 2033-01-01 (right after the year-5 arrival) as an extra theory row.
  - `LeanRunTests.WithArrivalPurchase`: keep the household, but make the purchase `new PlannedPurchase(date, PurchaseSource.Brokerage, 300_000)` (the shape the Optimizer now builds); update its comment in `Survives_MatchesSimulate_OutcomeAndFinalBalances`.

### 2. Optimizer: the purchase after money arrives, from the account it landed in

- `AnnuityPurchase.ArrivalOpportunities(template, options)`: as today, but `available = arrival.Amount` (`PlannedWith` goes); keep the date (`arrival.PurchaseDate(template.RetirementDate)`), the `date < end` check, the step check, `funding` from the row's kind, and #124's `ColaAllowed`. A scenario's own balance purchase from the same account on or after that date isn't subtracted: the engine buys in row order and the later one buys only the share left, which the screen and search measure.
- `ApplyArrival(template, opportunity, amount, cola)`: the added annuity's `Purchase` becomes `new PlannedPurchase(opportunity.Date, opportunity.Funding == AnnuityFunding.TaxDeferred ? PurchaseSource.TaxDeferred : PurchaseSource.Brokerage, amount)`. `MonthlyPayment`, `FirstPayment = opportunity.Date`, `Basis` (0 for Tax Deferred, the price otherwise) and `AnnualIncrease` stay. The engine now takes the price from that balance in each market on that date (buying a share when it's short) and, for Brokerage, pays the sale's gains tax: that's the intended change.
- **What the engine will do with it (expected, not a bug)**: `PurchaseYear.Buy` lets Brokerage spend only `Brokerage × (1 − 0.20 × gain fraction)` on a purchase, keeping room for the sale's tax. A candidate as large as the whole arrival, when Brokerage holds little else, therefore buys a little under 100% in markets that rose that year (about 98% after a 10% year), and less where earlier years spent Brokerage down. The sale realizes Brokerage's average gain fraction, older gains included, not only the arrival's growth. A Tax Deferred purchase moves without tax or age gate and buys in full whenever Tax Deferred holds the price. The Optimizer measures all of this in its screen and full search; the decision still reports the full `Amount` and `MonthlyPayment`, and the runner's year table says when a run bought only part (`runner.money.boughtPart`).
- `ArrivalCandidates`, the stage's screening and finalists, `ArrivalSteps`/`TotalSteps` and `MaxAnnuities` handling are unchanged (same candidates, so the same step counts: 65 for the defaults).
- `AnnuityPurchaseDecision` for these purchases: keep `PurchaseDate` and `ArrivalIndex` (the row the purchase follows, for wording), and `Source` = `new AnnuitySource(opportunity.Funding, 0, 0, 0, 0, 0, 0)` as today (it takes nothing from the balances entered for the plan start date, which is what `Source` describes and what the pages lower). Rename nothing in the JSON (`arrivalPurchases`, `arrivalIndex`, `purchaseDate`, `source.funding`) to keep the response shape; update comments to say "bought after money arrives, from the account it landed in".
- Update class and method comments in `AnnuityPurchase.cs`, `OptimizationModels.cs`, `SpendingOptimizer.cs`.
- Tests (`OptimizerTests.cs`), by name:
  - `ArrivalOpportunities_AreTheArrivalsThatCanBuy_InDateOrder_WithWhatsLeftOfEach`: the "already plans with that money" block becomes a scenario with a planned Brokerage purchase on 2039-01-01, and `Available` is the row's full 500,000 (rename the test's tail accordingly). `ArrivalOpportunity` constructions carry #124's `ColaAllowed`.
  - `ApplyArrival_AddsAPlannedPurchasePaidWithThatMoney_...` (rename): expects `new PlannedPurchase(date, PurchaseSource.Brokerage, 300_000)` for after-tax and `PurchaseSource.TaxDeferred` for the Tax Deferred opportunity; arrivals unchanged.
  - `AnArrivalPurchase_RunsInTheEngine_AsTheMoneyArrives` (rename): the arrival year reports the full 500,000 arrived and no purchase; the next year reports `AnnuityPurchasedEach[0] = 300_000 × share` and income `2_100 × 12 × share`, with `share = AnnuityPurchaseShareEach[0]` in (0, 1].
  - `AGoodRate_BuysWithTheArrivingMoney_...`, `TaxDeferredMoneyArriving_BuysAQualifiedAnnuity`, `TheCap_StopsTheLaterArrivalsStage_...`: should still hold (they compare with the purchase's own search); also assert the kept plan's last annuity has `Purchase.Source` Brokerage / TaxDeferred. If one no longer keeps a purchase, raise the test's rate rather than weaken it, and say why.
  - Unchanged: `WithoutArrivalRates_...`, `APoorRate_BuysNothingWithTheArrivingMoney`, `EachArrivalAddsAScreenAndTwoFinalists_...` (step counts), `ThreeAnnuities_LeaveNoPurchaseToWeigh`.
  - Re-read any figure for the defaults' arrival stage (the $1M in year 10) from a real Release run; don't guess.

### 3. Server

- `AnnuityRequest.ParsedPaidWith`: `owned`/missing → none; `taxDeferred`, `brokerage`, `roth` → that source; anything else (including `arrival1`-`arrival3`) invalid. Drop the arrival index from the tuple.
- `AnnuityRequest.Validate`: the invalid message becomes "Must be Already owned, Tax Deferred, Brokerage or Roth."; remove the money-arriving checks (no money, overdrawn, arrives too late), `spentFromArrival` and the arrival date path; every planned row uses its entered `PurchaseDate`. #124's COLA check keeps only the Tax Deferred balance case (its arrival-kind branch goes). `arrivals` is then unused: drop the parameter and update `RunRequest.Validate`'s call.
- `ToAnnuity`/`ToAnnuities`: remove arrival handling and their `arrivals` parameter (update `RunRequest.ToParameters`' call); `preTax` is just `from == PurchaseSource.TaxDeferred`. Remove `ArrivalPurchaseDate` (no other caller; the Optimizer uses `MoneyArrival.PurchaseDate`). Update the class comment.
- en.json/es.json: change `server.annuityPaidWith` to the new English (and its Spanish), and remove `server.annuityArrivalEmpty`, `server.annuityArrivalOverdrawn`, `server.annuityArrivalTooLate`. (The i18n test only requires a template for each message the server can still send; `server.*` keys aren't checked for use, so stale ones would linger silently.)
- Tests:
  - `RunEndpointTests.AnUnknownPaidWith_IsA400`: the new message; add `arrival1` (and `arrival3`) as unknown values → 400 on `annuities[0].paidWith`.
  - Delete `RunEndpointTests.MoneyArriving_BuysOnJanuaryFirstAfterItArrives`, `MoneyArrivingThatIsMissingOrOverdrawn_IsA400` and `MoneyArrivingInThePlansLastYear_IsTooLateToBuy`; add one test: an after-tax row in year 10 and a Brokerage purchase dated 2038-01-01 → 200, the 2037 year reports the full arrival, the 2038 year the purchase, and the echoed purchase's source is `Brokerage`.
  - Delete or convert #124's Web test of a Tax Deferred money-arriving row with a COLA purchase before 59½ (it becomes a `paidWith` 400); keep its Tax Deferred balance cases.
  - `/api/run/optimize` with `arrival1` → 400 (`RunOptimizeEndpointTests`, one small test).
  - `RunOptimizeEndpointTests`, `OptimalEndpointTests` and `TierAccessTests` only check that the arrival stage is weighed and that the stream equals `SpendingOptimizer.Optimize`'s result; they build no arrival-paid purchase and should pass unedited. Run them; fix only comments that say "buy with the money".

### 4. Scenario runner (`app.js`, `index.html`)

- Paid with is the fixed list in the row template (Already owned, Tax Deferred, Brokerage, Roth). Remove `arrivalSource`, `arrivalPurchaseDate`, `syncPaidWithOptions`, the `.annuity-arrival-date` note (template and code), and the tax-source box's arrival case (`.annuity-tax-source` ticked only for `taxDeferred`). `purchaseDateOf(row)` returns the Retire On date for owned, else the entered purchase date.
- Call sites of `syncPaidWithOptions`: `addAnnuityRow` calls `updateAnnuityRow(row)` instead; the `i18n:change` listener keeps only `renumberAnnuities()`; the `arrivals:change` listener goes entirely (its `refreshAnnuityRate` was only for an arrival purchase's date).
- #124's `updateColaRule(row)`: drop its money-arriving branch (Tax Deferred is only `paidWith(row) === 'taxDeferred'`).
- Index.html's Paid with `title` ("…, or with money arriving.") is reworded to "Already owned, or bought later with Tax Deferred, Brokerage or Roth money." and its Spanish `runner.annuity.paidWithTitle` in es.json follows.
- `purchaseSource(purchase)` in the year table: remove the arrival default case (Brokerage stays its own case).
- **The runner's own Optimize** (`applyOptimized` → `arrivalHandoffAnnuities(optimum)`): each entry gets `paidWith: purchase.source?.funding === 'TaxDeferred' ? 'taxDeferred' : 'brokerage'`, `purchaseDate`, and a new `arrival: purchase.arrivalIndex + 1` (the row it follows, for wording only).
- **Hand-off note** (`arrivalAnnuitiesText`): select the purchases after money arrives by `a.arrival` (not `a.paidWith`), and read the account from `paidWith`; `runner.handoff.arrivalAnnuity` reworded: "It also plans a {amount} annuity bought from {account} on {date}, after money arriving {n}, paying {payment}/month{cola}: the Annuity tab shows it." (`{account}` from `runner.purchase.source.brokerage`/`.taxDeferred` or new short keys; check the Spanish reads well).
- **Optimal page hand-off** (`applySimulatorHandoff`): version 3 stays. Map each annuity through `ScenarioLink.mapArrivalPurchase(annuity, { retirementDate: h.retirementDate, moneyArrivals: arrivalsOf(h) })` before anything else reads `h.annuities` (old stored hand-offs); `h.annuity = h.annuities.find((a) => !a.paidWith)` still finds the plan-start purchase (it has no `paidWith`). Drop the "rows first" comment's reason (order no longer matters, but keep the order).
- `fillAnnuityRow` already fills `paidWith` and `purchaseDate` for a balance source; only its comment about money-arriving rows goes. A value it doesn't know still opens as owned, which is why the mapping must run before it.

### 5. Optimal page (`optimal.js`, `optimal.html`)

- Remove `arrivalTaken`, the lowering of money-arriving rows in `applyPurchase`, the add-back in `readRequest` (`moneyArrivals` is just `Inputs.readMoneyArrivals(optimalForm)`), `renderArrivalNotes` and its `.arrival-purchase-note`s, `optimal.arrivalPurchaseNote`, `arrivalRowsChanged`, `bought.rows` and the `arrivals:change` listener (nothing is added back any more, so nothing can double-count). `taken` for the balances on the plan start date stays.
- With no listener left on either page, remove `Inputs.arrivalsChanged` and its `arrivals:change` dispatch from `inputs.js` (no test references it), and its mention in CLAUDE.md.
- `arrivalPurchaseText(purchase)`: reword `optimal.purchase.arrival` / `optimal.purchase.arrivalTaxDeferred`: "Buy a {amount} annuity from Brokerage / Tax Deferred on {date}, after the money in row {n} arrives", payment, COLA, and the future-rate sentence. Say nothing new about a partial purchase (the decision is the full amount).
- `#bought-arrivals` keeps showing them; its heading (`optimal.annuity.arrivalsHeading`, static in optimal.html with Spanish in es.json) becomes "Bought after money arrives". `PagesTests.OptimalPage_InputsAreTabbedLikeTheScenarioRunner_...` matches its markup with `[^<]+`, so only the key and structure must stay.
- Hand-off items (around line 520): `paidWith: purchase.source?.funding === 'TaxDeferred' ? 'taxDeferred' : 'brokerage'`, `purchaseDate`, `arrival: purchase.arrivalIndex + 1`; update the comment above `annuities`.

### 6. Old links and hand-offs

- One pure helper in `scenario-link.js`, `ScenarioLink.mapArrivalPurchase(annuity, request)` (exported for app.js and tests): for an annuity whose `paidWith` is `arrival1`-`arrival3`, look up that money-arriving row in `request.moneyArrivals`; if present with a whole, non-negative `years`, return the annuity with `paidWith` `brokerage` (after-tax, or a missing kind) or `taxDeferred` (Tax Deferred), `purchaseDate` = January 1 of (plan start year + row years + 1) as `yyyy-mm-dd` (exactly `MoneyArrival.PurchaseDate`), and `arrival: n`; if the row is missing, `paidWith: 'owned'` and `purchaseDate: null`. Any other annuity is returned as it is.
- `decode`: both version 2 and version 3 links can hold `1`-`3` (`decodeV2` reads both), so `decodeV2` maps its annuities through the helper after reading them; version 1 never had them. The decoded annuity gains the `arrival` field only when mapped.
- `encode`: `ANNUITY_FIELDS` keeps reading `1`-`3` (the map used by `read` must still contain them), but `annuityValue('paidWith')` writes only `owned`/`taxDeferred`/`brokerage`/`roth`, anything else as `owned`. Simplest: keep `PAID_WITH` with all seven letters for reading and add `const WRITABLE = ['owned', ...BALANCE_SOURCES]` for `annuityValue`. The `arrival` field is never encoded.
- `app.js` hand-off reading maps each annuity the same way before filling (see 4); shared links get it from `decode`.
- Tests (`tools/scenario-link/scenario-link.test.mjs`):
  - New: an old link built from values with `1` (after-tax row, years 10, plan start 2027 → `2038-01-01`, `brokerage`), with `2` on a Tax Deferred row (`taxDeferred`), with `3` and only two rows (`owned`, no date), as both `s=2.` and `s=3.` hashes; price, payment, type, COLA and DIA start unchanged.
  - Change `a request survives the round trip, with 0 to 3 arrivals and 0 to 3 annuities`: its third annuity uses `paidWith: 'arrival2'`, which no longer round-trips; make it a balance purchase (for example `taxDeferred` with a purchase date).
  - Change `a planned purchase keeps what pays for it, and a purchase date only for a balance`: only the four writable values round-trip; an `arrivalN` request encodes as `o` with no date.
  - `PINNED_V3`, the version 2 and version 1 pins hold no money-arriving purchase and must still decode unchanged.

### 7. Gordon (`gordon-script.js`)

- `optimumLines`: select the purchases after money arrives by `p.arrival` (not `p.paidWith`), name the row from `p.arrival` and the account from `p.paidWith`; reword `gordon.optimized.arrivalAnnuity` ("It also plans a {amount} annuity bought from {account} in {date}, after money arriving {n}, paying {payment} a month{cola}. …"). Update `tools/gordon/gordon-script.test.mjs`'s test `"Find the most I can safely spend" leaves the spend to Optimize, which runs instead of Run` (its `bought` object gets `paidWith: 'brokerage'`, `arrival: 1`, and the expected values).

### 8. Text, docs

- en.json/es.json: remove `runner.annuity.paidWith.arrival`, `runner.annuity.arrivalDate`, `runner.purchase.source.arrival`, `optimal.arrivalPurchaseNote`, `server.annuityArrivalEmpty`, `server.annuityArrivalOverdrawn`, `server.annuityArrivalTooLate`; reword `optimal.purchase.arrival`, `optimal.purchase.arrivalTaxDeferred`, `runner.handoff.arrivalAnnuity`, `gordon.optimized.arrivalAnnuity`, `server.annuityPaidWith`; in es.json also the HTML-sourced `runner.annuity.paidWithTitle` and `optimal.annuity.arrivalsHeading`; add keys only if needed. `node tools/i18n/review-sheet.mjs`. The i18n test fails on any key left unused (except `server.*`) and on es.json keys no page uses.
- CLAUDE.md: every passage about paying with money arriving (Scenario runner Annuity tab "Paid with" list, `syncPaidWithOptions` and `arrivals:change`; the Optimizer's "Money arriving buys too" paragraph, re-based (a balance purchase from the account the money landed in, the 20% gains reserve and the Brokerage sale's tax now apply); the Optimal page's `arrivalTaken`/`.arrival-purchase-note`/`arrivalRowsChanged`; hand-off `paidWith: arrivalN` → `brokerage`/`taxDeferred` plus `arrival`; shared links' `paidWith` letters (`1`-`3` read only, mapped); Gordon's `gordon.optimized.arrivalAnnuity`; Core's planned purchases paragraph (`PurchaseSource.MoneyArriving`, `PlannedYear.ArrivalPurchasedEach`, `AnnuityRequest.ArrivalPurchaseDate`, the money-arriving validation); re-measure and update the Optimizer run-time sentence for the defaults' arrival stage).
- README.md: line ~44 (the runner's annuity paid "or money arriving on the January 1 after it arrives") and line ~52 (the Optimizer "weighs buying a SPIA with each money arriving row … one bought with money arriving as a planned purchase paid with that row").

### 9. Tests whose expectations change

- Core: `PlannedPurchaseTests.MoneyArriving_PaysAsItArrives_TheSameInEveryMarket`; `CashFlowTests.EveryYear_WithAPlannedPurchase_WithdrawalsLessTaxes_AreStillTheMoneyTheYearUsed` (its data); `LeanRunTests.Survives_MatchesSimulate_OutcomeAndFinalBalances` (the `WithArrivalPurchase` household).
- Optimizer (`OptimizerTests`): `ArrivalOpportunities_AreTheArrivalsThatCanBuy_InDateOrder_WithWhatsLeftOfEach`, `ApplyArrival_AddsAPlannedPurchasePaidWithThatMoney_AndKeepsTheAnnuitiesAlreadyThere`, `AnArrivalPurchase_RunsInTheEngine_AsTheMoneyArrives`; results (not code) may move in `AGoodRate_BuysWithTheArrivingMoney_...`, `TaxDeferredMoneyArriving_BuysAQualifiedAnnuity`, `TheCap_StopsTheLaterArrivalsStage_OnceAPurchaseFillsThePlan`.
- Web: `RunEndpointTests.AnUnknownPaidWith_IsA400`, `MoneyArriving_BuysOnJanuaryFirstAfterItArrives`, `MoneyArrivingThatIsMissingOrOverdrawn_IsA400`, `MoneyArrivingInThePlansLastYear_IsTooLateToBuy`, and #124's arrival COLA test; `PagesTests.ScenarioRunner_AnnuityTab_HasItsDefaultsAndNotes` (it pins `<p class="annuity-arrival-date subgroup-hint" hidden></p>` and says app.js adds arrival options).
- Node: `scenario-link.test.mjs` (the two tests in 6); `gordon-script.test.mjs` (the test in 7); `i18n.test.mjs` passes once keys and the review sheet are updated.

## Complexity Tracking

None. The change removes code; the only new logic is the link/hand-off mapping helper.

## Review notes (2026-12-18)

A review against the code before implementation. Changes made to this plan, and why:

- **Engine timing confirmed** (section 1): the arrival is deposited at the end of model year k and the January 1 purchase falls in model year k + 1 with a whole year's `FractionAfter`, so the balance holds the arrived money; no off-by-one. Added that the purchase now shows in the next calendar year's row, and that `/api/run`'s echoed `purchase` loses `arrivalIndex`/`fromBalance`.
- **Partial purchases are common, not rare** (section 2): `PurchaseYear.Buy` keeps Brokerage room for 20% of its gain fraction, so a full-arrival Brokerage candidate buys slightly under 100% in rising markets even when nothing was spent, and the sale realizes Brokerage's average gain, older gains included. Documented as expected; the Optimizer measures it.
- **Lean mode** supports balance purchases already (`Run` is shared; `LeanRunTests.WithPlannedPurchases`), so the Optimizer's searches need no change. `LeanRunTests`' arrival household is converted to the Optimizer's new shape rather than deleted.
- **Missed call sites added**: `RunRequest.cs` (both `ToAnnuities` and `Validate` take the arrivals today); `AnnuityRequest.ArrivalPurchaseDate` and app.js `arrivalPurchaseDate` removed; `addAnnuityRow` and the `i18n:change` listener call `syncPaidWithOptions`; app.js's own `arrivalHandoffAnnuities` (the runner's Optimize) builds `paidWith: arrivalN` too; #124's arrival branches in `updateColaRule` and `Validate`; `inputs.js`'s `arrivals:change` dispatch; the Paid with `title` and the Optimal heading, both HTML-sourced keys in es.json; README lines 44 and 52.
- **Identifying the purchases after money arrives**: app.js and Gordon picked them by `paidWith` being set; with `paidWith` now a balance, they select by the new `arrival` field instead, and the mapping helper sets `arrival` on old purchases.
- **Links**: version 2 links can hold `1`-`3` too (same annuity fields), so the mapping runs in `decodeV2` for both versions; `PAID_WITH` must keep the letters for reading while encoding writes only the four values; the mapping checks the row's years are whole. The mapping's date matches `MoneyArrival.PurchaseDate` exactly. Two existing scenario-link tests use `arrival` values and must change.
- **Tests corrected**: `TierAccessTests`, `RunOptimizeEndpointTests` and `OptimalEndpointTests` have no arrival-paid purchase tests (they compare the stream with `SpendingOptimizer.Optimize` and should pass unedited); the tests that do change are listed by name in section 9, including `RunEndpointTests.AnUnknownPaidWith_IsA400` and `PagesTests.ScenarioRunner_AnnuityTab_HasItsDefaultsAndNotes`, which the plan had missed.
- **Server templates**: named the three `server.annuityArrival*` templates to remove; the i18n test doesn't flag unused `server.*` keys, so they would otherwise stay.
