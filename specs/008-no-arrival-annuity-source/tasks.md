# Tasks: Remove "money arriving" as a way to pay for an annuity

**Input**: Design documents from `specs/008-no-arrival-annuity-source/` (spec.md, plan.md, quickstart.md)

**Tests**: wanted (the constitution requires tests that pin new behaviour). Plan section 9 lists every existing test whose expectations change.

**Format**: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Build in Release, run the full test suites to confirm the starting point (this branch includes #124's implementation; if it doesn't yet, stop), and run the Optimizer's defaults once in Release to note the run time and the arrival stage's result

## Phase 2: Foundational - the engine pays only from balances (blocks all stories)

- [X] T002 Remove `PurchaseSource.MoneyArriving`, `PlannedPurchase.ArrivalIndex` and `FromBalance` in MonteCarloSimulation.Core/PlannedPurchase.cs, and the arrival-paid paths in MonteCarloSimulation.Core/RetirementTimeline.cs (`PurchasedFrom`, the deposit deduction, `PlannedYear.ArrivalPurchasedEach`; `anyFromBalance` becomes `anyPlanned`) and MonteCarloSimulation.Core/RunSimulator.cs (`Purchases.For`); update comments there and in MoneyArrival.cs and RunYearDetail.cs
- [X] T003 Update Core tests (plan section 1): convert `PlannedPurchaseTests.MoneyArriving_PaysAsItArrives_TheSameInEveryMarket` to a balance purchase on 2033-01-01 from the account the money lands in (arrival in full in 2032, purchase reported in 2033); in `CashFlowTests` drop the `MoneyArriving` ternaries and add a Brokerage case dated 2033-01-01; make `LeanRunTests.WithArrivalPurchase` a Brokerage purchase; every balance-purchase case keeps its numbers; Core tests pass

**Checkpoint**: commit `#125 Core: planned annuities are paid from a balance only`

## Phase 3: User Story 2 - The Optimizer buys after money arrives, from the account it landed in (P1)

(Before US1 because the server and pages consume its output.)

- [ ] T004 [US2] In MonteCarloSimulation.Optimizer/AnnuityPurchase.cs: `ArrivalOpportunities` uses the row's full amount (remove `PlannedWith`); `ApplyArrival` adds a balance `PlannedPurchase` (Brokerage for after-tax, TaxDeferred for Tax Deferred) on the opportunity's date; comments
- [ ] T005 [US2] Update comments in MonteCarloSimulation.Optimizer/OptimizationModels.cs and SpendingOptimizer.cs (decision fields kept: `PurchaseDate`, `ArrivalIndex`, `Source` of zeros but its funding), and in MonteCarloSimulation.Web/OptimalRequest.cs and OptimizerPurchases.cs where they say "buy with money arriving"
- [ ] T006 [US2] Update MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs (plan section 2, by test name): opportunities ignore the template's planned purchases; `ApplyArrival` builds a Brokerage / TaxDeferred `PlannedPurchase`; the engine test reports the arrival in full and the purchase (with its share) the next year; kept purchases have the right `Purchase.Source`; step counts unchanged; any figure for the defaults' arrival stage re-read from a real Release run
- [ ] T007 [US2] In MonteCarloSimulation.Web/wwwroot/optimal.js and optimal.html: remove `arrivalTaken`, the row lowering in `applyPurchase`, the add-back in `readRequest`, `renderArrivalNotes`/`.arrival-purchase-note`, `arrivalRowsChanged`, `bought.rows` and the `arrivals:change` listener; reword `arrivalPurchaseText`'s keys; hand-off items use `paidWith` brokerage/taxDeferred, `purchaseDate` and `arrival`; the `#bought-arrivals` heading reads "Bought after money arrives"
- [ ] T008 [US2] In MonteCarloSimulation.Web/wwwroot/app.js, the runner's own Optimize: `arrivalHandoffAnnuities` builds the same shape as T007 (`paidWith` brokerage/taxDeferred, `purchaseDate`, `arrival`); `arrivalAnnuitiesText` selects by `arrival` and names the account (`runner.handoff.arrivalAnnuity` reworded)
- [ ] T009 [US2] In MonteCarloSimulation.Web/wwwroot/gordon-script.js: `optimumLines` selects by `p.arrival` and names the account; update the `"Find the most I can safely spend"` test in tools/gordon/gordon-script.test.mjs

**Checkpoint**: commit `#125 The Optimizer buys after money arrives from the account it landed in`

## Phase 4: User Story 1 - Simpler Paid with choices on the Scenario runner (P1)

- [ ] T010 [US1] Web tests (plan section 3): `RunEndpointTests.AnUnknownPaidWith_IsA400` with the new message and `arrival1`/`arrival3` refused; delete the three `MoneyArriving*` tests in RunEndpointTests.cs and #124's Tax Deferred money-arriving COLA test; add a Brokerage purchase on 2038-01-01 after a year-10 arrival (arrival in full in 2037, purchase in 2038, echoed source `Brokerage`); `/api/run/optimize` with `arrival1` → 400 in RunOptimizeEndpointTests.cs; remove the `annuity-arrival-date` assertion (and its comment) in `PagesTests.ScenarioRunner_AnnuityTab_HasItsDefaultsAndNotes`. TierAccessTests, OptimalEndpointTests and the other RunOptimizeEndpointTests need no edits: run them
- [ ] T011 [US1] In MonteCarloSimulation.Web/AnnuityRequest.cs and RunRequest.cs: `ParsedPaidWith` accepts only owned/taxDeferred/brokerage/roth; remove the money-arriving validation, `spentFromArrival`, the arrival date path and `ArrivalPurchaseDate`; new invalid message; #124's COLA check keeps the Tax Deferred balance case only; `ToAnnuity`/`ToAnnuities`/`Validate` lose their `arrivals` parameter and RunRequest's two calls follow; comments
- [ ] T012 [US1] In MonteCarloSimulation.Web/wwwroot/app.js and index.html: fixed Paid with list; remove `arrivalSource`, `arrivalPurchaseDate`, `syncPaidWithOptions` (`addAnnuityRow` calls `updateAnnuityRow`, `i18n:change` keeps `renumberAnnuities`), the `arrivals:change` listener, the arrival-date note (template and code), the arrival case of the tax-source box, of `purchaseDateOf` and of `purchaseSource`, and #124's arrival branch in `updateColaRule`; reword the Paid with `title`
- [ ] T013 [US1] In MonteCarloSimulation.Web/wwwroot/inputs.js: remove `arrivalsChanged` and its `arrivals:change` dispatch (no listener is left after T007 and T012)
- [ ] T014 [P] [US1] en.json/es.json (plan section 8): remove the seven unused keys, reword the five changed ones and es.json's `runner.annuity.paidWithTitle` and `optimal.annuity.arrivalsHeading`; `node tools/i18n/review-sheet.mjs`; the i18n test passes

**Checkpoint**: commit `#125 The Scenario runner pays for annuities from a balance only`

## Phase 5: User Story 3 - Old links and hand-offs still open (P2)

- [ ] T015 [US3] Tests in tools/scenario-link/scenario-link.test.mjs (plan section 6): old `s=2.` and `s=3.` links with `1`/`2`/`3` (after-tax row → Brokerage on 2038-01-01, Tax Deferred row → Tax Deferred, missing row → owned, `arrival` set when mapped); change the round-trip test's `arrival2` annuity to a balance purchase and the "planned purchase keeps what pays for it" test (an `arrivalN` request encodes as `o`); the pinned links still decode unchanged
- [ ] T016 [US3] In MonteCarloSimulation.Web/wwwroot/scenario-link.js: `mapArrivalPurchase(annuity, request)` (exported), applied by `decodeV2`; `annuityValue` writes only owned/taxDeferred/brokerage/roth while `PAID_WITH` still reads `1`-`3`; header comment; T015 passes
- [ ] T017 [US3] In MonteCarloSimulation.Web/wwwroot/app.js: `applySimulatorHandoff` maps every annuity with `ScenarioLink.mapArrivalPurchase(annuity, { retirementDate: h.retirementDate, moneyArrivals: arrivalsOf(h) })` before reading `h.annuities`; update the comments in `applySimulatorHandoff`, `addHandoffAnnuities` and `fillAnnuityRow`

**Checkpoint**: commit `#125 Old links and hand-offs map a money-arriving purchase to its account`

## Phase 6: Polish

- [ ] T018 Update CLAUDE.md (plan section 8 list, with the re-measured Optimizer run time) and README.md (lines ~44 and ~52)
- [ ] T019 Run `dotnet test MonteCarlo.sln -c Release` and the Node tests from Git Bash; all pass
- [ ] T020 Browser check per quickstart.md, English and Spanish
- [ ] T021 Mark every task done here; commit `#125 Docs and tasks`

## Dependencies

- T002-T003 first. US2 (T004-T009) before US1 (T010-T014); US3 (T015-T017) after US1 (it shares app.js).
- T009 tests Gordon with the hand-off shape T007/T008 produce.
- T013 after T007 and T012. T018-T021 last.
