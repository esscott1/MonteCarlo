# Tasks: Optimize keeps or replaces a planned annuity purchase

**Input**: spec.md, plan.md, research.md, data-model.md, contracts/, quickstart.md in `specs/019-optimize-planned-purchase/`

**Tests**: required. The failing test comes first (FR-001), and every later test is seen failing before its code.

**Rules**:
- Paths are relative to `C:\src\MonteCarlo-151-optimize-planned-purchase`. "Scratchpad" means `C:\Users\erics\AppData\Local\Temp\claude\s\886540339830\scratchpad\annuity-bug\`.
- Commit at the end of each phase: stage by path, keep CRLF, add the Co-Authored-By line.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [X] T001 From Git Bash on the current HEAD, run `dotnet test MonteCarlo.sln` and `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`, and record the pass counts (and any failure by name) under "Baseline". If a build fails with MSB3021/MSB3027, stop only a process you started.

**Baseline** (HEAD 5f22b18, Git Bash, Debug): every test passes. Core.Tests 394, Optimizer.Tests 98, Web.Tests 374, StrategyLab.Tests 27, Node tests 149.

**Merged baseline** (a0dac11, after merging master dd18162 (#153); Git Bash, Debug): every test passes. Core.Tests 394, Optimizer.Tests 104 (98 + T007's 6), Web.Tests 375 (374 + T002), StrategyLab.Tests 27, Node tests 150 (149 + 1 new date-fields test from master). Master's merge changed no `.cs` file but `PagesTests.cs` (`git diff 63405f9 origin/master --stat -- '*.cs'`), so T005's before-hashes stand.

---

## Phase 2: User Story 1 - The failing test comes first (P1) 🎯

- [X] T002 [US1] Add `OptimizeWithAPlannedTaxDeferredPurchase_NeverStarvesIt` to `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs` (research R1).
  - Setup: as a Plus visitor, post the runner's defaults plus a planned 400,000 Tax Deferred SPIA on 2030-01-01 to `POST /api/run/optimize`.
  - Read the result JSON with `TryGetProperty` only.
  - Assert, per account, that Optimize's purchases plus the planned rows not in `replacedPurchases` fit the balance plus money arriving before their dates, with a message naming both figures.
- [X] T003 [US1] Run it alone on today's code and confirm it fails on the assertion. Record its name and actual message under "FR-001 record".
- [X] T004 [US1] Commit only that test file and this record: `#151 Failing test: Optimize starves a planned Tax Deferred purchase`. Push with `timeout 90 git push`. **No product code may change before this push.**

**FR-001 record**: on HEAD 5f22b18 (no product code changed), `dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~OptimizeWithAPlannedTaxDeferredPurchase_NeverStarvesIt"` fails on its assertion (Failed: 1, Passed: 0) with:

```
Tax Deferred spoken for: 1,400,000 (Optimize's own 1,000,000 + planned 400,000), more than the 1,000,000 Tax Deferred holds
```

---

## Phase 3: Before-hashes (FR-006)

- [X] T005 Write a throwaway probe test in the scratchpad (never committed; copy it into `MonteCarloSimulation.Web.Tests/` only to run it, then delete it). It writes SHA-256 hashes of the NDJSON to `scratchpad/hashes-before.txt` for scenarios with no planned purchases, as a Plus visitor:
  - `POST /api/run/optimize` with the runner's defaults;
  - the same with a Tax Deferred money-arriving row;
  - the same with an already owned annuity;
  - `POST /api/optimal` with its defaults.
- [X] T006 Build the T004 commit in Release from `git archive` in `scratchpad/before/`, for T023's timing.

**Before-hashes** (T005, on the T004 commit, Release): five scenarios (the four above plus `/api/optimal` with Let the Optimizer choose the mix), identical over three runs. Progress events are written from worker threads and can arrive out of order, so the probe hashes the stream with its `progress` lines sorted and every other line as sent.

---

## Phase 4: User Story 2 - Keep, with money set aside (P1)

- [X] T007 [P] [US2] In `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`, add:
  - `Sizes_BesideAPlannedTaxDeferredPurchase_LeaveItsPrice`;
  - `AnAfterTaxPurchase_LeavesPlannedBrokerageAndRothMoney`;
  - `SetAside_CountsMoneyArrivingBeforeThePlannedDate` (Tax Deferred 300,000, a Tax Deferred arrival of 500,000 at the end of year 3, a planned 600,000 in year 5 → sizes up to 200,000);
  - `ArrivalOpportunities_LeaveAPlannedPurchasesShare` (an after-tax 500,000 arrival and a planned 250,000 Brokerage purchase → `Available` 250,000), replacing the spec 008 case at lines 1021-1033;
  - `PlannedPurchasesNeedingTheWholeAccount_LeaveNoSizesFromIt` (the set-aside floors at 0);
  - `WithoutPlannedPurchases_SizesAreUnchanged`.
- [X] T008 [US2] Run T007's tests and confirm they fail before any code. Note which.
- [X] T009 [US2] In `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs`, add `SetAside` (plan, Design "Keep"). `Amounts`, `AfterTaxAmounts` and `Source` read its `Free` copy, and `ArrivalOpportunities` uses each row's amount less its set-aside. Update the comments.
- [X] T010 [US2] Run `MonteCarloSimulation.Optimizer.Tests` and `MonteCarloSimulation.Web.Tests`. T007's tests pass, and the rest match the baseline and T002 now passes (with no replace yet, every planned purchase is kept and its money fits). Commit: `#151 Optimize leaves a planned purchase's money`.

**T008 record**: before T009, `Sizes_BesideAPlannedTaxDeferredPurchase_LeaveItsPrice`, `AnAfterTaxPurchase_LeavesPlannedBrokerageAndRothMoney`, `SetAside_CountsMoneyArrivingBeforeThePlannedDate`, `ArrivalOpportunities_LeaveAPlannedPurchasesShare` and `PlannedPurchasesNeedingTheWholeAccount_LeaveNoSizesFromIt` failed on their assertions. `WithoutPlannedPurchases_SizesAreUnchanged` passed: it pins behaviour that must not change, so it can't fail before the code. **T010 record**: Optimizer.Tests 104 (98 + 6), Web.Tests 375 (374 + T002, which passes now), all passing.

---

## Phase 5: User Story 3 and 4 - Replace, several purchases, other accounts (P1/P2)

- [X] T011 [P] [US3] In `OptimizerTests.cs`, add:
  - `APlannedPurchaseAtAPoorRate_IsReplaced` (its entered payment far below today's rate);
  - `APlannedPurchaseAtAGoodRate_IsKept` (its entered payment far above);
  - `ReplacingWithNothing_RemovesIt` (QD);
  - `ReplaceWins_OnlyOnAStrictlyHigherSpend` (QB; the internal comparison).
- [X] T012 [US4] In `OptimizerTests.cs`, add:
  - `SeveralPlannedPurchases_AreDecidedOneAtATimeByDate` (QC);
  - `APlannedBrokeragePurchase_AndARothOne_AreKeptOrReplaced` (QA);
  - `APlannedPurchaseBesideMoneyArriving_IsKeptOrReplaced` (QA);
  - `ThreeAnnuities_ReplacingOneFreesASlotForOptimizesOwn` (spec edge case);
  - `TotalSteps_CountTheReplaceChecks_AndTheListenerHearsExactlyThatMany` (also with `OptimizeMix`);
  - `WithoutPlannedPurchases_TotalStepsAreUnchanged`.
- [X] T013 [P] [US3] In `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`, add `Optimize_ReportsReplacedPurchases_AndEqualsTheOptimizer`. In `OptimizerTests.cs`, add `RegressionScenario_ThePlanBuysEachKeptPurchaseInSomeMarkets` (SC-003): run the returned plan on 300 fixed seeded paths (`PathSimulator.SeededPaths`) at the recommended spend, and check each kept planned purchase is bought in full on at least one.
- [X] T014 [P] [US3] Add `tools/handoff-annuities/handoff-annuities.test.mjs`:
  - `kept` keeps every row without `replacedPurchases`;
  - it drops the replaced ones in order;
  - it gives `{ n, price, date, account }` per replaced row.

  In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, check that `index.html` loads `handoff-annuities.js` before `app.js`, and that it uses no DOM and no `t()`.
- [X] T015 [US3] Run T011-T014 and confirm they fail or don't compile before any code. Note which.
- [X] T016 [US3] In `MonteCarloSimulation.Optimizer/OptimizationModels.cs`, add `ReplacedPurchase` and `SpendOptimum.ReplacedPurchases` (`JsonIgnore(WhenWritingNull)`).
- [X] T017 [US3] In `MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`:
  - rename today's `Purchases` to `BuyAll`;
  - add the keep-or-replace `Purchases` around it (plan, Design "Replace");
  - count its steps on the upper bound, reporting unused steps at once.
- [X] T018 [US3] Add `MonteCarloSimulation.Web/wwwroot/handoff-annuities.js`, and load it in `index.html` before `app.js`. In `app.js`, keep its BOM:
  - `applyOptimized` removes the replaced rows before adding Optimize's;
  - `handoffText` adds `runner.handoff.replaced`/`.removed`.

  Add those keys and `.replacedNow`/`.replacedOn` to `i18n/en.json` and `es.json`, then run `node tools/i18n/review-sheet.mjs`.
**T015 record** (before T016-T018):
- `OptimizerTests.cs` didn't compile: `SpendOptimum.ReplacedPurchases`, `SpendingOptimizer.ReplaceWins` and `PathSimulator.RunViaEngine` (a test helper beside `SurvivesViaEngine`, added with T017) didn't exist.
- With only T016's model and those two helpers in place (the keep-or-replace wrap not yet written), 7 of the 11 failed on their assertions: `APlannedPurchaseAtAPoorRate_IsReplaced` (no `ReplacedPurchases`), `ReplacingWithNothing_RemovesIt`, `SeveralPlannedPurchases_AreDecidedOneAtATimeByDate`, `APlannedBrokeragePurchase_AndARothOne_AreKeptOrReplaced` and `APlannedPurchaseBesideMoneyArriving_IsKeptOrReplaced` (replaced indexes `[]`), `TotalSteps_CountTheReplaceChecks_AndTheListenerHearsExactlyThatMany` (65 steps, expected 130), `ThreeAnnuities_ReplacingOneFreesASlotForOptimizesOwn` (no steps beyond the ages). Four passed: `ReplaceWins_OnlyOnAStrictlyHigherSpend` (the rule alone, written with its helper), `APlannedPurchaseAtAGoodRate_IsKept` and `RegressionScenario_ThePlanBuysEachKeptPurchaseInSomeMarkets` (keeping already works since Phase 4), and `WithoutPlannedPurchases_TotalStepsAreUnchanged` (pins what must not change).
- `Optimize_ReportsReplacedPurchases_AndEqualsTheOptimizer` failed on its assertion ("no replacedPurchases in the result"), `ScenarioRunner_OptimizesHandBack_ComesFromHandoffAnnuities` on the missing `/handoff-annuities.js` (404), and `handoff-annuities.test.mjs` on the missing script (ENOENT).

- [X] T019 [US3] Run every suite. T002 and T011-T014 pass, and the rest match the baseline. Commit: `#151 Optimize keeps or replaces each planned purchase`.

**T019 record** (Git Bash, Debug): every test passes. Core.Tests 394, Optimizer.Tests 115 (104 + 11), Web.Tests 377 (375 + 2), StrategyLab.Tests 27, Node tests 154 (150 + 4). Against the merged baseline, only tests were added. Three existing tests in `RunOptimizeEndpointTests.cs` changed, because a scenario with a planned purchase now runs a replace check:
- `AScenarioWithThreeAnnuities_WeighsNoPurchase`: its third annuity, a planned Brokerage purchase, is now owned. With a planned one among the three, replacing it frees a slot (the spec's edge case, covered by `ThreeAnnuities_ReplacingOneFreesASlotForOptimizesOwn`), so purchases are weighed.
- `AScenarioThatOwnsAnAnnuity_StillWeighsBuyingMore_AddedBesideIt`: "at most one more annuity" allows one more for each planned purchase replaced.
- The class's `PostAsync` gives the client 10 minutes instead of HttpClient's 100 seconds: in a Debug build beside the other suites, the planned-purchase tests and `OptimalEndpointTests` (which ran beside them) passed 100 seconds.

`Optimize_ReportsReplacedPurchases_AndEqualsTheOptimizer` first used a poor planned purchase dated 2030-01-01. It was kept, a tie: on the runner's defaults the Tax Deferred money is spent on withdrawals and conversions by 2030, so the planned purchase is rarely bought whatever its rate. The test now dates it on the plan start date, where it's bought in every market, and replacing wins.

---

## Phase 6: Final checks

- [X] T020 Copy the probe back in, write `scratchpad/hashes-after.txt`, and check it equals T005's (FR-006). Delete the probe from the worktree, and record the result under "Final checks".
- [X] T021 Update `CLAUDE.md` (the Optimizer's purchase passage, `ArrivalOpportunities`' rule, the runner's hand-back, `TotalSteps`) without dollar figures. Confirm `MonteCarloSimulation.Core/` is unchanged and no Strategy Lab rerun is needed (research R5).
- [X] T022 Run every suite against T001's baseline, including `dotnet test MonteCarlo.sln -c Release` as CI does, and the Node tests from Git Bash. Record the counts and any difference with its reason.
- [X] T023 Time SC-005: the T006 build against the worktree, both in Release, through the local web app as a Plus visitor (throwaway access code in the environment only, a port other than 5091 and 5191). Use the owner's scenario, 12 runs each, alternated, fastest kept. After must be ≤ 2× before. Record both durations, and stop the apps by process id. If it's over 2×, report it to the owner; don't change the rule.
- [X] T024 Do the browser check (quickstart.md), in English and Spanish.
- [X] T025 Commit: `#151 Docs and final checks`. Push, check CI passes on PR #152 (FR-008), and update its body with the FR-001 record, the hash, suite and timing results, keeping `Closes #151`. Stop before gate 4.

**Final checks**:
- **T020, hashes (FR-006)**: `hashes-after.txt`, on fec2d58 in Release, is identical to T005's `hashes-before.txt` for all five scenarios (status, SHA-256 and byte count). The probe was deleted from the worktree after the run.
- **T021**: `git diff origin/master -- MonteCarloSimulation.Core` is empty. The Strategy Lab passes no purchase options and holds no annuities, so no rerun is needed (research R5).
- **T022, suites**: Release (`dotnet test MonteCarlo.sln -c Release`, as CI) and Debug both pass every test: Core.Tests 394, Optimizer.Tests 115, Web.Tests 377, StrategyLab.Tests 27; Node tests 154 from Git Bash. Against the merged baseline (394, 104, 375, 27, 150) only tests were added: 11 Optimizer, 2 Web, 4 Node; none lost. Three existing tests changed (T019 record).
- **T023, timing (SC-005)**: over the 2× limit, reported to the owner, the rule unchanged. The owner's scenario through `POST /api/run/optimize` on the local web app, both Release, as a Plus visitor, alternated: the T006 build (56 steps) and the worktree (112 steps: the keep search and one replace check). Fastest of 8 runs each on a quiet machine: before 2.19 s, after 4.96 s, **2.26×**. A first pass of 12 each was disturbed by other load on the machine (before 3.3-15.8 s, after 16.3-28.8 s) and isn't used. The after app run alone: 5.2-6.2 s. The same scenario without the annuity takes 2.3-2.9 s on both builds, so the time is about one more Optimize for the replace check, plus a little.
- **T024, browser check** (Release, Plus, headless Chrome, port 5392):
  - The owner's scenario (the defaults plus a planned 400,000 Tax Deferred SPIA paying 2,600 a month on 2030-01-01): Optimize **kept** it. It bought 600,000 with Tax Deferred now (Tax Deferred shows 400,000 left) and planned 1,000,000 from Brokerage on 2038-01-01. The planned row stays unchanged. But in the run that followed, it was bought in full in 0 of 20 runs (1 bought about 7% of it, 19 fell short before buying it): the withdrawals and Roth conversions spend the remaining Tax Deferred before 2030 (in one surviving run, Tax Deferred was 0 by the end of 2029). The same scenario at a poor rate (400 a month) is also kept: keeping and replacing tie, since the purchase is rarely bought. This is the spec's Q4 (planned money isn't protected from conversions or withdrawals), but it leaves the owner's symptom: a row that pays in almost no run.
  - A poor planned purchase on the plan start date (400,000 paying 400 a month on 2027-01-01): Optimize **replaced** it. The row is gone, Optimize's own 1,000,000 Tax Deferred annuity and its 2038 Brokerage purchase are added, and the note says "It replaced your $400,000 annuity planned with Tax Deferred money on Jan 1, 2027, buying a $1,000,000 annuity now and a $1,000,000 annuity on Jan 1, 2038 in its place." In Spanish: "Reemplazó su anualidad de $400,000 planeada con dinero con impuestos diferidos para el 1 ene 2027, y compró una anualidad de $1,000,000 ahora y una anualidad de $1,000,000 el 1 ene 2038 en su lugar." No console errors.

---

## Phase 7: Keep a planned purchase only when it's bought (gate 4 review, QE / FR-009)

The owner's decision: "only keep the planned purchase if it actually gets bought, accept 2.26×". Same rules: tests first and seen failing, Core unchanged, CRLF, stage by path.

- [X] T026 Record QE, FR-009, the new SC-003 and SC-005 (2.26×) in spec.md, and these tasks. Commit the docs alone: `#151 Spec: keep a planned purchase only when it's bought`.
- [X] T027 [P] Tests in `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`:
  - `OwnersScenario_TheUnboughtPlannedPurchaseIsNotKept`: the runner's defaults and the planned 400,000 Tax Deferred SPIA on 2030-01-01; it's replaced, and its reported share is below 82.5%;
  - `KeptPlannedPurchases_AreBoughtInFullInAtLeast825PercentOfTheSearchsPaths`: for each kept planned purchase, rebuild the returned plan and run each of the search's own seeded paths through the engine (`PathSimulator.RunViaEngine`) at the recommended choices;
  - `APlannedPurchaseBoughtInEveryMarket_IsStillKept`: a good rate on the plan start date;
  - `Keepable_AtTheLine`: 82.5% of the paths keeps, one path fewer doesn't.
- [X] T028 [P] In `RunOptimizeEndpointTests.cs`, `OwnersScenario_ThePlannedRowIsReplaced_NotKeptUnbought`: the owner's scenario through `/api/run/optimize`. The 2030 row must not come back kept: it's in `replacedPurchases`, marked `unbought` with a bought-in-full share below 82.5% (Optimize's own paths are measured by the Optimizer tests, which can reach them). In `tools/handoff-annuities/handoff-annuities.test.mjs`, each replaced row also carries `unbought` and its `boughtInFull` share.
- [X] T029 Run T027-T028 on 2073afb and confirm they fail or don't compile. Record the names and messages, then commit and push the tests alone: `#151 Failing tests: keep a planned purchase only when it's bought`.
**T029 record** (on 7ac9fa5: 2073afb's code with Phase 7's docs; no code changed):
- `OptimizerTests.cs` doesn't compile: `ReplacedPurchase.BoughtInFullShare`, `ReplacedPurchase.Unbought`, `SpendingOptimizer.KeepBoughtInFullShare` and `SpendingOptimizer.Keepable` don't exist (T030 records how the Optimizer tests fail once those exist but the rule isn't wired).
- `OwnersScenario_ThePlannedRowIsReplaced_NotKeptUnbought` fails on its assertion: "the planned 2030 Tax Deferred row came back kept".
- `ScenarioRunner_OptimizesHandBack_ComesFromHandoffAnnuities` fails: `app.js` has no `runner.handoff.removedUnbought`.
- `handoff-annuities.test.mjs`: 2 of 5 fail (no `unbought`/`boughtInFull` on a replaced row).

- [X] T030 Code (Optimizer): `SpendingOptimizer.Purchases` measures the kept plan's bought-in-full share on the search's paths (a full engine run per path through `PathSimulator.RunViaEngine`, reading `AnnuityPurchaseShareEach`; no Core change) and replaces when it's below 82.5%. `ReplacedPurchase` gains `BoughtInFullShare` and `Unbought`.
- [X] T031 Code (page): `handoff-annuities.js` passes `unbought`/`boughtInFull`; the note gives the reason for an unbought one in English and Spanish, and says what Optimize bought once, not twice. Review sheet regenerated.
- [X] T032 Run every suite; adjust any earlier test whose planned purchase isn't bought often enough to be kept under QE, saying why. Commit: `#151 Keep a planned purchase only when it's bought`.
**T030-T032 record**:
- After the failing-tests commit, the Optimizer tests' `OwnersScenario` was made to mirror the endpoint exactly (167 paths, the Automatic order, the seed SPIA rates the endpoint reads); the first version (60 paths, other rates, Tax-optimized) was already replaced on spend, so it didn't show the bug. With `ReplacedPurchase`'s new fields and `Keepable` in place but the rule not wired, `OwnersScenario_TheUnboughtPlannedPurchaseIsNotKept` failed: "the 2030 Tax Deferred purchase came back kept, bought in full on 0.0% of the search's paths", and `KeptPlannedPurchases_AreBoughtInFullInAtLeast825PercentOfTheSearchsPaths` failed: "planned purchase 0 on 1/1/2030 kept, bought in full on only 0.0% of the search's 167 paths". `APlannedPurchaseBoughtInEveryMarket_IsStillKept` and `Keepable_AtTheLine` passed. Wired, all four pass.
- The note: the replacement sentence no longer lists the purchases; it follows the sentences that already describe them (`replacedOne`/`replaced`, `removed`/`removedUnbought`, `unboughtWhy`), so each purchase is described once and nothing else said changed.
- One earlier test changed: `AGoodRate_BuysAfterTheMoneyArrives_FromBrokerage_AndThePlanIsThatPurchasesOwnSearch` compared Optimize's plan with Optimize run again on the template holding its arrival purchase. That purchase is a planned one in the template, bought in full in fewer than 82.5% of the markets, so the second Optimize now replaces it and the two differ (age 69 against 68). The test means the plan search on that template, so it now calls `SpendingOptimizer.PlanOnly` (the plan search alone, internal, for tests). Optimize's own arrival purchases aren't planned purchases and aren't affected.
- Suites (Release, Git Bash): Core 394, StrategyLab 27, Optimizer 119, Web 378, all passed; Node 155 passed.
- [X] T033 Hash probe again (copied in, then deleted): identical to T005's.
  **Record**: on 7a1b3d6, all five hashes identical to T005's (runner defaults, Tax Deferred arrival, owned annuity, Optimal defaults, Optimal with the mix chosen).
- [X] T034 Timing as T023 (fastest of 8 alternated, Release, Plus). At most 2.26×; above about 2.5×, report.
  **Record** (over 2.26×, under 2.5×; reported to the owner, the rule unchanged): the owner's scenario, the T006 build (cc98304, 56 steps) 0.61 s against 7a1b3d6 (112 steps) 1.51 s: **2.47×**. Measured the same way at the same time, 2073afb (Phase 5, 112 steps) took 1.37 s against 7a1b3d6's 1.48 s (1.09×), so Phase 5 alone is about 2.23× today, matching T023's 2.26×, and the bought-in-full count adds about 0.1 s. Both results spend the same; 7a1b3d6 replaces the 2030 row (bought in full on 0% of the paths).
- [X] T035 Browser check of the owner's scenario (English and Spanish): the Annuity tab, the note, and how many runs pay each row.
  **Record**: the 2030 row is gone. The Annuity tab holds Optimize's two purchases: an annuity bought at the plan start with Tax Deferred money (shown as owned, Tax Deferred lowered to 0), paid in 20 of 20 runs, and one planned from Brokerage on 2038-01-01, bought in full in 16 of 20 runs, in part in 1, and 3 runs fell short before buying it. The note describes each purchase once, then "They replace your … annuity planned with Tax Deferred money on Jan 1, 2030, which the plan could pay for in full in only 0.0% of its simulated markets.", in Spanish too; no console errors.
- [X] T036 CLAUDE.md. Commit, push, CI green, PR body updated (`Closes #151` kept). Stop before gate 4.

---

## Dependencies

- Phase 1 → Phase 2 (T004 pushed) → Phase 3 → Phase 4 → Phase 5 → Phase 6.
- Within a phase, tests come first and are seen failing, then the code, then the suite run and the commit.
- **[P] tasks** touch different files: T011 (Optimizer tests) beside T013 and T014. T012 shares T011's file, so it follows it.

## Strategy

The MVP is US1 + US2: the bug is pinned and Optimize no longer spends planned money. Phase 5 adds the replace choice the owner asked for. Phase 6 checks and documents.
