# Tasks: Stop-work date solver

**Input**: Design documents from `specs/025-stop-work-solver/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/stop-work-api.md](contracts/stop-work-api.md), [quickstart.md](quickstart.md)

**Tests**: included (constitution III). Write each story's tests first and see them fail.

**Organization**: by user story. All work is in the worktree `C:\src\MonteCarlo-163-stop-work-solver`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependency)
- **[Story]**: US1 to US4, as in spec.md

## Phase 1: Setup

- [ ] T001 Build and run `dotnet test MonteCarlo.sln -c Release` before changing anything, and note the result as the baseline for SC-006. Before changing any code, also record from a fixed Optimize test household (purchase options, 80-85) each claiming age's `SpendAtMidpoint` and the purchase amounts, for T002 to pin.

## Phase 2: Foundational (blocks every story)

- [ ] T002 [P] Add tests in `MonteCarloSimulation.Optimizer.Tests/StopWorkSolverTests.cs`: with `AimAt` null and with `AimAt` 0.825 the Optimize result equals the figures recorded in T001; `AimAt` 0.90 gives the same `SpendAtMidpoint` per claiming age as `SurvivalRange(85, 95)`; the internal whole-plan method returns the same `SpendOptimum` as `Optimize`, with the template that holds its purchases.
- [ ] T003 Add `internal double? AimAt` to `OptimizationInputs` in `MonteCarloSimulation.Optimizer/OptimizationModels.cs`, and use it in place of `Survival.Midpoint` in `FullSearch` inside `SpendingOptimizer.BestCandidate` (`MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`). `High` and `Low` are unchanged. Copy it wherever the inputs are copied.
- [ ] T004 In `MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`, make `WholePlan` (best plan, template, optimum) internal and add an internal method that returns it for given inputs without `OptimizeMix`; `Optimize` uses the same code, so its result is unchanged.
- [ ] T005 [P] Add `MonteCarloSimulation.Optimizer/StopWorkModels.cs` with the public records of [data-model.md](data-model.md): the question (inputs, monthly spend above 0, survival target 50 to 99 with decimals, default 82.5), the answer with outcomes years, stop now, not reachable and no job, and the one-more-year comparison (compared, no longer fits, no job). The answer's "not modeled" codes are `401k`, `stateTax`, `preMedicareHealthcare`.

**Checkpoint**: existing tests pass unchanged.

## Phase 3: User Story 1 - How long do I have to keep working? (P1) MVP

**Goal**: the fewest whole years for a spend, with the facts of the answer, through `POST /api/run/stop-work`.

**Independent test**: for a household with a job, the answered years reach the target and every smaller number, run through Optimize, falls short.

- [ ] T006 [P] [US1] In `MonteCarloSimulation.Optimizer.Tests/StopWorkSolverTests.cs`, compare `Solve` with every number of years run through Optimize (167 markets, purchase options, a horizon short enough to keep the test quick) over spends on both sides of the boundaries between years. Assert: the fewest years (SC-001); survival at least the target; the same answer twice (SC-003); the entered job end date changes nothing; a job starting after the plan start; graduated withdrawals; married filing; several money-arriving rows; one and three planned annuities, including one Optimize replaces; a household outside the purchase ages; a cancelled token stops the search. If any case disagrees with Optimize, stop and report it rather than changing the test.
- [ ] T007 [P] [US1] In `MonteCarloSimulation.Web.Tests/StopWorkEndpointTests.cs` (with `PlusAppFactory` and `TestSpiaRates`), pin the response of `POST /api/run/stop-work` as in [contracts/stop-work-api.md](contracts/stop-work-api.md): every field of a `years` answer; no `employment.endDate` needed; each 400 key and message; a job starting at or after the plan's end is a 400 on `employment.startDate`; a Free visitor gets 403 on `monthlySpend` and on each locked paid input; the answer agrees with `/api/run/optimize` on the same inputs with the job ending on `lastDayWorked` and a year earlier (SC-002).
- [ ] T008 [US1] Add `MonteCarloSimulation.Optimizer/StopWorkSolver.cs`: the template for `N` years (`ParametersCopy`, only `Employment` changed: none for `N = 0` or a job starting after the last day, else from the entered start to the day before the `N`th anniversary of the plan start); the Optimize run for `N` with `AimAt` = target / 100, cached; `N` allows the spend when `Math.Floor(spendAtMidpoint / 12 + 0.5)` is at least the asked monthly spend; `OptimizeMix` is refused.
- [ ] T009 [US1] In `MonteCarloSimulation.Optimizer/StopWorkSolver.cs`, add the screen (research R2): paths `PathSimulator.SeededPaths(template, 167)`; paths needed `ceil(target / 100 x 167 - 1e-9)`; annual spend `(ceil(monthly) - 0.5) x 12`; pass when any age in `SpendingOptimizer.AgesWeighed` with any pair from `AutomaticStrategy.Candidates`, on any screen plan, keeps the needed paths; stop at the first pass, abandon a candidate once it can't reach the count; try the last passing plan, age and pair first; `Parallel.ForEach` over `Partitioner.Create(work, true)` capped at one worker per core, one `PathSimulator` per candidate (it isn't thread-safe); honour the cancellation token.
- [ ] T010 [US1] In `MonteCarloSimulation.Optimizer/StopWorkSolver.cs`, build the screen plans (research R3): no purchase; at retirement the largest `AnnuityPurchase.Candidates` amount of each (funding, COLA) kind or none, times for each `AnnuityPurchase.ArrivalOpportunities` row everything available (level, and COLA if allowed) or none; the purchases of each Optimize run so far, and those without the later ones; with planned purchases, all kept, all dropped and what each run kept. Apply with `AnnuityPurchase.Apply`/`ApplyArrival`, skip a plan whose row has no opportunity, use only "no purchase" when there are no purchase options, and cache results per (`N`, plan).
- [ ] T011 [US1] In `MonteCarloSimulation.Optimizer/StopWorkSolver.cs`, add the search loop of research R3 and the `years` answer: last day worked; age in whole years then; survival counted on the answering plan (its template, claiming age, order, conversion line) at the lower of the asked annual spend and Optimize's; Social Security age, start date and monthly amount; the purchases it depends on (purchase date, amount, first monthly payment, COLA, funding, rate as-of); the positions of replaced planned annuities; plan end date (plan start plus the horizon) and age; the not-modeled codes.
- [ ] T012 [US1] Add `MonteCarloSimulation.Web/StopWorkRequest.cs`: a `RunRequest` with `monthlySpend` and `survivalTarget`; with pay above 0, set the job's end date to `DateOnly.MaxValue` before the base `Validate()` (the entered one is ignored); errors `monthlySpend` "Monthly spend must be greater than 0." and `survivalTarget` "Survival target must be from 50 to 99."; the response record of [contracts/stop-work-api.md](contracts/stop-work-api.md).
- [ ] T013 [US1] Add `FreeTier.LockedStopWork(access, key)` in `MonteCarloSimulation.Web/FreeTier.cs` ("The stop-work date solver is a Plus feature." without `optimizer-full`; write the keys as literals, `errors["monthlySpend"]` and `errors["workYears"]`, which the i18n test needs to see), and map `POST /api/run/stop-work` in `MonteCarloSimulation.Web/Program.cs`: validate (400); that lock with `LockedInputs`, `LockedAnnuity`, `LockedWithdrawalChanges` (403); `SplitAccounts`; the same purchase options as `/api/run/optimize`; `ToOptimizerInputs`; solve on a `TaskCreationOptions.LongRunning` task with `context.RequestAborted`.
- [ ] T014 [US1] Add a `server.*` template in `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and its Spanish in `es.json` for each new message (including the `workYears` one of T022), add `StopWorkRequest.cs` to the sources in `tools/i18n/i18n.test.mjs`, run `node tools/i18n/review-sheet.mjs` (updates `docs/i18n-review.csv`) and `node --test "tools/i18n/*.test.mjs"`.

**Checkpoint**: US1 works through the endpoint; time the quickstart spends before going on.

## Phase 4: User Story 2 - Stop now, or not at all (P2)

**Goal**: distinct answers for stopping now, not reachable and no job.

**Independent test**: a very low spend gives 0 years; a very high one gives not reachable with a best survival; no pay gives no job unless affordable.

- [ ] T015 [P] [US2] In `MonteCarloSimulation.Optimizer.Tests/StopWorkSolverTests.cs`: stop now with and without a job; not reachable, with the best survival and its years equal to the highest found by running every `N`, claiming age, pair and screen plan directly, ties to the fewer years; no job when pay is 0 and the spend isn't affordable.
- [ ] T016 [P] [US2] In `MonteCarloSimulation.Web.Tests/StopWorkEndpointTests.cs`: the `stopNow`, `notReachable` and `noJob` responses, with the `null` and empty fields of [data-model.md](data-model.md).
- [ ] T017 [US2] In `MonteCarloSimulation.Optimizer/StopWorkSolver.cs`, add the `stopNow` answer (age on the plan start, no last day worked), the `noJob` answer (with no pay only `N = 0` is judged) and `notReachable` with the best-survival pass of research R6: from the horizon down, the most paths kept at the asked spend, abandoning a candidate only when it can no longer equal the best, so a tie with fewer years still wins.

**Checkpoint**: all four outcomes.

## Phase 5: User Story 3 - Another target or spend (P3)

**Goal**: a repeat question with another target or spend.

**Independent test**: a higher target never gives fewer years; a lower spend never gives more.

- [ ] T018 [P] [US3] In `MonteCarloSimulation.Optimizer.Tests/StopWorkSolverTests.cs`: at 50, 82.5, 90 and 99, the answer matches every `N` run through Optimize aimed at that target; over those targets the years never fall as the target rises; over rising spends the years never fall (SC-004 is timed in T026, not here). If a case breaks either rule, stop and report it rather than changing the test.
- [ ] T019 [P] [US3] In `MonteCarloSimulation.Web.Tests/StopWorkEndpointTests.cs`: an omitted target means 82.5; 49, 100 and a missing spend are 400s; a decimal target is accepted; the echoed `survivalTarget` is the one used.
- [ ] T020 [US3] Fix in `MonteCarloSimulation.Optimizer/StopWorkSolver.cs` and `MonteCarloSimulation.Web/StopWorkRequest.cs` whatever T018 and T019 find; the target itself is wired in T008, T009 and T012.

**Checkpoint**: US1 to US3.

## Phase 6: User Story 4 - One more year (P4)

**Goal**: what one more year of work adds, through `POST /api/run/stop-work/one-more-year`.

**Independent test**: the two figures equal Optimize's monthly spend for `N` and `N + 1`.

- [ ] T021 [P] [US4] Tests in `MonteCarloSimulation.Optimizer.Tests/StopWorkSolverTests.cs` and `MonteCarloSimulation.Web.Tests/StopWorkEndpointTests.cs`: `compared` equals Optimize for `N` and `N + 1` at the target (the difference may be negative); `N = 0`; `noLongerFits` at the horizon; `noJob`, also at the horizon; `workYears` missing, negative or past the horizon is a 400; a Free visitor gets 403 on `workYears`; no `monthlySpend` is needed.
- [ ] T022 [US4] Add `CompareOneMoreYear` to `MonteCarloSimulation.Optimizer/StopWorkSolver.cs`, the request (`survivalTarget`, `workYears` from 0 to the horizon, error "Work years must be from 0 to the plan's horizon.") and response to `MonteCarloSimulation.Web/StopWorkRequest.cs`, and map the endpoint in `MonteCarloSimulation.Web/Program.cs` with the same checks as T013.

**Checkpoint**: every story.

## Phase 7: Polish

- [ ] T023 [P] Describe the solver, its two endpoints and the `AimAt` seam in `CLAUDE.md`, and add the solver's target to what its Goal and survival-range text say about where a target other than 80-85 can be aimed.
- [ ] T024 [P] Mention the stop-work answer under Plus in `README.md`.
- [ ] T025 Run `dotnet test MonteCarlo.sln -c Release`, `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"` and, in `tests/browser/`, `npm test`; compare with T001 (SC-006).
- [ ] T026 Follow [quickstart.md](quickstart.md) against the running web app, including the agreement check and the timing (SC-004: no first answer or follow-up over 10 s, at least 9 in 10 round spends within 5 s; follow-ups include another target, one more year and a not-reachable spend); also time a household with planned annuities and report it. If SC-004 fails, stop and take it to the owner.

## Dependencies

- Phase 2 before everything. T003 and T004 touch the same file, so in order. T002's tests pass after T003 and T004.
- US1 (T008 to T014, in order) before US2, US3 and US4: they extend the same solver and endpoint.
- US2, US3 and US4 are independent in behaviour but share files, so one at a time, in priority order.
- Phase 7 last.

## Parallel opportunities

- T002 and T005.
- Within a story, the Optimizer tests and the Web tests (T006 and T007; T015 and T016; T018 and T019).
- T023 and T024.

## Implementation strategy

**MVP**: phases 1 to 3 (T001 to T014): the fewest years for a spend, through the endpoint. Timing it at that checkpoint tests the one thing the prototype only estimated before more is built on it. Then US2, US3 and US4, each tested on its own, and the polish phase.
