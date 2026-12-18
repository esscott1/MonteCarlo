# Tasks: No COLA annuity bought with Tax Deferred money before 59½

**Input**: Design documents from `specs/007-cola-tax-deferred-59/` (spec.md, plan.md, quickstart.md)

**Tests**: wanted (the constitution requires tests that pin new behaviour).

**Format**: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Build the solution once in the worktree (`dotnet build MonteCarlo.sln -c Release`) and run the Optimal page's default once in Release to note today's default purchase, step count (65) and run time, for comparison later. There's no console for it: run the web app in Release (`dotnet run -c Release --project MonteCarloSimulation.Web`), unlock Plus on `/access.html`, and press Find optimal on the defaults (or post the page's default request to `/api/optimal` with the `tier-access` cookie); note the figures, commit nothing

## Phase 2: Foundational (blocks both stories)

- [X] T002 [P] Add tests for `Annuity.FiftyNineAndAHalf` and `Annuity.ColaAllowedFromTaxDeferred` (ordinary date, month-end clamping in leap and common years, day before vs the day itself) in MonteCarloSimulation.Core.Tests (a new `AnnuityRuleTests.cs`, no BOM, CRLF)
- [X] T003 Add `FiftyNineAndAHalf(DateOnly birthdate)` and `ColaAllowedFromTaxDeferred(DateOnly birthdate, DateOnly purchaseDate)` with their section 72(t)/72(q) comment to MonteCarloSimulation.Core/Annuity.cs; T002 passes

**Checkpoint**: commit `#124 Core: the date a household is 59½`

## Phase 3: User Story 1 - The Optimizer stays within the rules (P1)

**Goal**: no Tax Deferred COLA candidate before 59½ on its purchase date.

**Independent Test**: Optimizer tests below pass; the default Optimal result buys no Tax Deferred COLA annuity.

- [X] T004 [US1] Add Optimizer tests in MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs (the file's `Template` is born 1966-01-01, 60 at its plan start: set `Birthdate` for a younger household): `Candidates` under 59½ (no Tax Deferred COLA; Tax Deferred level and after-tax level/COLA present), at exactly 59½ on the plan start date (Tax Deferred COLA present); `ArrivalOpportunities`/`ArrivalCandidates` for a Tax Deferred row before 59½ (`ColaAllowed` false, level only), on or after 59½ (COLA too), an after-tax row before 59½ (COLA too); `TotalSteps` equals the `StepDone` count, and 9 + 1 + 3 × 9 + 1 + 9, for a household under 59½ with after-tax sizes and a Tax Deferred arrival before 59½
- [X] T005 [US1] Add `bool ColaAllowed = true` (last, defaulted, so the existing positional constructions in OptimizerTests.cs still build and compare equal) to `ArrivalOpportunity` in MonteCarloSimulation.Optimizer/OptimizationModels.cs, and update the `ConsiderCola` and `ArrivalOpportunity` comments there
- [X] T006 [US1] In MonteCarloSimulation.Optimizer/AnnuityPurchase.cs: `Candidates` gives Tax Deferred sizes COLA twins only when `ConsiderCola && Annuity.ColaAllowedFromTaxDeferred(template.Birthdate, template.RetirementDate)`; `ArrivalOpportunities` sets `ColaAllowed` (after-tax money, or Tax Deferred money on or after 59½ on the opportunity's date); `ArrivalCandidates` honours it; comments updated
- [X] T007 [US1] In MonteCarloSimulation.Optimizer/SpendingOptimizer.cs: `ArrivalSteps` counts the distinct `Cola` kinds among the candidates (drop the unused `options` parameter if it becomes unused); update the `TotalSteps`/`Optimize` comments
- [X] T008 [US1] Run the Optimizer tests: all existing ones should pass unchanged (they use a household of 60; none pins the Optimal page's default household). If one fails, find out why before changing it

**Checkpoint**: commit `#124 The Optimizer buys no Tax Deferred COLA annuity before 59½`

## Phase 4: User Story 2 - The Scenario runner refuses the purchase (P1)

**Goal**: the server refuses, and the page explains before sending.

**Independent Test**: the Web tests below pass; the browser steps in quickstart.md behave as written.

- [X] T009 [US2] Add Web tests in MonteCarloSimulation.Web.Tests/RunEndpointTests.cs (Plus visitor; `DefaultRequest` is born 1969-07-07, so 59½ is 2029-01-07): Tax Deferred COLA SPIA bought 2029-01-06 → 400 keyed `annuities[0].cola`; bought 2029-01-07 → 200; Brokerage COLA bought 2027-01-01 → 200; owned tax-deferred COLA → 200; a Tax Deferred money-arriving row in year 0 (buys 2028-01-01) paying for a COLA → 400 on `annuities[0].cola`, in year 2 (2030-01-01) → 200; an after-tax arrival in year 0 with the COLA → 200; a Tax Deferred COLA DIA bought 2028-01-01 starting on or after 2029-01-07 → 200, before → 400 (the owner's decision: a DIA is judged by its first payment date); the bad row with birthdate 9990-01-01 → 400 on `birthdate`, not a 500; and in RunOptimizeEndpointTests.cs, `/api/run/optimize` with the bad row → 400
- [X] T010 [US2] In MonteCarloSimulation.Web/AnnuityRequest.cs: `Validate` takes `DateOnly? birthdate` (null: not valid, don't check); after the purchase-date block and before the planned-DIA check, for a planned row with `Cola` paid with Tax Deferred money (`PurchaseSource.TaxDeferred`, or a money-arriving row whose `ParsedKind` is `MoneyKind.TaxDeferred`) whose first payment (a SPIA's purchase date, a DIA's start date) is known and before 59½, add the `annuities[i].cola` error in one `errors[$"..."] = $"...";` statement (so the i18n test finds it), worded as plan.md §3 has it, the date `yyyy-MM-dd` in the invariant culture; update the class comment
- [X] T011 [US2] Pass `retirementValid ? Birthdate : null` from MonteCarloSimulation.Web/RunRequest.cs (the only caller; `SocialSecurityRequest` inherits it, so all three runner endpoints refuse the row); T009 passes
- [X] T012 [US2] In MonteCarloSimulation.Web/wwwroot/index.html add `<p class="annuity-cola-rule subgroup-hint" aria-live="polite" hidden></p>` after the COLA label in `#annuity-row-template`. In MonteCarloSimulation.Web/wwwroot/app.js: `addMonths` and `fiftyNineAndAHalf` (years then months, month-end clamping, as `DateOnly`), `updateColaRule(row)` setting the COLA box's custom validity and the row's hint together; judging a DIA by its start date; call it at the end of `updateAnnuityRow`, on COLA and DIA start date changes through the `#annuity-rows` change delegate (not after `initAnnuityCola`'s early return), and add `'birthdate'` to the `['retirementDate', 'years']` loop in `initAnnuity`
- [X] T013 [P] [US2] Add `runner.annuity.colaBefore59` (with `{date}`) and `server.annuityColaBefore59` (the server's exact English, `{date}` placeholder; the same sentence as the page's) to MonteCarloSimulation.Web/wwwroot/i18n/en.json and their Spanish to es.json (`field.annuities.cola` already exists, so no field key); run `node tools/i18n/review-sheet.mjs`
- [X] T014 [US2] After T006-T007, update the Web tests whose counts change for the 57½ default household: `OptimalEndpointTests.ValidRequest_StreamsStartProgressTheResultAndDone_MatchingTheOptimizer` (`9 + 1 + 3 * 9 + 1 + 2 * 9`, 56); `TierAccessTests.AFreeVisitorsOptimizer_Streams_ATeaser_From167Markets_AndSocialSecurityAt67AloneWithSsaRules` (`ClaimingAges.Count * 4 + 1`, 37; confirm `AnnuityGainMonthly` is still not null, else change that assertion and say why); `TierAccessTests.APlusVisitorsOptimizer_SaysWhatItDecidedAboutBuyingAnAnnuity` (`10 + 2 * AfterTaxAmounts(...).Count`, and `> 10` in place of `> 20`); each with a comment that the household is under 59½ on its plan start. Then run the Web tests

**Checkpoint**: commit `#124 The Scenario runner refuses a Tax Deferred COLA annuity before 59½`

## Phase 5: Polish

- [X] T015 Update CLAUDE.md (the Optimizer's annuity-purchase rule; its step counts "46 steps on the Optimal page", "take 65" and Results stream's "46 with, plus 19"; its default-result sentence with re-measured figures; the runner's Annuity tab; the Annuities paragraph) and README (the Annuity paragraph near line 43 and the Optimizer paragraph near line 52)
- [X] T016 Run `dotnet test MonteCarlo.sln -c Release` and the Node tests from Git Bash; all pass
- [X] T017 Browser check per quickstart.md (English and Spanish), including the Optimal page's default
- [X] T018 Mark every task done here, and commit `#124 Docs and tasks`

## Dependencies

- T002-T003 before everything else. US1 (T004-T008) and US2's server and page work (T009-T013) share no files and can run in either order; T014 (Web tests whose step counts change) needs US1 done.
- T015-T018 last.
