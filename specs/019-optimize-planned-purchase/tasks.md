# Tasks: Every annuity is a funded, dated purchase, and Optimize never spends its money twice

**Input**: Design documents from `specs/019-optimize-planned-purchase/` (spec.md, plan.md, research.md, data-model.md, contracts/, quickstart.md)

**Tests**: Required. The owner asked for a failing test first (FR-001), and every story's tests are written and seen failing before its code (constitution III).

**Organization**:
- Phase 1 records the baseline.
- Phase 2 is User Story 1, the failing test, which is committed and pushed before any product code.
- Phase 3 records the before-state.
- Phases 4-6 are User Stories 2, 3 and 4.
- Phase 7 is polish and the final checks.

Commit at the end of each phase (stage by path, CRLF kept, the Co-Authored-By line).

**Paths**: all paths are relative to `C:\src\MonteCarlo-151-optimize-planned-purchase`. The scratchpad means `C:\Users\erics\AppData\Local\Temp\claude\s\886540339830\scratchpad\annuity-bug\`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1-US4 from spec.md

---

## Phase 1: Setup (the baseline)

- [ ] T001 Run every suite from Git Bash on the current HEAD before anything changes, and record the pass counts (and any failure, by name) in this file under "Baseline": `dotnet test MonteCarlo.sln` and `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. If a build fails with MSB3021/MSB3027, stop only a process you started.

**Baseline**: _(T001 fills this in)_

---

## Phase 2: User Story 1 - The failing test comes first (Priority: P1) 🎯

**Goal**: A regression test of the owner's scenario that fails on today's code, recorded and committed alone (FR-001, research R1).

**Independent Test**: The commit adds only the test file change. Running the test on it fails with the recorded message.

- [ ] T002 [US1] Add `OptimizeWithAPlannedTaxDeferredPurchase_SpendsTheTaxDeferredMoneyOnce` to `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`:
  - Setup: as a Plus visitor (`PlusAppFactory`, `TestSpiaRates.Use`), post the runner's defaults with Tax Deferred 1,000,000 and one annuity `{ monthlyAmount: 2600, investment: 400000, type: "spia", paidWith: "taxDeferred", purchaseDate: "2030-01-01" }` (plan start 2027-01-01) to `POST /api/run/optimize`.
  - Read the `result` event as JSON, using only `TryGetProperty`, so the file compiles on today's code.
  - Add up the Tax Deferred prices: `optimum.purchase.amount` when `source.funding` is `TaxDeferred`, each `arrivalPurchases[i]` likewise, and each planned Tax Deferred row as Optimize leaves it (its request price; `plannedChanges` overrides or removes it when present).
  - Assert the total is at most the Tax Deferred balance plus Tax Deferred money arriving before those dates, with a message naming both figures.
- [ ] T003 [US1] Run it alone on today's code (`dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~OptimizeWithAPlannedTaxDeferredPurchase_SpendsTheTaxDeferredMoneyOnce"`) and confirm it **fails** on the assertion, not on compilation or setup. Record its name and its actual failure message under "FR-001 record" below.
- [ ] T004 [US1] Commit only `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs` and this file's FR-001 record, with no product code: `#151 Failing test: Optimize spends a planned purchase's Tax Deferred money`. Push with `timeout 90 git push`. The PR stays a draft.

**FR-001 record**: _(T003 fills this in: test name, failure message, commit)_

**Checkpoint**: No product code may change before T004 is pushed.

---

## Phase 3: The before-state (FR-015, O3, O11)

**Purpose**: Measure what must stay the same, and what O3 will change, before any product code.

- [ ] T005 Write the throwaway probe `Probe151.cs` (research R11) in the scratchpad, never committed. Copy it into `MonteCarloSimulation.Web.Tests/` only to run it, then delete it from the worktree. It writes SHA-256 hashes to `scratchpad/hashes-before.txt`:
  - (a) the `SimulationParameters` that `RunRequest.ToParameters` builds for three no-annuity requests: the runner's defaults, a married household with a job, and one with withdrawal changes;
  - (b) the NDJSON of `POST /api/optimal` with the defaults and `considerAnnuities: false`, with and without `optimizeMix` (Plus);
  - (c) `POST /api/run/optimize` for a no-annuity scenario too small for any size (Tax Deferred, Brokerage and Roth each under one step);
  - (d) the full `result` event of `POST /api/optimal` with the defaults and purchases on, saved as `scratchpad/optimal-default-before.json` so O3's change can be reported;
  - (e) the `result` event of `POST /api/run/optimize` for a no-annuity scenario that weighs purchases but buys none (the runner's defaults with a 5-year horizon; confirm `purchase.amount` is 0 in this before run, else shorten it), saved for the field-by-field check ("Needs the owner" 1 in plan.md).
- [ ] T006 Build the before app for timing: `git archive` the T004 commit into `scratchpad/before/`, then `dotnet build -c Release` there. Don't run it yet (T048 times both).

---

## Phase 4: User Story 2 - Optimize never spends a planned purchase's money (Priority: P1)

**Goal**: Optimize's own plan-start purchase is a planned purchase from one account (O3, O4). Its sizes, and the sizes after money arrives, leave what planned purchases need (Q1, Q2). The regression test passes (FR-008, FR-009).

**Independent Test**: T002's test passes. In the regression scenario, each purchase of the returned plan is bought in full in more than 0 of 300 markets (SC-003).

### Tests for User Story 2 (write first, see them fail)

- [ ] T007 [P] [US2] In `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`, add:
  - `Candidates_BesideAPlannedTaxDeferredPurchase_LeaveItsPrice` (Tax Deferred sizes ≤ the balance less the planned price);
  - `Candidates_BesidePlannedBrokerageAndRothPurchases_LeaveTheirMoney`;
  - `Candidates_AreOneAccountEach_AndBrokerageKeepsItsTaxRoom` (sizes ≤ `Brokerage × (1 − 0.2 × gainFraction)`; Roth up to what's eligible on the plan start);
  - `PlannedPurchasesNeedingTheWholeAccount_LeaveNoSizesFromIt`.
- [ ] T008 [P] [US2] In `OptimizerTests.cs`, add:
  - `SetAside_CountsMoneyArrivingBeforeThePlannedDate`: Tax Deferred 300,000, a Tax Deferred arrival of 500,000 at the end of year 3, a planned 600,000 Tax Deferred purchase in year 5 → plan-start sizes up to 200,000;
  - `ArrivalOpportunities_LeaveWhatPlannedPurchasesFromThatAccountNeed`: an after-tax arrival of 500,000 and a planned 250,000 Brokerage purchase on or after its purchase date → `Available` 250,000.

  Rewrite `ArrivalOpportunities_AreTheArrivalsThatCanBuy_InDateOrder_UpToEachRowsAmount`'s spec 008 case (lines 1021-1033) to the new rule.
- [ ] T009 [P] [US2] In `OptimizerTests.cs`, add:
  - `Apply_AddsAPlannedPurchaseOnThePlanStart_WithTheBalancesAsEntered`, for each account;
  - `Apply_TaxDeferred_RunsLikeLoweringTheBalance`: on seeded paths, survival and break-evens equal those of the old up-front template within a relative 1e-9.

  Rewrite the tests that pinned the up-front model to the planned-purchase model (`APurchase_ComesOutOfTaxDeferred_AndPaysTheRateForItsSize`, `AnOwnedAnnuity_DoesntStopAPurchase_WhichIsAddedBesideIt` as a planned annuity, `AnAfterTaxPurchase_SellsBrokerageFirst_AfterItsEstimatedTax_ThenRothBasis_ThenRothGains`, `BeforeFiftyNineAndAHalf_OnlyRothBasisPaysForAnAfterTaxPurchase`, `WithAfterTaxMoneyWeighed_EachKindIsAFinalist_AndThePlanIsThatPurchasesOwnSearch`, `AnAfterTaxPurchase_InAWorkingYear_EstimatesTheSalesTaxOnTopOfTheWages`, and the candidate check around line 1212).
- [ ] T010 [P] [US2] In `OptimizerTests.cs`, add `RegressionScenario_ThePlanBuysEachPurchaseInSomeMarkets` (SC-003): build the returned plan from the result, run it with `MonteCarloEngine.Run` at 300 iterations at the recommended spend, and check each purchase is bought in full in more than 0 runs. In `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`, add `OptimizeResult_PlanStartPurchase_HasItsAccount_AndTakesNothingFromTheBalances` (`account` set, `source` amounts 0). Update `TierAccessTests.cs:1010`'s after-tax count.
- [ ] T011 [US2] Run T007-T010's tests and confirm the new ones fail, or don't compile because of the new `Account`/`SetAside` members, before any code. Note which.

### Implementation for User Story 2

- [ ] T012 [US2] In `MonteCarloSimulation.Optimizer/OptimizationModels.cs`, make these changes and fix their comments:
  - `AnnuityCandidate(Amount, Cola, Account)` with a derived `Funding`;
  - `AnnuityPurchaseDecision.Account` (`PurchaseSource?`, `JsonIgnore(WhenWritingNull)`);
  - `AnnuityPurchaseOptions.PlannedRates` (`IReadOnlyDictionary<DateOnly, double>?`, default null).
- [ ] T013 [US2] In `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs`:
  - add `SetAside` (R3) and the free plan-start money per account;
  - size the Tax Deferred, Brokerage (with the tax room) and Roth candidates from it (R2), finalist kinds still one per `(Funding, Cola)`;
  - `Apply(template, options, amount, cola, account)` adds a planned purchase on `RetirementDate` and leaves the balances;
  - net `ArrivalOpportunities` of the set-aside;
  - remove `Source`, the combined `AfterTaxAmounts` capacity and the up-front sale estimate.
- [ ] T014 [US2] In `MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`:
  - pass the candidate's account to `Apply`;
  - build the plan-start decision with `Account` and a zero-amount `Source`; set `Account` on arrival decisions;
  - keep `PlanSteps` computed as the candidates give it.
- [ ] T015 [US2] Run `dotnet test MonteCarloSimulation.Optimizer.Tests` and `dotnet test MonteCarloSimulation.Web.Tests`. T002's regression test and T007-T010 must pass, and the rest must match the baseline, apart from tests the page change in US4 will fix (list them here with why). Commit: `#151 Optimize sizes its purchases beside planned ones and buys as a planned purchase`.

**Checkpoint**: The regression test passes. Record its passing run under "FR-001 record".

---

## Phase 5: User Story 3 - Optimize judges each planned purchase (Priority: P1)

**Goal**: Keep, remove, or change each planned purchase's date or amount, within O5 and O6, on a strictly higher midpoint spend (O7). The cap works as O8 says. Changes are reported (FR-007, FR-010, FR-012).

**Independent Test**: Built scenarios come back changed, removed and kept, as designed. A DIA's date never changes. Steps match `TotalSteps`.

### Tests for User Story 3 (write first, see them fail)

- [ ] T016 [P] [US3] In `OptimizerTests.cs`, add choice tests:
  - `PlannedChoices_SpiaDates_AreThePlanStartAndEachJanuaryThroughFiveYearsAfter`, never on or after the plan's end;
  - `PlannedChoices_ADia_KeepsItsDate`;
  - `PlannedChoices_ATaxDeferredCola_SkipsDatesBeforeFiftyNineAndAHalf`;
  - `PlannedChoices_ADateWithoutARate_IsSkipped`;
  - `PlannedChoices_AmountsStepToTheSpareMoney_WithTheEnteredPrice_AndRemoval`;
  - `PlannedChoices_AnAmountChange_KeepsTheVisitorsRate_ANewDate_IsPricedAtItsRate`.
- [ ] T017 [P] [US3] In `OptimizerTests.cs`, add outcome tests, with fixtures chosen during implementation so each outcome is the designed one (note each fixture's reason in a comment):
  - `Optimize_ChangesAPlannedPurchase_WhenThatRaisesTheSpend`;
  - `Optimize_RemovesAPlannedPurchase_WhenThePlanSpendsMoreWithout` (a very poor entered rate);
  - `Optimize_KeepsAPlannedPurchase_WhenNoChangeHelps` (`PlannedChanges` null, the purchase unchanged);
  - `Optimize_NeverChangesADiasDate`;
  - `Optimize_ARemovedPurchaseFreesItsSlot_ForOptimizesOwn`;
  - `JudgeWins_OnlyOnAStrictlyHigherSpend_ThenMoneyLeft_ThenTheSmallerChange` (the internal comparer).
- [ ] T018 [P] [US3] In `OptimizerTests.cs`, add:
  - `TotalSteps_CountsTheJudgeStage_AndTheListenerHearsExactlyThatMany`, with 1, 2 and 3 planned purchases and with `OptimizeMix`;
  - `WithoutPlannedPurchases_TotalStepsAreWhatTheCandidatesGive`.
- [ ] T019 [P] [US3] In `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`, add `Optimize_ReportsPlannedChanges_AndEqualsTheOptimizer` (the stream's result equals `SpendingOptimizer.Optimize` on `ToOptimizerInputs` with `PlannedRates`). In `OptimalEndpointTests.cs` (or a new test there), add `PurchaseOptionsAt_WithPlannedDates_PricesEachDateAtItsAge` (none outside 55-80).
- [ ] T020 [US3] Run T016-T019 and confirm they fail or don't compile before any code. Note which.

### Implementation for User Story 3

- [ ] T021 [US3] In `OptimizationModels.cs`, add `PlannedPurchaseChange` (data-model.md) and `SpendOptimum.PlannedChanges` (`JsonIgnore(WhenWritingNull)`).
- [ ] T022 [US3] In `AnnuityPurchase.cs`, add `PlannedChoice` and `PlannedChoices(template, options, index)`: R4's dates, amounts, removal and payments, and the 59½ and DIA rules.
- [ ] T023 [US3] In `SpendingOptimizer.cs`:
  - make `ScreenPurchases` generic;
  - add `JudgePlanned` (by date then index: screen, top 2 in full, keep on a strictly higher spend, record the change) at the start of `Purchases`;
  - run the own and arrival stages on the judged template;
  - count steps per R6 (`1 + 2 × ages` per planned annuity, upper-bound own and arrival stages, unused steps reported at once);
  - set `PlannedChanges`.
- [ ] T024 [US3] In `MonteCarloSimulation.Web/OptimalRequest.cs`, add `PurchaseOptionsAt(..., plannedDates)`. In `OptimizerPurchases.cs`, `RunRequest.cs` (`ToOptimizerInputs`' caller data) and `Program.cs`'s `/api/run/optimize`, pass the plan start and every January 1 in the plan when the request holds a planned SPIA. `/api/optimal` passes none.
- [ ] T025 [US3] Run `dotnet test MonteCarloSimulation.Optimizer.Tests` and `MonteCarloSimulation.Web.Tests`: T016-T019 pass and the rest match T015's state. Commit: `#151 Optimize keeps, removes or changes each planned purchase`.

---

## Phase 6: User Story 4 - Every annuity is a funded, dated purchase (Priority: P1)

**Goal**: No Already owned anywhere (FR-002 to FR-006). The hand-back keeps, changes, removes and adds rows with balances as entered (FR-011, O9). Old links and hand-offs drop owned rows (O1). The Optimal page follows O13. New rows default per O12.

**Independent Test**:
- The endpoints refuse owned and undated annuities.
- The Annuity tab has only the three accounts.
- The hand-back script's tests pass.
- Old links drop owned rows with a note.
- The browser check (T046) shows the owner's scenario handed back as planned rows.

### Tests for User Story 4 (write first, see them fail)

- [ ] T026 [P] [US4] In `MonteCarloSimulation.Web.Tests/RunEndpointTests.cs`, add a theory `Annuity_PaidWithOwnedOrMissing_IsRefused` (`owned`, null, `""`, `arrival1`) over `/api/run`, `/api/run/optimize` and `/api/run/optimize-social-security` → 400 on `annuities[0].paidWith` with "Must be Tax Deferred, Brokerage or Roth.". Add `Annuity_WithoutAPurchaseDate_IsRefused` → 400 on `annuities[0].purchaseDate`.
- [ ] T027 [P] [US4] Convert every owned `AnnuityRequest` fixture (18 today, in `RunEndpointTests.cs`, `RunOptimizeEndpointTests.cs` and `TierAccessTests.cs`) to a planned purchase dated the plan start, from the account its tax box implied:
  - where a test pins balance-dependent values, raise that balance by the price;
  - rename tests whose names say "owned" (`AScenarioThatOwnsAnAnnuity_StillWeighsBuyingMore_AddedBesideIt` → `AScenarioThatPlansAnAnnuity_StillWeighsBuyingMore_AddedAfterIt`; `OptimizeSocialSecurity_KeepsAnOwnedAnnuityAsIncome` → `...KeepsAPlannedAnnuityAsIncome`);
  - in `OptimizerTests.cs`, convert the tests whose point was an owned annuity to planned ones. Core's tests are untouched (O2).
- [ ] T028 [P] [US4] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, check:
  - the Paid with select's options are exactly `taxDeferred`, `brokerage`, `roth`;
  - there's no `owned` option, `.annuity-tax-owned` or `p.annuity-owned` owned footnote;
  - `index.html` loads `handoff-annuities.js` after `scenario-link.js` and before `app.js`;
  - `handoff-annuities.js` uses no DOM and no `t()`.
- [ ] T029 [P] [US4] Add `tools/handoff-annuities/handoff-annuities.test.mjs`, covering contracts/handoff-annuities.md:
  - kept, changed in place, removed and renumbered;
  - the plan-start purchase added as a planned row dated the plan start;
  - arrival purchases added;
  - no change gives `entered`;
  - never `owned`;
  - `fromHandoff` drops an item without `paidWith` or with `owned` and counts it;
  - at most 3;
  - the notes' order and contents.
- [ ] T030 [P] [US4] In `tools/scenario-link/scenario-link.test.mjs`:
  - version 1-4 links with owned rows decode with those rows dropped and `droppedOwned` counted;
  - a purchase from a missing money-arriving row is dropped;
  - `encode` never writes `o`;
  - the pinned links' other fields are unchanged.
- [ ] T031 [P] [US4] In `tools/date-fields/date-fields.test.mjs`, remove the owned DIA bounds cases (lines 90-105). Keep and extend the planned DIA bounds.
- [ ] T032 [US4] Run T026-T031 and confirm the new checks fail before any code. Note which.

### Implementation for User Story 4

- [ ] T033 [US4] In `MonteCarloSimulation.Web/AnnuityRequest.cs`:
  - `ParsedPaidWith` accepts only the three accounts;
  - `Validate` refuses others on `annuities[i].paidWith` with the new message and runs the purchase checks for every row;
  - `ToAnnuity` always builds a `PlannedPurchase`;
  - remove `EarliestDiaStart` and the owned DIA rule;
  - reword the comments, and those at `RunRequest.cs:28,73`.
- [ ] T034 [P] [US4] In `MonteCarloSimulation.Core/Annuity.cs:42`, `PlannedPurchase.cs:13` and `RetirementTimeline.cs:59`, reword comments only (O2). In `AnnuityPurchase.cs:26,30` and `SocialSecurityOptimizer.cs:5`, reword the comments.
- [ ] T035 [US4] In `MonteCarloSimulation.Web/wwwroot/index.html`:
  - remove the `owned` option, the owned footnote and the `.annuity-tax-owned` label;
  - reword the intro line (`runner.annuity.intro`), the Paid with title and the DIA start title;
  - load `handoff-annuities.js`.
- [ ] T036 [US4] In `wwwroot/app.js` (keep its BOM):
  - `paidWith` defaults to `taxDeferred`;
  - `addAnnuityRow` dates rows at the plan start (following it until edited) and a DIA's start 2 years after;
  - remove the owned branches (`purchaseDateOf`, row facts, `earliestDiaStart`, `updateAnnuityRow`, the COLA rule, `fillAnnuityRow`, the SPIA-rate comment) and `runner.annuityLine`/`.numbered` in `annuityLine`.
- [ ] T037 [US4] Add `wwwroot/handoff-annuities.js` (contracts/handoff-annuities.md). In `app.js`:
  - `applyOptimized` fills rows from `HandoffAnnuities.rows` and lowers no balance;
  - `handoffText` writes the change, removal and addition sentences;
  - `applySimulatorHandoff` reads the hand-off's annuities through `HandoffAnnuities.fromHandoff` and adds the `ownedDropped` note when it dropped any;
  - remove `saleTax`;
  - keep `handoff.annuity`'s fields for Gordon.
- [ ] T038 [P] [US4] In `wwwroot/date-fields.js`, remove the owned DIA bounds. In `wwwroot/styles.css`, remove `.annuity-owned`.
- [ ] T039 [P] [US4] In `wwwroot/scenario-link.js`:
  - `PAID_WITH`/`WRITABLE` lose `owned`;
  - `decode` drops owned rows (`o`, version 1 annuities, missing-row purchases) and returns `droppedOwned`.

  In `app.js`, `applySharedScenario` adds `runner.shared.ownedDropped` when any row was dropped.
- [ ] T040 [US4] In `wwwroot/optimal.js` and `optimal.html` (O13):
  - `applyPurchase` shows the account and the plan start date (`optimal.annuity.boughtFrom`) and changes no balance;
  - remove the balance notes, `SOURCE_FIELDS`' lowering, `readRequest`'s add-back and `removePurchase`'s balance restore;
  - the hand-off item gets `paidWith`, `purchaseDate` and `type`, and drops `saleTax`.

  In `wwwroot/inputs.js`, remove `purchaseTaken` once no caller is left.
- [ ] T041 [US4] Update `wwwroot/i18n/en.json` and `es.json`:
  - add `runner.annuity.intro`, `runner.handoff.changedAnnuity`, `.changedDate`, `.changedPrice`, `.removedAnnuity`, `.addedAnnuity`, `.ownedDropped`, `runner.shared.ownedDropped` and `optimal.annuity.boughtFrom`;
  - reword `server.annuityPaidWith` and the changed titles;
  - remove `runner.annuityLine`, `runner.annuityLine.numbered`, `runner.annuity.owned`, `runner.annuity.paidWith.owned`, `runner.handoff.saleTax`, `server.annuityStart`, `server.annuityInvestment` and the removed Optimal-page note keys.

  Run `node tools/i18n/review-sheet.mjs`.
- [ ] T042 [US4] Run every suite (`dotnet test MonteCarlo.sln`; the Node tests from Git Bash, `gordon` and `i18n` included). T026-T031 pass, and every other test matches the baseline or is explained here. Commit: `#151 Every annuity is a funded, dated purchase; the hand-back keeps planned rows`.

---

## Phase 7: Polish and final checks

- [ ] T043 Re-measure the Optimal page's default result (T005 (d) again into `scratchpad/optimal-default-after.json`) and compare. Update `CLAUDE.md` (R10, plan §7):
  - the Annuity, Optimize, hand-off, shared-link and Optimal-page passages for "every annuity is a purchase", the judge stage and `plannedChanges`;
  - the default outcome and steps where they changed. Until the owner answers plan.md's "Needs the owner" 2, describe a changed outcome without new dollar figures, and remove figures that no longer hold;
  - remove the Brokerage estimated-tax example and the `saleTax` notes.

  Reword `README.md:39`. Check the constitution still agrees with CLAUDE.md.
- [ ] T044 Confirm the Strategy Lab and Model Info are unaffected:
  - `git diff --stat master -- MonteCarloSimulation.Core/` shows comments only;
  - `MonteCarloSimulation.StrategyLab.Tests` passes (its published-data check included);
  - no lab rerun (R10).
- [ ] T045 Copy `Probe151.cs` back in and write `scratchpad/hashes-after.txt`. Hashes (a)-(c) must equal T005's. Compare (e) field by field with T005's: only `amountsConsidered` (and, in an edge case, `totalSteps`) may differ, as "Needs the owner" 1 in plan.md says. Delete the probe from the worktree, and record the outcome under "Final checks".
- [ ] T046 Browser check (quickstart.md) on a port other than 5091 and 5191, with a throwaway `Tiers__Plus__AccessCode` in the environment only:
  - the Annuity tab;
  - the owner's scenario through Optimize;
  - an old link with an owned annuity;
  - the Optimal page's purchase and hand-off;
  - English and Spanish.

  Stop the app by its process id.
- [ ] T047 Run every suite against T001's baseline (`dotnet test MonteCarlo.sln -c Release` too, as CI does, plus the Node tests from Git Bash). Record the pass counts and every difference from the baseline with its reason under "Final checks".
- [ ] T048 Time O11 (research R11): the before build (T006) and the worktree, both Release, through the local web app as a Plus visitor, 12 runs each, alternated, the fastest kept:
  - the regression scenario: after ≤ 2× before;
  - the runner's defaults without annuities: about equal.

  Record both under "Final checks" (durations only), and stop both apps by process id.
- [ ] T049 Commit: `#151 Docs, measurements and final checks`. Push. Update PR #152's body: the FR-001 record, what changed, the hash, timing and suite results, and "Needs the owner" items still open. Keep `Closes #151` and the Claude Code line. Stop before gate 4.

**Final checks**: _(T045, T047 and T048 fill this in)_

---

## Dependencies and execution order

- **Phase 1 → Phase 2 → Phase 3**, strictly. T004 (the failing test pushed) comes before any product code, and T005/T006 before any product code too.
- **US2 (Phase 4)** comes before **US3 (Phase 5)**: the judge stage sizes spare money with US2's set-aside and buys Optimize's own purchase as US2 does.
- **US4 (Phase 6)** comes after US3: the hand-back script needs `plannedChanges` and `account`. Its server and page removal (T033-T036, T038-T039) don't depend on US3 and may start once US2 is committed. Between US2 and US4 the page still adds Optimize's purchase without `paidWith`; the intermediate commits aren't shipped.
- **Phase 7** comes last.
- **Within a story**: tests (written, seen failing) → models → logic → endpoints/page → the story's suite run → commit.

## Parallel opportunities

- T007, T008, T009 and T010 touch different tests or files and can be written together. The same goes for T016-T019 and T026-T031.
- T034, T038 and T039 touch separate files and can go beside T035-T037.

## Implementation strategy

1. **The MVP is US1 + US2.** The owner's bug is fixed and pinned: Optimize never spends planned money, and its own purchase is a planned purchase measured as the engine runs it.
2. **US3** adds the judgment the owner asked for.
3. **US4** removes Already owned from the app and makes the hand-back match.
4. **Polish** documents and measures.

Each phase ends with its suite run and a commit, so the branch is always explainable.
