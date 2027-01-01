# Implementation Plan: Faster from pull request to live

**Branch**: `feature/177-faster-pr-to-live` | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/030-faster-pr-to-live/spec.md` (approved by the owner 2026-12-31)

## Summary

- **Solver tests**: `StopWorkSolverTests` is 146 of `Optimizer.Tests`' 148 seconds locally. Its 167-market comparisons with Optimize stay as they are, marked slow and run nightly. New fast tests check every household at one boundary on 40 markets, which costs about a tenth as much. Each household's Optimize runs are kept and shared.
- **Web tests**: tests that send the same Optimizer request share one response.
- **Shared workflow**: a reusable `tests.yml` holds the four groups (`dotnet-engine`, `dotnet-web`, `scripts`, `browser`). `ci.yml` and `deploy-azure.yml` both call it.
- **PR check**: `ci.yml` keeps its triggers and the agent status, and ends with a job named `test`.
- **Deploy**: publishes only after all four groups pass, one deploy at a time.
- **Nightly**: `nightly.yml` runs the full .NET suite and names failing tests in its summary.

## Technical Context

**Language/Version**: C# on .NET 10 (tests), GitHub Actions YAML, JavaScript on Node 22 (one small script)

**Primary Dependencies**: xUnit 2.9.3, Playwright (already there); `actions/checkout@v7`, `setup-dotnet@v6`, `setup-node@v7`, `cache@v6`, `upload-artifact@v7`, `azure/webapps-deploy@v3` (all already used). No new package.

**Storage**: N/A

**Testing**: `dotnet test`, `node --test`, `npx playwright test`; the workflows themselves are tested by real runs (quickstart)

**Target Platform**: GitHub's `ubuntu-latest` (4 cores); Windows 11 locally (12 cores)

**Project Type**: test and workflow infrastructure for an existing web app

**Performance Goals**: PR check 5 min, deploy 6 min, `Optimizer.Tests` 90 s, on GitHub's runners

**Constraints**: no app code changes; no assertion loosened; no repository setting changed

**Scale/Scope**: 2 test projects edited, 2 workflows changed, 2 added, 1 script with its test, 3 documents

## Constitution Check

| Principle | Check | Status |
|---|---|---|
| I. The goal decides | No model choice changes. | Pass |
| II. One engine | No file under Core, Optimizer, Web or StrategyLab changes. | Pass |
| III. Tested before it ships | Everything still passes locally before a PR. CI's part changes from every test to the fast set plus a nightly full run, so the principle's text is amended in the same PR. | Pass (amends) |
| IV. English and Spanish | No visible text. | Pass |
| V. Paid features in one place | Not touched. | Pass |
| Infrastructure and records | No Terraform, no secrets, no prices. Durations only. | Pass |
| Requirements and approvals | Issue #177, approved. No workflow is triggered by issue events. | Pass |
| Development workflow | Feature branch in its own worktree. | Pass |

**Post-design re-check**: still passes. The constitution goes to 2.2.0 with `CLAUDE.md` in the same PR.

## Project Structure

### Documentation (this feature)

```text
specs/030-faster-pr-to-live/
├── spec.md
├── plan.md              # this file
├── research.md          # measurements and decisions R1-R10
├── quickstart.md        # how to validate it
├── contracts/
│   └── workflows.md     # what each workflow runs, needs and reports
├── checklists/requirements.md
└── tasks.md
```

There is no `data-model.md`: the feature has no data.

### Source Code (repository root)

```text
.github/
├── workflows/
│   ├── tests.yml             # new: the four groups (workflow_call)
│   ├── ci.yml                # calls tests.yml; agent status; final job `test`
│   ├── deploy-azure.yml      # calls tests.yml, then publishes; one at a time
│   └── nightly.yml           # new: full .NET suite, daily and by hand
└── scripts/
    ├── failed-tests.mjs      # new: failing tests from TRX files, as a summary
    └── failed-tests.test.mjs # new
MonteCarloSimulation.Optimizer.Tests/StopWorkSolverTests.cs
MonteCarloSimulation.Web.Tests/{StopWork,RunOptimize,Optimal}EndpointTests.cs, TierAccessTests.cs,
                               OptimalGraduatedTests.cs, GraduatedWithdrawalsTests.cs
CLAUDE.md, README.md, .specify/memory/constitution.md
```

**Structure Decision**: the shared definition is a reusable workflow, not a composite action, because each group needs its own machine.

## Risks

- **`Optimizer.Tests` may land a little over 90 s in CI.** The estimate is 80 to 110 s (research R3). If it's over, the slowest `OptimizerTests` cases are reviewed under the same rules. If it's still over, the time is reported, as the owner decided.
- **The solver disagrees with Optimize on fewer markets** for one household (research R4). The fast tests use a boundary where they agree, and the finding is reported to the owner rather than hidden.
- **The deploy and the nightly run can't be started from a branch before the merge.** They are rehearsed on temporary branches with the publishing step taken out (quickstart).
