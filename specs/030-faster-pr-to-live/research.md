# Research: Faster from pull request to live

Local times are Release builds on the owner's 12-core machine, 2026-12-31, one project at a time. CI times are from run 53022338671.

## R1. Where the time goes

| Project | Local | CI | CI ÷ local |
|---|---|---|---|
| Optimizer.Tests | 148 s (162 tests) | 418 s | 2.8 |
| Web.Tests | 82 s (425 tests) | 172 s | 2.1 |

`StopWorkSolverTests` takes 146 s and runs one test at a time, beside `OptimizerTests` (30.5 s). The ten slowest tests in `Optimizer.Tests`, all in `StopWorkSolverTests`:

| Test | Local |
|---|---|
| `Solve_…_OnBothSidesOfEachBoundary` | 21.5 s |
| `…_ForOtherHouseholds("one planned")` | 14.6 s |
| `…("three planned")` | 13.8 s |
| `…("graduated")` | 12.4 s |
| `…("several arrivals")` | 10.3 s |
| `…("one replaced")` | 8.4 s |
| `Solve_MoreCertaintyOrMoreSpending_NeverNeedsFewerYears` | 8.1 s |
| `…("job starts later")` | 5.9 s |
| `Solve_AtAnotherTarget_…(50)` | 5.2 s |
| `…("mid-year start")` | 4.8 s |

The slowest in `Web.Tests` (they run beside each other, so each figure includes waiting for a core):

| Test | Local |
|---|---|
| `RunOptimizeEndpointTests.AScenarioWithThreeAnnuities_…` | 37.3 s |
| `OptimalEndpointTests.ValidRequest_…(167)` | 28.0 s |
| `GraduatedWithdrawalsTests.Optimize_WithRows_Streams` | 24.7 s |
| `OptimalGraduatedTests.SavingsLater_…` | 15.4 s |
| `TierAccessTests.AFreeVisitorsSurvivalRange_…` | 11.6 s |
| `OptimalEndpointTests.ValidRequest_…(null)` | 9.8 s |
| `OptimalEndpointTests.Ticked_…` | 9.7 s |
| `StopWorkEndpointTests.Years_…` | 9.4 s |
| `RunOptimizeEndpointTests.ARowOnThePlanStartDate_…` | 9.1 s |
| `RunOptimizeEndpointTests.Optimize_ReportsReplacedPurchases_…` | 8.8 s |

## R2. Lowering the market count everywhere is not safe

**Tried**: the whole `StopWorkSolverTests` class at 40 and 60 markets, in a scratch copy.

| Markets | Time | Failures |
|---|---|---|
| 167 | 146 s | none |
| 60 | 56 s | 5 |
| 40 | 36 s | 6 |

Some failures are pinned figures, as expected. Others aren't: at both 40 and 60 the solver answers "not reachable" for "three planned" at a spend Optimize allows (R4), and at 40 the reported survival falls under the target in two tests, which the solver documents as possible.

**Decision**: the existing comparisons stay at 167, the count the site always uses, and move to the slow set unchanged. The fast set gets its own smaller tests.

**Rejected**: lowering the count and choosing new boundaries until it passes, which would drop protection silently. Loosening the survival assertion is ruled out by FR-007.

## R3. The fast solver tests

**Decision**: for each of the nine variants and the short main household, on 40 markets: run Optimize for 0, 1, 2 and 3 years of work, ask the solver for the spend 3 years allows, and expect the fewest years Optimize allows it at, with survival at or above the target. A solver one year off in either direction fails.

**Measured**: all ten households agree at 3 years with survival at the target or above, in about 7 s together including a second boundary that won't be kept. The same check at 167 markets takes about 43 s.

The 3-year check was measured at the 82.5% target only. At 50% on 40 markets, one of today's boundaries reports a survival under the target (R2), so the checks at 50, 90 and 99 use the first boundary where the unchanged assertions hold, or 167 markets if none does.

**The rest of the class**:

| Test | Fast set | Slow set |
|---|---|---|
| Boundaries (main, 12 years) and other households | the new check, 40 markets | as today, 167 |
| At another target (50, 90, 99) | the same check at each target | as today |
| More certainty or spending never needs fewer years | 40 markets, two spends and three targets | as today |
| `AimAt` changes no result (pinned at 167) | the null and 0.825 results compared with each other at 40 | as today, figures untouched |
| Survival just under the target (pinned at 167) | the solver's survival equals Optimize's verified rate at 40, on a household where it is under | as today |
| One more year (three cases) | one case at each target, 40 | as today |
| An unreachable spend, naming a replaced annuity, repeatability, describing the plan, stop now, no job, refusals, cancelling | stay fast, at 40 where they pass unchanged, else at 167 | none |

**Expected**: about 14 s locally for the class (146 s before). With `OptimizerTests` beside it, 80 to 110 s in CI, against 46 to 68 s before issue #163.

**Sharing**: Optimize's allowed spend is kept in a static dictionary of `Lazy` values keyed by household name, plan years, markets, target and years of work, so a figure is computed once in a run whichever test asks first. The inputs are fixed and seeded, so sharing can't change a result.

## R4. A finding about the solver itself

The solver skips years its quick screen rules out. On fewer markets the screen can rule out a year Optimize allows, because Optimize reads the spend off each market's break-even and a market can keep a higher spend yet fail a lower one. At 167 markets the tests find no disagreement for these ten households, but nothing proves it can't happen for another. No page shows the solver today.

**Decision**: out of scope here (no app code changes). It is reported to the owner, who decides whether to file an issue. A comment beside the fast tests says why they use the 3-year boundary.

## R5. Web tests

**Decision**: a shared helper per class keeps each distinct Optimizer response, keyed by path, tier and body. Tests that only read different parts of the answer, or compare a second request with the default one, take it from there. Each test keeps its own assertions. Comparisons of two requests that must give the same bytes still send the second request for real.

The web group takes about 4 minutes in CI even with no saving (172 s of tests plus setup and build), so the 5-minute target doesn't depend on this part.

## R6. One shared workflow

**Decision**: `tests.yml` with `on: workflow_call` and four parallel jobs. Callers see one job, `tests`, whose result is a success only when every group succeeded.

- `dotnet-engine` has a step per project, and later steps run even when an earlier one failed, so one run shows every failure.
- The `.NET` steps use `--filter "Category!=Slow"`.
- **No tests found**: checked locally, `dotnet test` exits 0 when a filter matches nothing. With `-- RunConfiguration.TreatNoTestsAsError=true` it exits 1, so every `.NET` step passes that. Playwright already fails when it finds no tests. Node 22 exits 0 when its patterns match nothing (checked), so the `scripts` job first runs `ls` on both patterns, which fails if either matches no file.

## R7. The final `test` job and the agent's status

**Decision**: `ci.yml` has three jobs.

- `start`: on a dispatched run, sets the commit status to pending. The tests don't wait for it.
- `tests`: calls `tests.yml`.
- `test`: `needs: [start, tests]`, `if: always()`. It reports the commit status on a dispatched run and fails unless `needs.tests.result` is `success`, so cancelled and skipped count as failures.

Waiting for `start` guarantees that pending can never overwrite the result. Only `start` and `test` get `statuses: write`.

## R8. Deploys one at a time

**Decision**: `concurrency: { group: deploy-azure, cancel-in-progress: false }` on the whole workflow. A running deploy finishes, and of those waiting GitHub keeps only the newest.

**Rejected**: the same setting on the publishing job alone. Tests would start sooner, but a newer merge whose tests finished first could be overwritten by an older one.

## R9. Package cache

**Decision**: `actions/cache` on `~/.nuget/packages`, keyed by group and the hash of the `.csproj` files. The key includes the group because each one restores different packages: with one shared key, whichever job finished first would save an incomplete cache that is never corrected.

## R10. The nightly run

**Decision**: `cron: '17 9 * * *'` (2:17 or 3:17 AM Mountain, off the busy top of the hour) and `workflow_dispatch`. It writes TRX files, and `failed-tests.mjs` turns them into the run's summary. Run time is about today's 10 minutes.

GitHub emails the person who last changed the schedule when a scheduled run fails, and turns schedules off in a public repository after 60 days without activity. `CLAUDE.md` says both.

## R11. Results

Measured 2026-12-31 on the finished branch, on GitHub's runners unless it says otherwise.

| | Before | Target | After |
|---|---|---|---|
| PR check | about 13 min | 5 min | 3 min 51 s (cold cache), 4 min 2 s (warm) |
| `Optimizer.Tests` in it | 6 min 58 s | 90 s | 62 s and 83 s, build included |
| Deploy | about 9 min | 6 min | 3 min 38 s rehearsed, without the publishing step; the real figure comes with the first deploy |
| Nightly run | none | none | 8 min |

The browser group is now the longest, about 3 min 40 s. The package cache makes no visible difference.

**What changed from the plan**

- The younger household's fast check uses the 4-year boundary: its first three years of work allow no more than none, so 3 years couldn't show an answer a year too low. All three other targets hold at 3 years on 40 markets.
- The shared store is keyed by everything Optimize's answer depends on, not by a household's name, so two tests can't share a figure by mistake.
- Every test meant to stay fast passes unchanged on 40 markets.
- `StopWorkEndpointTests` and `GraduatedWithdrawalsTests` send no request twice, so they didn't change.
- The nightly summary is also printed in the run's log.

**Protection**: with the solver made to answer a year more, 17 of the 34 fast solver tests fail; a year fewer, 15 fail. Every test name from before is still there, in the fast set or the slow one. The full .NET suite (1,030 tests) takes about 5 minutes locally.

**Rehearsals**: a broken test in each group in turn failed that group, `test` and the agent's status, and the publishing job was skipped. The other groups, and the later projects in the same group, still ran. Two pushes nine seconds apart deployed one after the other, both reaching the publishing step. The nightly rehearsal failed and named the broken test.

**Slowest tests, local seconds**

| `Optimizer.Tests` before | s | after (fast set) | s |
|---|---|---|---|
| `OnBothSidesOfEachBoundary` | 21.5 | `AtOneBoundary("three planned")` | 4.1 |
| `ForOtherHouseholds("one planned")` | 14.6 | `AtOneBoundary("several arrivals")` | 3.9 |
| `ForOtherHouseholds("three planned")` | 13.8 | `AtOneBoundary("one planned")` | 3.7 |
| `ForOtherHouseholds("graduated")` | 12.4 | `KeptPlannedPurchases_AreBoughtInFull_…` | 3.4 |
| `ForOtherHouseholds("several arrivals")` | 10.3 | `AtOneBoundary("one replaced")` | 3.0 |
| `ForOtherHouseholds("one replaced")` | 8.4 | `ChoosingTheMix_NeverRecommendsLess_…` | 2.7 |
| `MoreCertaintyOrMoreSpending_…` | 8.1 | `WithAfterTaxMoneyWeighed_…` | 2.4 |
| `ForOtherHouseholds("job starts later")` | 5.9 | `Optimize_WithSavingsLater_…` | 2.4 |
| `AtAnotherTarget(50)` | 5.2 | `AtAnotherTarget_…_AtOneBoundary(50)` | 2.1 |
| `ForOtherHouseholds("mid-year start")` | 4.8 | `Optimize_OnAGraduatedPlan_…` | 2.1 |

| `Web.Tests` before | s | after | s |
|---|---|---|---|
| `AScenarioWithThreeAnnuities_…` | 37.3 | `AScenarioWithThreeAnnuities_…` | 25.8 |
| `ValidRequest_…(167)` | 28.0 | `ValidRequest_…(null)` | 11.9 |
| `Optimize_WithRows_Streams` | 24.7 | `ValidRequest_…(167)` | 11.8 |
| `SavingsLater_…` | 15.4 | `Ticked_…` | 10.7 |
| `AFreeVisitorsSurvivalRange_…` | 11.6 | `ARowOnThePlanStartDate_…` | 9.7 |
| `ValidRequest_…(null)` | 9.8 | `Optimize_ReportsReplacedPurchases_…` | 9.6 |
| `Ticked_…` | 9.7 | `Optimize_WithRows_Streams` | 9.2 |
| `StopWork Years_…` | 9.4 | `StopWork Years_…` | 8.8 |
| `ARowOnThePlanStartDate_…` | 9.1 | `StopWork OneMoreYear_…` | 7.7 |
| `Optimize_ReportsReplacedPurchases_…` | 8.8 | `AFreeVisitorsSurvivalRange_…` | 7.6 |

**Each slow test and its fast one** (all in `StopWorkSolverTests`)

| Slow, 167 markets | Fast, 40 markets |
|---|---|
| `Solve_IsTheFewestYearsOptimizeAllows_OnBothSidesOfEachBoundary`, `…_ForOtherHouseholds` | `Solve_IsTheFewestYearsOptimizeAllows_AtOneBoundary` |
| `Solve_AtAnotherTarget_IsTheFewestYearsOptimizeAllowsAimedThere` | `Solve_AtAnotherTarget_IsTheFewestYearsOptimizeAllows_AtOneBoundary` |
| `Solve_MoreCertaintyOrMoreSpending_NeverNeedsFewerYears` | `…_OnFewerMarkets` |
| `AimAt_LeftOutOrAtTheDefaultMidpoint_ChangesNoResult` | `AimAt_TheDefaultMidpoint_IsTheSameAsLeavingItOut` |
| `Solve_ReportsTheSurvivalCounted_EvenJustUnderTheTarget` | `Solve_ReportsTheSurvivalOptimizeVerified_EvenUnderTheTarget` |
| `OneMoreYear_IsOptimizesSpendForBoth` | `…_OnFewerMarkets` |
