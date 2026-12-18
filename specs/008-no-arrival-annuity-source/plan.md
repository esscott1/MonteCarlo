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

**Scale/Scope**: about 15 source files plus tests and docs; net code removal in Core and the runner

## Constitution Check

| Principle | How this plan meets it |
|---|---|
| I. The goal decides | The Optimizer keeps searching the purchase after money arrives and keeps it only when it raises the 82.5% spend; nothing becomes a user setting. The Strategy Lab never buys annuities: no rerun. |
| II. One engine | The purchase is Core's existing balance purchase (`PurchaseYear`); the Optimizer and the runner only build `PlannedPurchase`s. Removed engine code is removed once. |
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
├── RetirementTimeline.cs     # no arrival-paid deduction; PlannedYear without ArrivalPurchasedEach
└── RunSimulator.cs           # no arrival-paid branch (purchased[i] from ArrivalPurchasedEach)
MonteCarloSimulation.Optimizer/
├── AnnuityPurchase.cs        # ArrivalOpportunities (no PlannedWith), ApplyArrival -> balance purchase
├── OptimizationModels.cs     # ArrivalOpportunity / AnnuityPurchaseDecision comments
└── SpendingOptimizer.cs      # BuyWithArrival decision Source (comment updates)
MonteCarloSimulation.Web/
├── AnnuityRequest.cs         # paidWith: owned | taxDeferred | brokerage | roth; arrival branches gone
├── OptimalRequest.cs         # comments only, if they mention paying with the money
└── wwwroot/
    ├── app.js                # Paid with fixed list; no syncPaidWithOptions/arrivalSource/arrival note; hand-off mapping
    ├── index.html            # the row template's arrival-date note removed
    ├── optimal.js / optimal.html  # no arrivalTaken; purchase text; hand-off items
    ├── scenario-link.js      # decode maps old 1-3; encode never emits them
    ├── gordon-script.js      # optimized message for a purchase after money arrives
    └── i18n/en.json, es.json
tests: Core.Tests (PlannedPurchaseTests, CashFlowTests, LeanRunTests), Optimizer.Tests/OptimizerTests.cs,
       Web.Tests (RunEndpointTests, RunOptimizeEndpointTests, OptimalEndpointTests, PagesTests, TierAccessTests),
       tools/scenario-link/scenario-link.test.mjs, tools/gordon/gordon-script.test.mjs
docs: CLAUDE.md, README if it mentions paying with money arriving; docs/i18n-review.csv
```

**Structure Decision**: existing projects and files only.

## Design

### 1. Core: every planned purchase comes from a balance

- `PurchaseSource` loses `MoneyArriving`; `PlannedPurchase(DateOnly Date, PurchaseSource Source, double Price)` loses `ArrivalIndex` and `FromBalance`. Update every use (`grep -rn "FromBalance\|ArrivalIndex\|MoneyArriving" MonteCarloSimulation.Core`).
- `RetirementTimeline.Build`: remove the loop that lowers an arrival's deposit by the purchases paid with it (around line 178) and `PlannedYear.ArrivalPurchasedEach`; arrivals are always deposited in full (as they are today for plans without such purchases). Keep the rest of `PlannedYear`.
- `RunSimulator`: remove the branch reporting `purchased[i] = planned.ArrivalPurchasedEach[i]` (around line 398); `AnnuityPurchasedEach` then reports balance purchases only. Remove anything else used only by arrival-paid purchases (follow the compiler).
- `RunYearDetail` fields stay (`AnnuityPurchasedEach`, `AnnuityPurchaseShareEach`, `AnnuityPurchaseTax`).
- Bit-identical: plans without an arrival-paid purchase take exactly the same path. Prove it with the existing seeded `CashFlowTests`/`LeanRunTests` balance-purchase cases, which must pass unchanged, and by keeping their numbers.
- Tests: delete the arrival-paid cases in `PlannedPurchaseTests`, `CashFlowTests`, `LeanRunTests`; keep (or add, if missing) a case of a Brokerage purchase dated January 1 after an after-tax arrival, checking that the arrival is deposited in full and the price comes out of Brokerage.

### 2. Optimizer: the purchase after money arrives, from the account it landed in

- `AnnuityPurchase.ArrivalOpportunities(template, options)`: as today, but `available = arrival.Amount` (no `PlannedWith`, which goes); keep the date (`arrival.PurchaseDate(template.RetirementDate)`), the `date < end` check, the step check, `funding` from the row's kind, and #124's `ColaAllowed`.
- `ApplyArrival(template, opportunity, amount, cola)`: the added annuity's `Purchase` becomes `new PlannedPurchase(opportunity.Date, opportunity.Funding == AnnuityFunding.TaxDeferred ? PurchaseSource.TaxDeferred : PurchaseSource.Brokerage, amount)`. `MonthlyPayment`, `FirstPayment = opportunity.Date`, `Basis` (0 for Tax Deferred, the price otherwise) and `AnnualIncrease` stay. The engine now takes the price from that balance in each market on that date (buying a share when it's short) and, for Brokerage, pays the sale's gains tax: that's the intended change.
- `ArrivalCandidates`, the stage's screening and finalists, `ArrivalSteps`/`TotalSteps` and `MaxAnnuities` handling are unchanged.
- `AnnuityPurchaseDecision` for these purchases: keep `PurchaseDate` and `ArrivalIndex` (the row the purchase follows, for wording), and `Source` = `new AnnuitySource(opportunity.Funding, …)` as today. Rename nothing in the JSON (`arrivalPurchases`, `arrivalIndex`, `purchaseDate`, `source.funding`) to keep the response shape; update comments to say "bought after money arrives, from the account it landed in".
- Update class and method comments in `AnnuityPurchase.cs`, `OptimizationModels.cs`, `SpendingOptimizer.cs`.
- Tests (`OptimizerTests.cs`): update the arrival tests to expect a balance purchase (`Purchase.Source` Brokerage for an after-tax row, TaxDeferred for a Tax Deferred row, no `ArrivalIndex`); `ArrivalOpportunities` ignores the template's other planned purchases; with no money arriving or no options the result is unchanged (existing tests). Re-read any pinned figure for the defaults' arrival stage (the $1M in year 10) from a real Release run; don't guess.

### 3. Server

- `AnnuityRequest.ParsedPaidWith`: `owned`/missing → none; `taxDeferred`, `brokerage`, `roth` → that source; anything else (including `arrival1`-`arrival3`) invalid. Drop the arrival index from the tuple.
- `AnnuityRequest.Validate`: the invalid message becomes "Must be Already owned, Tax Deferred, Brokerage or Roth."; remove the money-arriving checks (no money, overdrawn, arrives too late) and the arrival date path; every planned row uses its entered `PurchaseDate`. #124's COLA check keeps only the Tax Deferred balance case. If `arrivals` is no longer needed by `Validate`, drop the parameter and update the caller.
- `ToAnnuities`/`ArrivalPurchaseDate`: remove arrival handling; keep `ArrivalPurchaseDate` only if still used (the Optimizer side uses `MoneyArrival.PurchaseDate` directly).
- Update the `server.*` template for the paidWith message in `en.json`/`es.json` to the new English, so translation still matches; remove templates for the removed messages.
- Tests (`RunEndpointTests`, `RunOptimizeEndpointTests`, `TierAccessTests`): `paidWith: arrival1` → 400 on `annuities[0].paidWith`; remove tests of arrival-paid purchases; keep balance-purchase tests. Check `OptimalEndpointTests` for hand-off/arrival expectations and update from real runs.

### 4. Scenario runner (`app.js`, `index.html`)

- Paid with is the fixed list in the row template (Already owned, Tax Deferred, Brokerage, Roth). Remove `syncPaidWithOptions`, `arrivalSource`, the `.annuity-arrival-date` note (template and code), the `arrivals:change` listener's annuity work (keep the listener only if it does something else), and the tax-source box's arrival case (`.annuity-tax-source` ticked only for `taxDeferred`). `purchaseDateOf(row)` returns the entered purchase date for a balance source.
- `purchaseSource(purchase)` in the year table: remove the arrival default case.
- **Hand-off** (`applySimulatorHandoff`, `annuitiesOf`, around lines 1540-1625): accept version 3 hand-offs whose annuity has `paidWith: arrivalN` by mapping them (see 6); the runner's Optimize note for a purchase after money arrives reads a new optional `arrival` field (1-based row number) on the annuity, with `paidWith` `brokerage`/`taxDeferred` and `purchaseDate` (`runner.handoff.arrivalAnnuity` reworded: "Annuity N: bought from Brokerage on {date}, after money arriving {n}…"). Both the runner's own Optimize and the Optimal page's hand-off produce this shape.
- `fillAnnuityRow`: fill `paidWith` and `purchaseDate` for any balance source (already does for balances; check).

### 5. Optimal page (`optimal.js`, `optimal.html`)

- Remove `arrivalTaken` and the lowering of money-arriving rows, the `.arrival-purchase-note`s and `optimal.arrivalPurchaseNote`, and `arrivalRowsChanged`'s add-back logic (keep clearing `bought.arrivals` when rows change only if still needed). `readRequest` no longer adds anything back to arrival rows (`taken` for the balances on the plan start date stays).
- `arrivalPurchaseText(purchase)`: reword `optimal.purchase.arrival` / `optimal.purchase.arrivalTaxDeferred`: bought from Brokerage / Tax Deferred on {date}, after money arriving {n}, payment, COLA, and the future-rate sentence.
- `#bought-arrivals` list keeps showing them.
- Hand-off items (around line 520): `paidWith: purchase.source.funding === 'TaxDeferred' ? 'taxDeferred' : 'brokerage'`, `purchaseDate`, `arrival: purchase.arrivalIndex + 1`.

### 6. Old links and hand-offs

- One pure helper in `scenario-link.js`, `ScenarioLink.mapArrivalPurchase(annuity, request)` (exported for app.js and tests): for an annuity whose `paidWith` is `arrival1`-`arrival3`, look up that money-arriving row in `request.moneyArrivals`; if present, return the annuity with `paidWith` `brokerage` (after-tax) or `taxDeferred` (Tax Deferred) and `purchaseDate` = January 1 of (plan start year + row years + 1) as `yyyy-mm-dd`; if missing, `paidWith: 'owned'` and no purchase date.
- `decode`: version 3 (and any older version that could hold `1`-`3`) maps decoded annuities through it. `encode`: `PAID_WITH` keeps the letters for decoding but encoding an `arrivalN` throws or never happens (the page can't produce one); simplest: keep `1`-`3` in the decode map only.
- `app.js` hand-off reading maps each annuity the same way before filling.
- Tests (`tools/scenario-link/scenario-link.test.mjs`): the pinned version-3 link with a money-arriving purchase (if one exists; else add one built with the old encoder's letters) decodes to Brokerage / Tax Deferred on the right date; a missing row → owned; round-trip of a new link unchanged.

### 7. Gordon (`gordon-script.js`)

- The Optimize report line for a purchase after money arrives (`gordon.optimized.arrivalAnnuity`) reads the hand-off's `arrival` field and its account; reword the key ("bought from Brokerage on {date}, after money arriving {n}"). Update `tools/gordon/gordon-script.test.mjs` expectations.

### 8. Text, docs

- en.json/es.json: remove `runner.annuity.paidWith.arrival`, `runner.annuity.arrivalDate`, `runner.purchase.source.arrival`, `optimal.arrivalPurchaseNote` and any server templates for removed messages; reword `optimal.purchase.arrival`, `optimal.purchase.arrivalTaxDeferred`, `runner.handoff.arrivalAnnuity`, `gordon.optimized.arrivalAnnuity`, the paidWith server template; add keys only if needed. `node tools/i18n/review-sheet.mjs`. Check `PagesTests` and the i18n test for pinned keys.
- CLAUDE.md: every passage about paying with money arriving (Scenario runner Annuity tab "Paid with" list and `syncPaidWithOptions`/`arrivals:change`; the Optimizer's "Money arriving buys too" paragraph, re-based; the Optimal page's `arrivalTaken`/`.arrival-purchase-note`; hand-off `paidWith: arrivalN`; shared links `paidWith` letters; Gordon's `gordon.optimized.arrivalAnnuity`; Core's planned purchases paragraph (`PurchaseSource.MoneyArriving`, `PlannedYear.ArrivalPurchasedEach`, `AnnuityRequest.ArrivalPurchaseDate`); re-measure and update the Optimizer run-time sentence for the defaults' arrival stage).
- README: if it describes paying with money arriving.

## Complexity Tracking

None. The change removes code; the only new logic is the link/hand-off mapping helper.
