# Tasks: Remove "money arriving" as a way to pay for an annuity

**Input**: Design documents from `specs/008-no-arrival-annuity-source/` (spec.md, plan.md, quickstart.md)

**Tests**: wanted (the constitution requires tests that pin new behaviour).

**Format**: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [ ] T001 Build in Release, run the full test suites to confirm the starting point (this branch includes #124), and run the Optimizer's defaults once in Release to note the run time and the arrival stage's result

## Phase 2: Foundational - the engine pays only from balances (blocks all stories)

- [ ] T002 Remove `PurchaseSource.MoneyArriving`, `PlannedPurchase.ArrivalIndex` and `FromBalance` in MonteCarloSimulation.Core/PlannedPurchase.cs, and the arrival-paid paths in MonteCarloSimulation.Core/RetirementTimeline.cs (`PlannedYear.ArrivalPurchasedEach`, the deposit deduction) and MonteCarloSimulation.Core/RunSimulator.cs; update comments
- [ ] T003 Update Core tests: delete arrival-paid cases in MonteCarloSimulation.Core.Tests/PlannedPurchaseTests.cs, CashFlowTests.cs, LeanRunTests.cs; keep every balance-purchase case unchanged; add (if missing) a Brokerage purchase on January 1 after an after-tax arrival: arrival deposited in full, price from Brokerage; Core tests pass

**Checkpoint**: commit `#125 Core: planned annuities are paid from a balance only`

## Phase 3: User Story 2 - The Optimizer buys after money arrives, from the account it landed in (P1)

(Before US1 because the server and pages consume its output.)

- [ ] T004 [US2] In MonteCarloSimulation.Optimizer/AnnuityPurchase.cs: `ArrivalOpportunities` uses the row's full amount (remove `PlannedWith`); `ApplyArrival` adds a balance `PlannedPurchase` (Brokerage for after-tax, TaxDeferred for Tax Deferred) on the opportunity's date; comments
- [ ] T005 [US2] Update comments in MonteCarloSimulation.Optimizer/OptimizationModels.cs and SpendingOptimizer.cs (decision fields kept: `PurchaseDate`, `ArrivalIndex`, `Source`)
- [ ] T006 [US2] Update MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs: arrival purchases are balance purchases of the right source; opportunities ignore other planned purchases; step count exact; any pinned arrival-stage figure re-read from a real Release run
- [ ] T007 [US2] In MonteCarloSimulation.Web/wwwroot/optimal.js and optimal.html: remove `arrivalTaken`, the row lowering, `.arrival-purchase-note`, the add-back in `readRequest`/`arrivalRowsChanged`; reword `arrivalPurchaseText`; hand-off items use `paidWith` brokerage/taxDeferred, `purchaseDate`, `arrival`
- [ ] T008 [US2] In MonteCarloSimulation.Web/wwwroot/gordon-script.js: the Optimize report line reads the annuity's `arrival` and account; update tools/gordon/gordon-script.test.mjs

**Checkpoint**: commit `#125 The Optimizer buys after money arrives from the account it landed in`

## Phase 4: User Story 1 - Simpler Paid with choices on the Scenario runner (P1)

- [ ] T009 [US1] Add/adjust Web tests: `paidWith: arrival1` → 400 on `annuities[0].paidWith` (MonteCarloSimulation.Web.Tests/RunEndpointTests.cs, and `/api/run/optimize` in RunOptimizeEndpointTests.cs); remove arrival-paid purchase tests there and in TierAccessTests.cs; update OptimalEndpointTests.cs/PagesTests.cs expectations
- [ ] T010 [US1] In MonteCarloSimulation.Web/AnnuityRequest.cs (and RunRequest.cs if the `Validate` signature changes): `ParsedPaidWith` accepts only owned/taxDeferred/brokerage/roth; remove the money-arriving validation and purchase-date path; new invalid message; #124's COLA check keeps the Tax Deferred balance case only; comments
- [ ] T011 [US1] In MonteCarloSimulation.Web/wwwroot/app.js and index.html: fixed Paid with list; remove `syncPaidWithOptions`, `arrivalSource`, the arrival-date note, the arrival case of the tax-source box and of `purchaseSource`; the Optimize note reads the annuity's `arrival` field (`runner.handoff.arrivalAnnuity` reworded)
- [ ] T012 [P] [US1] en.json/es.json: remove unused keys, reword the changed ones (plan §8) and the paidWith server template; `node tools/i18n/review-sheet.mjs`

**Checkpoint**: commit `#125 The Scenario runner pays for annuities from a balance only`

## Phase 5: User Story 3 - Old links and hand-offs still open (P2)

- [ ] T013 [US3] Add tests to tools/scenario-link/scenario-link.test.mjs: an old version-3 link with a money-arriving purchase (after-tax → Brokerage, Tax Deferred → Tax Deferred, January 1 after the row's year), a missing row → owned, new links round-trip unchanged
- [ ] T014 [US3] In MonteCarloSimulation.Web/wwwroot/scenario-link.js: `mapArrivalPurchase(annuity, request)`, applied by `decode`; encoding never emits `1`-`3`; T013 passes
- [ ] T015 [US3] In MonteCarloSimulation.Web/wwwroot/app.js: the hand-off reader maps `paidWith: arrivalN` annuities with `ScenarioLink.mapArrivalPurchase` before filling

**Checkpoint**: commit `#125 Old links and hand-offs map a money-arriving purchase to its account`

## Phase 6: Polish

- [ ] T016 Update CLAUDE.md (plan §8 list, with the re-measured Optimizer run time) and README if needed
- [ ] T017 Run `dotnet test MonteCarlo.sln -c Release` and the Node tests from Git Bash; all pass
- [ ] T018 Browser check per quickstart.md, English and Spanish
- [ ] T019 Mark every task done here; commit `#125 Docs and tasks`

## Dependencies

- T002-T003 first. US2 (T004-T008) before US1 (T009-T012); US3 (T013-T015) after US1 (it shares app.js).
- T016-T019 last.
