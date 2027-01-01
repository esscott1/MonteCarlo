# Tasks: Faster from pull request to live

**Input**: Design documents from `specs/030-faster-pr-to-live/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [contracts/workflows.md](contracts/workflows.md), [quickstart.md](quickstart.md)

**Tests**: the feature is about tests, so they are the work itself. `OT/` is `MonteCarloSimulation.Optimizer.Tests/` and `WT/` is `MonteCarloSimulation.Web.Tests/`. Keep each file's CRLF line endings and BOM state. No file under the Core, Optimizer, Web or StrategyLab projects changes.

The slimmer tests (User Story 2) come first, because the PR check's time depends on them.

## Phase 1: Setup

- [x] T001 Merge `origin/master` if it moved. Run every suite on the untouched commit, keeping the list of test names and times from TRX files in the scratchpad as the "before" (the times in research.md R1 stand if nothing moved).

## Phase 2: Foundational

- [x] T002 In `OT/StopWorkSolverTests.cs`, let `Inputs` and `Variant` take the market count (167 by default), and add the shared store of Optimize's allowed spend: a static dictionary of `Lazy` values keyed by household, plan years, markets, target and years of work (R3). Point `AllowedByYears` and `OneMoreYear_IsOptimizesSpendForBoth` at it. Every test still passes with its figures untouched.

**Checkpoint**: the same tests with less repeated work.

## Phase 3: User Story 2 - Cheaper tests, same protection (P1)

**Goal**: `Optimizer.Tests` near 90 seconds in CI, every behaviour still in the fast set.

**Independent test**: a solver answering one year off, either way, fails the fast set, and every test marked slow names its fast one.

- [x] T003 [US2] In `OT/StopWorkSolverTests.cs`, add the fast check of R3 on 40 markets, for the nine variants and the short main household and for targets 50, 90 and 99: Optimize for 0 to 3 years, the spend 3 years allows, the fewest years expected, survival at or above the target. Its comment says why it uses the 3-year boundary (R4). If a target's check doesn't hold there, use another boundary or 167 markets, never a looser assertion.
- [x] T004 [US2] In `OT/StopWorkSolverTests.cs`, add the other fast tests in R3's table: more certainty or spending, `AimAt` null against 0.825, survival under the target, and one more year. Move the tests listed as staying fast to 40 markets where they pass unchanged; the rest keep 167.
- [x] T005 [US2] In `OT/StopWorkSolverTests.cs`, mark the tests in R3's slow column `[Trait("Category", "Slow")]`, still at 167 with their assertions and figures untouched, each with a comment naming its fast test.
- [x] T006 [P] [US2] In `WT/StopWorkEndpointTests.cs` and `WT/RunOptimizeEndpointTests.cs`, send each distinct Optimizer request once and share its response (R5). Assertions stay as they are.
- [x] T007 [P] [US2] Do the same in `WT/OptimalEndpointTests.cs`, `WT/OptimalGraduatedTests.cs`, `WT/GraduatedWithdrawalsTests.cs` and `WT/TierAccessTests.cs`. A comparison of two requests that must give the same bytes still sends the second one.
- [x] T008 [US2] Prove the protection in a scratch copy, never committed: make `StopWorkSolver` answer one year more, then one year fewer, and confirm the fast set fails each time.
- [x] T009 [US2] Measure again as in T001. List the ten slowest tests before and after for each project, and compare the test names: nothing is missing without a named replacement. If `Optimizer.Tests` is still clearly above about 30 s locally, review the slowest cases in `OT/OptimizerTests.cs` under the same rules.

**Checkpoint**: the fast and slow sets both pass locally.

## Phase 4: User Story 1 - The PR check in 5 minutes (P1)

**Goal**: four groups side by side and one final `test`.

**Independent test**: `gh workflow run ci.yml --ref feature/177-faster-pr-to-live`, timed.

- [x] T010 [US1] Create `.github/workflows/tests.yml` (`workflow_call`, `contents: read`) with the four jobs in contracts/workflows.md: a step per .NET project with `--filter "Category!=Slow"` and `RunConfiguration.TreatNoTestsAsError=true`, later steps running after a failure; the `ls` guard in `scripts`; the browser job's steps and artifact moved over from `ci.yml` unchanged; the package cache keyed by group (R6, R9).
- [x] T011 [US1] Rewrite `.github/workflows/ci.yml` as `start`, `tests` and `test` (R7). Keep its triggers, concurrency and the status text, and update its opening comment.
- [x] T012 [US1] Push, run `ci.yml` on the branch, and record the times for SC-001 and SC-003, once with a cold cache and once warm. Confirm the commit's status goes from pending to success.

**Checkpoint**: the check is timed on GitHub's runners.

## Phase 5: User Story 3 - The deploy tests the merged code (P2)

**Goal**: publishing waits for all four groups, one deploy at a time.

**Independent test**: the rehearsal in quickstart.md.

- [x] T013 [US3] In `.github/workflows/deploy-azure.yml`, call `tests.yml`, make the publish-and-deploy job need it, remove the old test step, add the Optimizer and `tests.yml` paths, and add the concurrency setting (R8).

## Phase 6: User Story 4 - Everything, every night (P3)

**Goal**: the slow set keeps guarding the code.

**Independent test**: the nightly rehearsal in quickstart.md.

- [x] T014 [P] [US4] Write `.github/scripts/failed-tests.test.mjs`, then `.github/scripts/failed-tests.mjs`: from a folder of TRX files, a Markdown list of failing tests by project, a line saying all passed with the count, and a clear message when there are no files. Test names are escaped.
- [x] T015 [US4] Create `.github/workflows/nightly.yml` (R10): daily and by hand, the full .NET suite with TRX files, then the summary step with `if: always()`. A failed test fails the run.

## Phase 7: Rehearsal, documents and final checks

- [x] T016 Rehearse failures, the deploy and the nightly run as quickstart.md describes, on the temporary branches `test/177-engine`, `test/177-web`, `test/177-scripts` and `test/177-browser`, pushed from a detached worktree in the scratchpad, so no local branch is made. No rehearsal file has the Azure step or its secret. Record the results, list the four branches, then delete them and the scratch worktree. The owner's approval of this plan covers creating and deleting these four branches only.
- [x] T017 [P] Update `CLAUDE.md` (Commands: the slow set, the fast filter, how to run everything; Deployment: each workflow, the shared `tests.yml`, one deploy at a time, the nightly run and GitHub's 60-day rule), `README.md` (the Deployment section and step 8 of the change-request steps) and `.specify/memory/constitution.md` (principle III, version 2.2.0).
- [x] T018 Run every suite locally, slow set included: `dotnet test MonteCarlo.sln`, the Node tests from Git Bash, and `npm test` in `tests/browser/`. Confirm `git diff --stat origin/master` shows no app project, check every requirement and success criterion, and push.
- [x] T019 Gather the pull request's evidence: times beside the targets, the ten slowest before and after, and each slow test with its fast one. If a time target is missed, say what the time was spent on and carry on.

**After the merge** (gate 5, not part of implementation): time the first deploy for SC-002, check both site addresses, and start `nightly.yml` by hand once.

## Dependencies

- T002 before T003 to T005, which share a file and run in order.
- T006 and T007 are independent of the solver work and of each other.
- T009 before T012, so the timed run has the slimmer tests.
- T010 before T011 and T013. T014 before T015.
- T016 needs T011, T013 and T015. T017 can start once T015 is done.

## Parallel example

T006, T007 and T014 touch different files and can be written while T003 to T005 are in progress. Timed test runs are done one at a time, since the Optimizer uses every core.

## Implementation strategy

Stories 2 and 1 together give the PR check its whole saving, and could ship alone. Story 3 reuses the same workflow, and story 4 must ship in the same pull request as T005, because it is what still runs the slow set.
