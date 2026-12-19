# Tasks: Let the Optimizer choose the stocks/bonds/cash mix

**Input**: Design documents from `specs/010-optimize-mix/` (spec.md, plan.md, research.md, data-model.md, contracts/optimal-request.md, quickstart.md)

**Tests**: required (the constitution and the owner ask for tests that pin new behaviour).

**Format**: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Merge the base into the branch (#129 merged first: commit `#130 Merge master (#126 merged)`), archive the base commit's code to the scratchpad (`base130`, not a worktree), and record the "before" figures with the scratch program `golden130` referencing it: the default household's `OptimizationResult` JSON hash and `TotalSteps` at 500 and 167 paths with and without purchase options, a 90-95 range, a job until 2032, and a 63/27/10 mix. Commit nothing

## Phase 2: Foundational (blocks every story)

- [X] T002 [P] Optimizer tests in MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs (a "Mix search" section): `MixSearch.Grid(5)` has 231 mixes and `Grid(10)` 66, each whole-percent, summing to 1 within 1e-12, ordered by stocks then bonds, each weight `percent / 100.0`; `Neighbours` of 60/30/10 are the 6 5%-grid mixes one 5% step away on two classes, none on the 10% grid, and of 100/0/0 only those inside the grid; `MixSearch.At(template, w)` changes only the weights (and `Mean`/`StdDev` to the blend), its paths are `SeededPaths` of a template built with that mix by hand; `TotalSteps` with `OptimizeMix` is `2T + A + 2` (123 with `WithPurchase`-style inputs whose *T* is 56 is covered in the Web test; here 29 without purchases and the formula with purchases); unticked inputs give JSON-equal results to inputs without the flag; `OptimizeMix` without an `AssetMix` throws `ArgumentException`
- [X] T003 Create MonteCarloSimulation.Optimizer/MixSearch.cs (no BOM, CRLF): `GridStep = 5`, `CoarseStep = 10`, `CoarseFinalists = 3`, `Finalists = 2`; `Grid(step)`, `Neighbours(w)`, `At(template, w)`, `Rank(scores)` (survivors desc, after-tax left desc, std. dev. asc, stocks asc, bonds asc)
- [X] T004 In MonteCarloSimulation.Optimizer/OptimizationModels.cs add `OptimizationInputs.OptimizeMix`, `MixWeights` (with `Of(AssetMix)`), `MixDecision` and `OptimizationResult.Mix` (`[JsonIgnore(Condition = WhenWritingNull)]`), with comments
- [X] T005 In MonteCarloSimulation.Optimizer/SpendingOptimizer.cs: `TotalSteps` (today's body as `PlanSteps`, `2T + A + 2` when ticked); split `Optimize` into the user's whole plan (`Purchases`, returning a `WholePlan`) and `ChooseMix` (screens, finalists, stage 5, `FreshSurvival`); `Plan` delegates to `Plans` (several templates' claiming ages in one parallel loop); `ChosenWins`. Unticked runs the same computations as today

**Checkpoint**: Optimizer tests pass; the golden program's lines all match the "before" figures; commit `#130 The Optimizer can choose the stocks/bonds/cash mix`

## Phase 3: User Story 1 - A Plus visitor lets the Optimizer choose the mix (P1) 🎯 MVP

**Goal**: ticked, the Optimizer recommends the most spending at the range's midpoint over the mixes searched, never less than unticked.

**Independent Test**: the tests below pass; quickstart.md steps 2-3.

### Tests

- [X] T006 [P] [US1] Optimizer tests: on `Mixed()` at 40-60 paths, ticked: the listener hears exactly `TotalSteps` steps, each count once, purchases on and off; the result's midpoint spend ≥ the unticked one, strictly when the mix isn't kept; the chosen mix is a 5%-grid mix or the user's; the `Optimum` is JSON-equal to `Optimize` with that mix typed into the template (FR-008), with purchases; a market where the user's mix is best (cash highest return, no volatility, user 0/0/100) keeps it: `Kept`, `Chosen == UserMix`, `Optimum` JSON-equal to unticked; a 90-95 range picks by the 92.5% spend (the result equals the hand-typed run at its mix with that range); twice ticked gives JSON-equal results (SC-005); `ChosenWins` is false on a tie; cancelling during the mix stage throws and stops (completed steps ≤ the user's plan plus one worker per core)
- [X] T007 [P] [US1] Web tests in MonteCarloSimulation.Web.Tests/OptimalEndpointTests.cs: `ToInputs()` passes `OptimizeMix`; an unticked request (`optimizeMix: false`) streams the same `start` and `result` lines as one without the field, with no `mix` key; a ticked request at 167 paths: `totalSteps` = 2 × 56 + 9 + 2 = 123 and the progress counts 1..123 once each, `result.optimum` equals `Optimize(inputs)`'s and `result.mix` its `Mix`

### Implementation

- [X] T008 [US1] MonteCarloSimulation.Web/OptimalRequest.cs: `public bool OptimizeMix { get; set; }` and `OptimizeMix = OptimizeMix` in `ToInputs`
- [X] T009 [US1] MonteCarloSimulation.Web/OptimalStream.cs: `OptimalResultEvent.Mix` (`[JsonIgnore(Condition = WhenWritingNull)]`) set from `result.Mix`
- [X] T010 [US1] MonteCarloSimulation.Web/wwwroot/optimal.html: the checkbox (`optimizeMix`, `data-requires="optimizer-full"`), its `optimal.optimizeMix` label with the `optimizer-full` badge, the `optimal.optimizeMixHint` hint and `#mix-note`, on the Asset Classes tab after the returns hint
- [X] T011 [US1] MonteCarloSimulation.Web/wwwroot/inputs.js: `setAllocation(form, weights)` and `mixPercents(weights)` on `window.Inputs`
- [X] T012 [US1] MonteCarloSimulation.Web/wwwroot/optimal.js: `readRequest` sends `optimizeMix`; `view.mix` from the result; `renderCard`'s mix lines (`optimal.mix.chosen`, `.compare`, `.kept`, `.fresh` with its `.freshNote` footnote; taps go through the form's own footnote handler, the card being inside the form)
- [X] T013 [US1] i18n: en.json/es.json `optimal.optimizeMix`, `optimal.optimizeMixHint` (Spanish for the static keys), `optimal.mix.chosen`, `optimal.mix.compare`, `optimal.mix.kept`, `optimal.mix.fresh`, `optimal.mix.freshNote`, `optimal.mix.freshAria`

**Checkpoint**: commit `#130 The Optimal page lets a Plus visitor tick it, and its card names the chosen mix`

## Phase 4: User Story 2 - The chosen mix goes into the inputs, and re-running starts over (P1)

**Independent Test**: quickstart.md steps 3-5.

- [X] T014 [US2] optimal.js: `mixShown`; `applyMix(mix, request)` on `result`/`teaser` (chosen into the fields with `#mix-note`, else the user's restored); `readRequest` sends the user's own allocations while shown; an `input` on an allocation field ends it; unticking restores the user's mix; `i18n:change` redraws the note
- [X] T015 [US2] i18n: `optimal.mixNote`
- [X] T016 [P] [US2] PagesTests: the checkbox, its badge spot and hint on the Optimal page's Asset Classes tab (not on the runner's), unticked, `data-requires="optimizer-full"`; optimal.js sends the user's own mix while a chosen one is shown (`mixShown.user`)

**Checkpoint**: commit `#130 The chosen mix goes into the allocation fields, and re-running starts from yours`

## Phase 5: User Story 3 - Run in Scenario runner carries the chosen mix (P2)

- [X] T017 [US3] optimal.js `simulatorHandoff`: `assetMix` allocations from `mix.chosen`, `userMix` when not kept
- [X] T018 [US3] app.js `handoffText`: `runner.handoff.chosenMix` when `userMix` is present; en/es keys
- [X] T019 [P] [US3] PagesTests: the hand-off takes its allocations from the decision's chosen mix and adds `userMix` only when not kept; app.js's note reads `userMix`

**Checkpoint**: commit `#130 Run in Scenario runner carries the chosen mix`

## Phase 6: User Story 4 - Free sees it locked (P2)

- [X] T020 [P] [US4] TierAccessTests: a Free visitor's ticked request is a 403 keyed `optimizeMix` with the message; an invalid ticked request is a 400 first; unticked is the teaser of a request without the field (same lines); Plus ticked streams a result with `mix`
- [X] T021 [US4] FreeTier.cs `LockedOptimizeMix`; Program.cs adds it after `LockedSurvivalRange`; en/es `server.plusOptimizeMix`, `field.optimizeMix`

**Checkpoint**: commit `#130 Free visitors can't tick it: the server refuses with a 403`

## Phase 7: User Story 5 - Fresh markets (P3)

- [X] T022 [P] [US5] Optimizer test: `FreshSurvivalRate` equals the share of paths *N*..2*N*−1 (`RunSimulator.SeededReturns(at, years, N, N)`) surviving a `PathSimulator` of the winning template at the recommended age, order, line and spend; `FreshPaths` = *N*; no step added (covered by T006's count)

(The fresh check itself is part of T005, its card line part of T012.)

## Phase 8: Polish

- [X] T023 CLAUDE.md (Optimizer, Optimal page, hand-off) and README's Optimizer paragraph (FR-019)
- [X] T024 `node tools/i18n/review-sheet.mjs`; commit docs/i18n-review.csv
- [X] T025 Golden program against the finished code: every hash and step count matches T001; the unticked stream compared byte for byte with the base code's web app on the same request
- [X] T026 `dotnet test MonteCarlo.sln -c Release` and the Node tests: all pass
- [X] T027 Run time (quickstart.md): fastest of 12 alternated, ticked ≤ 4× unticked, purchases on and off; record the figures here and in the PR
  - Measured (Release, local web app as a Plus visitor, 500 markets, the Optimal page's defaults, fastest of 12 alternated): purchases on, unticked 3.06 s, ticked 7.04 s, **2.30×**; purchases off, unticked 0.81 s, ticked 2.44 s, **3.00×**. Both within 4×, so no speed-up was applied.
- [X] T028 Browser check (quickstart.md checklist), English and Spanish, Plus and Free; stop everything started

## Dependencies

Phase 2 blocks all. US1 (Phase 3) before US2-US5, which touch the same files (optimal.js) and run in order. Tests marked [P] can be written alongside their story's implementation.
