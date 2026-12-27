---

description: "Task list for #151: Optimize never spends money a planned annuity purchase will use"
---

# Tasks: Optimize never spends money a planned annuity purchase will use

**Input**: Design documents from `specs/019-optimize-planned-purchase/` (spec.md, plan.md, research.md, data-model.md, contracts/, quickstart.md)

**Prerequisites**: plan.md, spec.md (approved at gate 2, 2026-12-27)

**Tests**: Required. FR-001 makes the regression test the first change, and it must fail on today's code. Every later story writes its tests before its code, and runs them to see the new ones fail.

**Organization**: Phase 1 is User Story 5 (the failing test first) plus the baselines. Then come one phase per user story (US1-US4) and a final phase.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on unfinished tasks)
- **[Story]**: The spec's user story (US1-US5)
- Commands: run the Node tests from **Git Bash** (from PowerShell, `bash` is WSL and the `check-handler-work` tests fail falsely). Use CRLF and no BOM on new files, and stage by path.

---

## Phase 1: Baselines and the failing test (US5, FR-001) — before any product change

**Purpose**: Record where today's code stands, prove the bug with a test that fails, and capture the bytes that must not change.

- [ ] T001 Baseline every suite from Git Bash in `C:\src\MonteCarlo-151-optimize-planned-purchase`: `dotnet test MonteCarlo.sln` and `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. Record each project's passed/failed/skipped counts and the Node totals in the Evidence section below.
- [ ] T002 [US5] Write the regression test `Optimize_NeverSpendsTaxDeferredMoneyAPlannedPurchaseWillUse` in `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`, as plan.md §5 describes.
  - The request is the runner's defaults (Tax Deferred 1,000,000) plus `AnnuityRequest { Type = "spia", PaidWith = "taxDeferred", Investment = 400_000, MonthlyAmount = 2_600, PurchaseDate = RetirementDate.AddYears(3) }`, posted to `/api/run/optimize`.
  - Read the `result` event. Assert that `purchase.source.fromTaxDeferred` (0 when no purchase) + 400,000 ≤ 1,000,000, with a message naming both figures.
  - Change no product code.
- [ ] T003 [US5] Run T002's test alone on today's code: `dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~Optimize_NeverSpendsTaxDeferredMoneyAPlannedPurchaseWillUse"`.
  - It MUST fail. Paste the test's full name and failure message into the Evidence section.
  - If it passes, stop and report: the reproduction no longer holds.
- [ ] T004 [US5] Commit only `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs` (and the Evidence section of this file) as `#151 Failing test: Optimize spends Tax Deferred money a planned purchase will use`, with the Co-Authored-By line, and push. The PR stays a draft. CI is expected to fail on this commit until the fix.
- [ ] T005 Build the throwaway hash harness, outside the repo in the scratchpad and never committed, as plan.md §4 describes.
  - It hashes (SHA-256) the serialized `OptimizationResult` and the full NDJSON bytes from `/api/run/optimize` and `/api/optimal`, as a Plus visitor with `TestSpiaRates`, for the seven scenarios without planned purchases.
  - It records each `TotalSteps`.
  - Run it on this commit, before any product change. Record the hashes and step counts in the Evidence section.

**Checkpoint**: The bug is proven by a committed failing test. The baselines are recorded. Product code may now change.

---

## Phase 2: User Story 1 — A planned Tax Deferred purchase keeps its money (Priority: P1) 🎯 MVP

**Goal**: Optimize's own Tax Deferred sizes leave what planned Tax Deferred purchases need (FR-002, FR-003, FR-011). A planned purchase is never returned as owned.

**Independent Test**: The regression test passes. In the regression scenario no plan-start Tax Deferred size Optimize weighs is above 600,000.

### Tests for User Story 1 (write first, see them fail)

- [ ] T006 [P] [US1] In `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`, add `PlannedTaxDeferred_*` tests of `AnnuityPurchase.SetAside` and `AnnuityPurchase.Amounts`:
  - 1,000,000 with a planned 400,000 → sizes up to 600,000;
  - two planned purchases add up;
  - one dated on the plan start date counts;
  - planned purchases needing the whole balance or more → no sizes;
  - an owned annuity sets nothing aside;
  - no planned purchases → exactly today's sizes.
- [ ] T007 [P] [US1] In `OptimizerTests.cs`, add `RegressionScenario_OptimizeLeavesThePlannedTaxDeferredMoney`. It is the Optimizer-level twin of T002: `SpendingOptimizer.Optimize` on the inputs `RunRequest.ToOptimizerInputs` builds for the regression scenario, with Plus purchase options. Assert `Purchase.Source.FromTaxDeferred` (0 without a purchase) + 400,000 ≤ 1,000,000. (Never returning a planned purchase as owned is pinned by T013, where `Move` keeps `Purchase`, and by T016, the hand-back.)
- [ ] T008 [US1] Run T006-T007. The new-behaviour assertions fail (the set-aside doesn't exist yet: compile errors count as failing). Note which ones in the Evidence section.

### Implementation for User Story 1

- [ ] T009 [US1] In `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs`, add `SetAside(template)`, the per-account allocation in data-model.md (date order; money arriving into the account by the planned date, latest first; then the plan-start balance), and `FreeView(template)` for Tax Deferred.
- [ ] T010 [US1] In `AnnuityPurchase.cs`, make `Amounts` step up to `FreeView(template).InitialTaxableBalance`. `Apply` is unchanged and subtracts from the real template. Update the class and method comments.
- [ ] T011 [US1] Run T002, T006 and T007 (they pass), then `dotnet test MonteCarloSimulation.Optimizer.Tests` and `MonteCarloSimulation.Web.Tests` (no new failures). Commit `#151 Optimize sizes its Tax Deferred purchase from money planned purchases don't need`.

**Checkpoint**: The owner's bug is fixed: the regression test is green.

---

## Phase 3: User Story 2 — Optimize moves a planned purchase sooner when that's better (Priority: P1)

**Goal**: The move stage (FR-006 to FR-010, Q6-Q10). Moves are reported in the result, the runner's row is updated in place, never Already owned, and the note names the move.

**Independent Test**: A scenario where moving to the plan start strictly raises the spend reports the move with no second annuity. A scenario where it doesn't keeps the planned purchase unchanged. The hand-back test shows the row updated in place.

### Tests for User Story 2 (write first, see them fail)

- [ ] T012 [P] [US2] In `OptimizerTests.cs`, add `MovableAnnuities_*` tests. Movable: dated after the plan start, with a rate. Not movable:
  - an owned annuity;
  - one dated on the plan start;
  - a Tax Deferred COLA purchase when the plan start is before 59½;
  - a planned DIA, even one whose first payment is within 2 years of the plan start (the owner's gate 3 decision: never move DIAs).
  An after-tax COLA purchase before 59½ is movable. The cap of three doesn't stop a move: with two owned annuities and one planned, the planned one is still movable (Q9, FR-010).
- [ ] T013 [P] [US2] In `OptimizerTests.cs`, add `Move_*` tests:
  - the date and first payment become the plan start;
  - the payment is `MonthlyPayment(options.MonthlyPer100k, price, cola)`;
  - the account, type and COLA are kept;
  - `Purchase` is kept;
  - the price is clamped to what the account can pay on the plan start date;
  - the other annuities and the balances are untouched.
- [ ] T014 [P] [US2] In `OptimizerTests.cs`, add `MovePlanned_*` tests:
  - **A move that wins**, for example a planned SPIA near the end of the horizon with a generous plan-start rate: `MovedPurchases` holds it (`SpendAfter > SpendBefore`), the plan's annuity count is unchanged, and no second annuity is paid with the same money.
  - **A move that doesn't win**: `MovedPurchases` is null and the planned purchase is unchanged.
  - **Steps**: the listener's last count equals `TotalSteps`, including when a kept move shrinks the plan-start stage.
  - **Bytes**: no `movedPurchases` key in the JSON when nothing moved.
  - **A planned DIA is never moved**: a scenario where moving it would otherwise be weighed gives no `movedPurchases` entry for it, and its row is unchanged.
  - **The cap (FR-010)**: with two owned annuities and one planned, a winning move is still made, the plan still holds three annuities, and Optimize adds none of its own.
- [ ] T015 [P] [US2] In `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`, add `APlannedPurchase_MovedSooner_IsReportedNotAdded`. Through `/api/run/optimize`: `movedPurchases[0].annuityIndex` is the row, `to` is the plan start, the result equals `SpendingOptimizer.Optimize` on the same inputs, and `totalSteps` equals `SpendingOptimizer.TotalSteps`.
- [ ] T016 [P] [US2] Create `tools/handoff-annuities/handoff-annuities.test.mjs` (loads `wwwroot/handoff-annuities.js` through `vm`, like `run-sort.test.mjs`), per contracts/handoff-annuities.md:
  - a move gives an `update` for its row with the new date, payment and price, and no `paidWith`;
  - entered planned rows are never made owned;
  - without `movedPurchases`, `updates` is empty and `added` matches today's `applyOptimized` output (the plan-start purchase without `paidWith`, then arrival purchases with `paidWith`, `purchaseDate` and `arrival`).
- [ ] T017 [P] [US2] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, add a test that `index.html` loads `handoff-annuities.js` after `run-sort.js` and before `app.js`, that the script has no `document`, `I18n` or `t(`, and that `app.js` calls `HandoffAnnuities.rows`.
- [ ] T018 [US2] Run T012-T017. They fail (missing members, a missing script, a missing load). Note this in the Evidence section.

### Implementation for User Story 2

- [ ] T019 [US2] In `MonteCarloSimulation.Optimizer/OptimizationModels.cs`, add the `PlannedPurchaseMove` record (data-model.md) and `SpendOptimum.MovedPurchases` (`IReadOnlyList<PlannedPurchaseMove>?`, `[JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]`), with comments.
- [ ] T020 [US2] In `AnnuityPurchase.cs`, add `MovableAnnuities(template, options)` and `Move(template, options, index)` (plan.md §2).
- [ ] T021 [US2] In `MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`:
  - Add the `MovePlanned` stage inside `Purchases` (so `ChooseMix`'s purchase stages and its `PlanSteps - ages` report-at-once include it), after the plan without purchases and before `BuyOnRetireOn`. It runs even when the plan already holds three annuities: a full search per movable annuity in date order, kept only on a strictly higher midpoint spend, each kept move the base for the next.
  - Pass the moved template on to `BuyOnRetireOn` and the arrival stages. The Retire On decision's `SpendWithout` is the plan after moves.
  - Set `MovedPurchases`.
  - Make `PlanSteps` add `ages` per movable annuity. When a kept move shrinks a later stage, report its missing steps at once (`progress.Done(n)`).
  - Update the `TotalSteps` and `Optimize` comments.
- [ ] T022 [US2] Create `MonteCarloSimulation.Web/wwwroot/handoff-annuities.js` (`window.HandoffAnnuities.rows`, no DOM, no text) per contracts/handoff-annuities.md, and load it in `wwwroot/index.html` after `run-sort.js`, before `app.js`.
- [ ] T023 [US2] In `wwwroot/app.js`:
  - Make `applyOptimized` (from line 1988) build its rows with `HandoffAnnuities.rows(request.annuities, optimum)`. Apply each `update` to its existing row (purchase date through the shared date field, Return (monthly $), Investment; Paid with untouched; `updateAnnuityRow`), then call `addHandoffAnnuities(added)`. Keep the moves on `handoff.moved`.
  - In `handoffText`'s `optimized` branch, add one `runner.handoff.movedAnnuity` sentence per move, then `runner.handoff.futureRate` once.
- [ ] T024 [US2] Add `runner.handoff.movedAnnuity` to `wwwroot/i18n/en.json` and its Spanish to `es.json`. Placeholders: `{n}` (the row), `{account}`, `{from}`, `{to}`, `{amount}`, `{payment}`, `{cola}`. Run `node tools/i18n/review-sheet.mjs`, which updates `docs/i18n-review.csv`.
- [ ] T025 [US2] Run T012-T017 (they pass), then `dotnet test MonteCarlo.sln` and the Node tests from Git Bash. Commit `#151 Optimize moves a planned purchase sooner when that raises the spend`.

**Checkpoint**: Planned purchases are taken into account, moved instead of doubled, and never returned as owned.

---

## Phase 4: User Story 3 — The same protection for Brokerage and Roth purchases (Priority: P1)

**Goal**: Optimize's own after-tax sizes and `Source` leave Brokerage and Roth money set aside for planned purchases (FR-004).

**Independent Test**: With a planned Brokerage purchase, and separately a planned Roth one, every after-tax size plus the planned prices stays within what Brokerage nets plus the reachable Roth.

### Tests for User Story 3 (write first, see them fail)

- [ ] T026 [P] [US3] In `OptimizerTests.cs`, add `PlannedAfterTax_*` tests of `AfterTaxAmounts` and `Source` with:
  - a planned Brokerage purchase (capacity drops by its price; basis and gain drop in proportion);
  - a planned Roth purchase dated before 59½ (off basis first) and one at or after 59½ (off gains first);
  - `Source` with free Brokerage paying first and Roth the rest;
  - no planned purchases → exactly today's sizes and `Source`.
- [ ] T027 [P] [US3] In `RunOptimizeEndpointTests.cs`, add `APlannedBrokeragePurchase_KeepsItsMoneyFromOptimizesAfterTaxPurchase`. The runner's defaults plus a planned Brokerage purchase, with conditions where Optimize prefers after-tax money (for example a small Tax Deferred balance): the after-tax purchase's Brokerage take plus the planned price fits Brokerage.
- [ ] T028 [US3] Run T026-T027 and see the new assertions fail. Note this in the Evidence section.

### Implementation for User Story 3

- [ ] T029 [US3] In `AnnuityPurchase.cs`, extend `FreeView` to Brokerage (basis and gain in proportion) and Roth (gains or basis first by the planned date's 59½), and make `AfterTaxAmounts` and `Source` read the free view.
- [ ] T030 [US3] Run T026-T027 (they pass) and the Optimizer and Web suites. Commit `#151 Optimize's after-tax purchase leaves planned Brokerage and Roth money alone`.

---

## Phase 5: User Story 4 — Money arriving later is counted once (Priority: P2)

**Goal**: Money arriving counts toward later planned purchases from its account, and Optimize's after-arrival sizes leave it (FR-002, FR-005; replaces spec 008's rule).

**Independent Test**: The spec's Story 4 scenarios: 200,000 free at the plan start, at most 250,000 after the arrival, and no effect on another account.

### Tests for User Story 4 (write first, see them fail)

- [ ] T031 [P] [US4] In `OptimizerTests.cs`, add `PlannedWithArrival_*` tests:
  - Story 4 #1: Tax Deferred 300,000, a Tax Deferred arrival of 500,000 at the end of year 3, a planned 600,000 in year 5 → plan-start Tax Deferred sizes up to 200,000, and no opportunity after the arrival;
  - Story 4 #2: an after-tax arrival of 500,000, a planned 250,000 Brokerage purchase on or after its purchase date → `Available` 250,000;
  - Story 4 #3: a planned purchase from another account leaves the opportunity unchanged.
- [ ] T032 [US4] In `OptimizerTests.cs:1021-1033`, change the existing assertion that pins spec 008's rule: `Available` becomes 250,000, not 500,000. Rewrite its comment for FR-005.
- [ ] T033 [US4] Run T031-T032 and see them fail. Note this in the Evidence section.

### Implementation for User Story 4

- [ ] T034 [US4] In `AnnuityPurchase.cs`, cap `ArrivalOpportunities`' `Available` at the row's amount less `SetAside`'s `FromArrival[row]`. A row with less than one step left gives no opportunity. Rewrite the comment that said planned purchases aren't subtracted (lines 76-82).
- [ ] T035 [US4] Run T031-T032 (they pass) and the Optimizer and Web suites. Commit `#151 Optimize's purchases after money arrives leave what planned purchases need`.

---

## Phase 6: Polish, verification and records

- [ ] T036 Run the T005 hash harness again on the finished code. Every hash and step count for the seven scenarios without planned purchases must match the baseline (FR-013, SC-006). Record both lists in the Evidence section. Stop and report any difference.
- [ ] T037 SC-003 check (throwaway, not committed): run the plan the regression scenario returns on 300 fixed markets (seeded) at Optimize's spend. Record:
  - the plan-start Tax Deferred purchase, which must be ≤ 600,000;
  - in how many markets the planned purchase is bought in full, which must be > 0.
- [ ] T038 Measure run time (Release, the local web app as a Plus visitor, fastest of 12): Optimize on the runner's defaults with and without a planned Tax Deferred purchase. Record durations only.
- [ ] T039 [P] Update `CLAUDE.md`:
  - the Optimizer's annuity-purchase rules: money set aside for planned purchases; the after-arrival rule replacing "not subtracted"; the move stage; `MovedPurchases`; `TotalSteps` (+ages per movable planned purchase);
  - the runner's Optimize hand-back: `handoff-annuities.js`, the moved row updated in place, never Already owned, `runner.handoff.movedAnnuity`;
  - the measured run time.
- [ ] T040 Run every suite from Git Bash (`dotnet test MonteCarlo.sln`, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`) and compare with T001: the new tests added, and no test lost or newly failing. Confirm `git diff origin/master -- MonteCarloSimulation.Core` is empty (FR-014). Record the counts in the Evidence section.
- [ ] T041 Browser check (quickstart.md §5, the constitution's user-visible rule) at http://localhost:5091 with a Plus code: the planned row stays planned, a moved SPIA row updates in place with the note's sentence, Tax Deferred is lowered only by Optimize's own purchase, and the Spanish note works. Kill any stray `MonteCarloSimulation.Web` process afterwards.
- [ ] T042 Commit `#151 CLAUDE.md, review sheet and verification records` and push. Add the FR-001 evidence (T003's failing test name and message, and T011's passing run) to the PR description, through `gh api -X PATCH repos/esscott1/MonteCarlo/pulls/152 -F body=@file`, keeping `Closes #151`.

---

## Evidence (filled in during implementation)

- **T001 baseline counts**: _pending_
- **T003 failing test (name and message)**: _pending_
- **T005 baseline hashes and step counts**: _pending_
- **T008 / T018 / T028 / T033 tests seen failing before their code**: _pending_
- **T011 regression test passing**: _pending_
- **T036 hashes after the fix (must equal T005)**: _pending_
- **T037 SC-003 figures**: _pending_
- **T038 run times**: _pending_
- **T040 final counts against T001**: _pending_

---

## Dependencies & Execution Order

- **Phase 1** (T001-T005) comes first and in order. No product file changes before T004 is committed and T005 has recorded the baseline hashes.
- **Phase 2 (US1)** depends on Phase 1. `SetAside`/`FreeView` (T009) are used by US2-US4.
- **Phase 3 (US2)** depends on US1 (`FreeView` sets a moved purchase's price limit).
- **Phases 4 (US3) and 5 (US4)** depend on US1 only. Each can go before or after US2, but all touch `AnnuityPurchase.cs`, so do them one at a time.
- **Phase 6** depends on all stories.
- **Within each story**: write the tests, see them fail, implement, see them pass, commit.

### Parallel opportunities

- T006 and T007 (different test methods in one file: write together, then run).
- T012-T017 are separate tests and files: the Optimizer tests, the endpoint test, the Node test and PagesTests can be written together.
- T026 with T027, and T031 alone. T039 in parallel with T036-T038.

## Implementation Strategy

1. **MVP**: Phase 1, then Phase 2. That fixes the owner's bug with the test that proved it.
2. Then US2 (the owner's Q3: move, don't double), US3, US4, each tested first and committed on its own.
3. Phase 6 proves nothing else moved (the hashes), records the evidence, and checks the page in a browser before gate 4.
