# Implementation Plan: Stop-work date solver

**Branch**: `feature/163-stop-work-solver` | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md) | **Issue**: #163

**Input**: Feature specification from `specs/025-stop-work-solver/spec.md`

## Summary

Optimize finds the spend for a given job end date. This adds the reverse: the fewest whole years of further work for a given spend and survival target, as two JSON endpoints with no page.

- **Method:** screen and verify. A quick pass/fail test at the asked spend skips the years that can't work, then the real Optimize runs on the year the screen finds and on the year before it. The answer always comes from a real Optimize run.
- **Where:** a new solver in `MonteCarloSimulation.Optimizer`, which only calls `Core`; the request and endpoints in `MonteCarloSimulation.Web`.
- **Speed:** checking every year with Optimize takes about 33 seconds for the default household. The chosen method was measured at a median of about 3 seconds and a slowest of 9 (research R2).

`Core` doesn't change. Existing results don't change.

## Technical Context

**Language/Version**: C# / .NET 10

**Primary Dependencies**: None new

**Storage**: None. Nothing about a question or an answer is kept between requests.

**Testing**: xUnit (`MonteCarloSimulation.Optimizer.Tests`, `MonteCarloSimulation.Web.Tests`), `node --test` (`tools/i18n`). No browser test is new, since no page changes.

**Target Platform**: ASP.NET Core on Linux (Azure Web App)

**Project Type**: Web application: minimal API over a simulation library

**Performance Goals**: Spec SC-004. For the default household on the owner's computer, never over 10 seconds, and at least 9 in 10 round spends within 5.

**Constraints**: Every existing result stays bit-identical. The answer agrees with the Scenario runner's Optimize (FR-009). The same question gives the same answer (167 seeded markets).

**Scale/Scope**: 2 endpoints, 1 solver, no page

## Constitution Check

| Principle | Status |
|---|---|
| I. The goal decides | Pass. No model choice changes: each year is judged by Optimize's own choices. No lab rerun. |
| II. One engine | Pass. No simulation math is added. The screen runs `PathSimulator`, the engine's lean loop; the answer is an Optimize run. The one new seam is which survival share Optimize aims at, null by default. |
| III. Tested before it ships | Pass. Solver tests against every year checked one by one, endpoint tests, and the i18n test. |
| IV. English and Spanish | Pass. The only visible strings are the new refusal messages, each with a `server.*` template in both languages. |
| V. Paid features in one place | Pass. `FreeTier.LockedStopWork` asks for `optimizer-full`, with the same input locks as `/api/run/optimize`. |
| Records | Pass. Nothing secret or priced. |

Re-checked after design: still passes.

## Project Structure

### Documentation (this feature)

```text
specs/025-stop-work-solver/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/stop-work-api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Optimizer/
├── StopWorkSolver.cs              # NEW: the search, the screen, one more year
├── StopWorkModels.cs              # NEW: question and answers
├── SpendingOptimizer.cs           # internal: the whole plan with its template; the aim override
└── OptimizationModels.cs          # internal AimAt on OptimizationInputs
MonteCarloSimulation.Web/
├── StopWorkRequest.cs             # NEW: RunRequest plus the question, and the responses
├── FreeTier.cs                    # LockedStopWork
├── Program.cs                     # the two endpoints
└── wwwroot/i18n/en.json, es.json  # server.* templates
docs/i18n-review.csv
tools/i18n/i18n.test.mjs           # StopWorkRequest.cs in its sources
MonteCarloSimulation.Optimizer.Tests/StopWorkSolverTests.cs    # NEW
MonteCarloSimulation.Web.Tests/StopWorkEndpointTests.cs        # NEW
CLAUDE.md, README.md
```

**Structure Decision**: The solver sits beside `SpendingOptimizer` and `SocialSecurityOptimizer`, because it needs their internals (`PathSimulator`, `AnnuityPurchase`) and `Web` can't see them.

## Approach by requirement

- **FR-001, FR-005 (inputs):** `StopWorkRequest` is a `RunRequest` plus `monthlySpend` and `survivalTarget`. The job's end date is replaced with a far-future one before validation, so whatever was entered is ignored and only the start date is checked. Each number of years is the base inputs with the job ending the day before that anniversary.
- **FR-002, FR-003, FR-016 (checks):** spend above 0, target 50 to 99, decimals allowed.
- **FR-004, FR-006 (fewest years):** the loop in research R3. It never bisects, so it doesn't assume that more work helps.
- **FR-007, FR-010 (Social Security, annuities):** the answer's years are full Optimize runs, which weigh both.
- **FR-008 (repeatable):** the Optimizer's 167 seeded paths, for the screen and the runs.
- **FR-009 (agreement):** a year counts only when its Optimize run's monthly spend, rounded as the runner's page rounds it, is at least the asked spend. For other targets the same run is aimed at the target (research R4).
- **FR-011, FR-012, FR-014 (answer):** [contracts/stop-work-api.md](contracts/stop-work-api.md).
- **FR-013 (one more year):** a second endpoint that takes the answered years, so it costs two Optimize runs and no search.
- **FR-015 (Plus):** `FreeTier.LockedStopWork` beside the locks `/api/run/optimize` applies.
- **FR-017 (no other change):** `AimAt` is null everywhere else; existing tests pin the results.

## Limits and risks

- **SC-004 covers one household on one computer.** A household with planned annuity purchases makes each Optimize run 2 to 3 times slower, so its answer could take more than 10 seconds. Not measured end to end.
- **The live site has probably fewer cores.** Held to 2 of this computer's 12 cores, the prototype's median was 4.0 seconds and its slowest 10.5. Quickstart times it on the live site after the merge.
- **FR-006 and FR-009 are tested, not proven.** Years more than one below the answer are ruled out by the screen, not by an Optimize run. The screen matched brute force on every measured spend, and the tests compare the two.
- **Not covered by the prototype:** planned purchases kept or replaced, several money-arriving rows, graduated withdrawals, married filing, other targets and a job starting after the plan start. The tasks test each.

## Complexity Tracking

None.
