# Tasks: No COLA annuity bought with Tax Deferred money before 59½

**Input**: Design documents from `specs/007-cola-tax-deferred-59/` (spec.md, plan.md, quickstart.md)

**Tests**: wanted (the constitution requires tests that pin new behaviour).

**Format**: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [ ] T001 Build the solution once in the worktree (`dotnet build MonteCarlo.sln -c Release`) and run the Optimizer's default once in Release to note today's default purchase, for comparison later

## Phase 2: Foundational (blocks both stories)

- [ ] T002 [P] Add tests for `Annuity.FiftyNineAndAHalf` and `Annuity.ColaAllowedFromTaxDeferred` (ordinary date, month-end clamping in leap and common years, day before vs the day itself) in MonteCarloSimulation.Core.Tests (a new `AnnuityRuleTests.cs`, no BOM, CRLF)
- [ ] T003 Add `FiftyNineAndAHalf(DateOnly birthdate)` and `ColaAllowedFromTaxDeferred(DateOnly birthdate, DateOnly purchaseDate)` with their section 72(t)/72(q) comment to MonteCarloSimulation.Core/Annuity.cs; T002 passes

**Checkpoint**: commit `#124 Core: the date a household is 59½`

## Phase 3: User Story 1 - The Optimizer stays within the rules (P1)

**Goal**: no Tax Deferred COLA candidate before 59½ on its purchase date.

**Independent Test**: Optimizer tests below pass; the default Optimal result buys no Tax Deferred COLA annuity.

- [ ] T004 [US1] Add Optimizer tests in MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs: `Candidates` under 59½ (no Tax Deferred COLA; Tax Deferred level and after-tax level/COLA present), at exactly 59½ on the plan start date (Tax Deferred COLA present); `ArrivalOpportunities`/`ArrivalCandidates` for a Tax Deferred row before 59½ (`ColaAllowed` false, level only), after 59½ (COLA too), an after-tax row before 59½ (COLA too); `TotalSteps` equals the `StepDone` count for a household under 59½ with a Tax Deferred arrival before 59½
- [ ] T005 [US1] Add `bool ColaAllowed` to `ArrivalOpportunity` in MonteCarloSimulation.Optimizer/OptimizationModels.cs, and update the `ConsiderCola` comment there
- [ ] T006 [US1] In MonteCarloSimulation.Optimizer/AnnuityPurchase.cs: `Candidates` gives Tax Deferred sizes COLA twins only when `ConsiderCola && Annuity.ColaAllowedFromTaxDeferred(template.Birthdate, template.RetirementDate)`; `ArrivalOpportunities` sets `ColaAllowed` (after-tax money, or Tax Deferred money on or after 59½ on the opportunity's date); `ArrivalCandidates` honours it; comments updated
- [ ] T007 [US1] In MonteCarloSimulation.Optimizer/SpendingOptimizer.cs: `ArrivalSteps` counts the distinct `Cola` kinds among the candidates (drop the unused `options` parameter if it becomes unused); update the `TotalSteps`/`Optimize` comments
- [ ] T008 [US1] Run the Optimizer tests; update any test pinning the Optimal default's purchase (Tax Deferred COLA) from a real Release run, with a comment that the default household is 57½ on its plan start date

**Checkpoint**: commit `#124 The Optimizer buys no Tax Deferred COLA annuity before 59½`

## Phase 4: User Story 2 - The Scenario runner refuses the purchase (P1)

**Goal**: the server refuses, and the page explains before sending.

**Independent Test**: the Web tests below pass; the browser steps in quickstart.md behave as written.

- [ ] T009 [US2] Add Web tests in MonteCarloSimulation.Web.Tests/RunEndpointTests.cs (Plus visitor): Tax Deferred COLA purchase before 59½ → 400 keyed `annuities[0].cola`; on the 59½ date → 200; Brokerage COLA before 59½ → 200; owned tax-deferred COLA → 200; Tax Deferred money-arriving row with a COLA purchase before 59½ → 400 on `annuities[0].cola`; `/api/run/optimize` with the bad row → 400
- [ ] T010 [US2] In MonteCarloSimulation.Web/AnnuityRequest.cs: `Validate` takes `DateOnly birthdate`; for a planned row with `Cola` paid with Tax Deferred money (the balance, or a Tax Deferred money-arriving row) whose purchase date is known and before 59½, add the `annuities[i].cola` error naming the 59½ date (`yyyy-MM-dd`); update the class comment
- [ ] T011 [US2] Pass `Birthdate` from MonteCarloSimulation.Web/RunRequest.cs (and any other caller of `AnnuityRequest.Validate`); T009 passes
- [ ] T012 [US2] In MonteCarloSimulation.Web/wwwroot/app.js: `fiftyNineAndAHalf` (with month-end clamping), `updateColaRule(row)` setting the COLA box's custom validity, called from `updateAnnuityRow`, the COLA change handler and on birthdate/Plan start date changes
- [ ] T013 [P] [US2] Add `runner.annuity.colaBefore59` (with `{date}`) and `server.annuityColaBefore59` (matching the server's English, `{date}` placeholder) to MonteCarloSimulation.Web/wwwroot/i18n/en.json and their Spanish to es.json; make sure the `annuities[i].cola` field key is named like the other indexed annuity keys; run `node tools/i18n/review-sheet.mjs`
- [ ] T014 [US2] Update any Web test that pins the Optimizer's default purchase (optimal endpoint, teaser `annuityGainMonthly`, hand-off) from a real run

**Checkpoint**: commit `#124 The Scenario runner refuses a Tax Deferred COLA annuity before 59½`

## Phase 5: Polish

- [ ] T015 Update CLAUDE.md (Optimizer annuity-purchase rule and its default-result sentence with re-measured figures, the runner's Annuity tab, the Annuities paragraph) and README if it describes what the Optimizer buys
- [ ] T016 Run `dotnet test MonteCarlo.sln -c Release` and the Node tests from Git Bash; all pass
- [ ] T017 Browser check per quickstart.md (English and Spanish), including the Optimal page's default
- [ ] T018 Mark every task done here, and commit `#124 Docs and tasks`

## Dependencies

- T002-T003 before everything else. US1 (T004-T008) and US2 (T009-T014) are independent after that, but share no files, so they can run in either order.
- T015-T018 last.
