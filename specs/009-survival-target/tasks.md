# Tasks: Let the Optimizer aim for a survival range the user chooses

**Input**: Design documents from `specs/009-survival-target/` (spec.md, plan.md, research.md, data-model.md, contracts/optimal-request.md, quickstart.md)

**Tests**: wanted (the constitution requires tests that pin new behaviour).

**Format**: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 Merge `origin/master` into the branch (done before planning: commit `#126 Merge master`), build the solution once (`dotnet build MonteCarlo.sln -c Release`), and record the "before" figures with a scratch console program outside the repo (the scratchpad's `golden126`, referencing MonteCarloSimulation.Optimizer): the default household's `OptimizationResult` JSON hash and `TotalSteps` at 500 and 167 paths, with and without purchase options. Commit nothing

## Phase 2: Foundational (blocks every story)

- [X] T002 [P] Add tests in MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs: `SurvivalRange.Default.High/Midpoint/Low` are `==` 0.85, 0.825, 0.80; (90, 95) gives 0.95, 0.925, 0.90; the constructor throws `ArgumentOutOfRangeException` for (49, 85), (80, 100), (85, 85) and (90, 80); `IsValid` agrees; inputs without `Survival` and with `new SurvivalRange(80, 85)` give equal results (JSON-equal `OptimizationResult`), with purchase options
- [X] T003 Create MonteCarloSimulation.Optimizer/SurvivalRange.cs (no BOM, CRLF): `public sealed record SurvivalRange` with constructor `(int minPercent, int maxPercent)` throwing unless `IsValid`, `MinPercent`, `MaxPercent`, `const int Lowest = 50, Highest = 99`, `static Default = (80, 85)`, `IsValid(min, max) => min >= Lowest && max <= Highest && min < max`, `High => MaxPercent / 100.0`, `Midpoint => (MinPercent + MaxPercent) / 200.0`, `Low => MinPercent / 100.0`, with a comment on why one division each keeps 80-85 bit-identical
- [X] T004 In MonteCarloSimulation.Optimizer/OptimizationModels.cs add `public SurvivalRange Survival { get; init; } = SurvivalRange.Default;` to `OptimizationInputs`, and reword the comments on `ClaimingAgeResult` (`SpendAt85`/`SpendAtMidpoint`/`SpendAt80` = the spends at the range's maximum, midpoint and minimum, names kept for the 80-85 response's bytes), `SpendOptimum` and `AnnuityPurchaseDecision` ("the range's midpoint, 82.5% by default")
- [X] T005 In MonteCarloSimulation.Optimizer/SpendingOptimizer.cs: `BestCandidate`'s `FullSearch` reads `inputs.Survival.High/Midpoint/Low`; remove `HighSurvival`, `MidpointSurvival`, `LowSurvival`; reword the class header and the `OptimumFor`/`BestCandidate` comments. T002 passes

**Checkpoint**: run the Optimizer tests; commit `#126 The Optimizer reads its spends at a survival range (80-85 by default)`

## Phase 3: User Story 1 - A Plus visitor asks for more certainty (P1) 🎯 MVP

**Goal**: a Plus visitor enters 90 and 95 and gets the Optimizer's full answer for 92.5%, worded as 95 / 92.5 / 90 on the card and table.

**Independent Test**: the tests below pass; quickstart.md steps 2-4 behave as written.

### Tests

- [X] T006 [P] [US1] Optimizer tests in MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs: with one candidate (`Mixed()` with `EnableRothConversions = false`, Tax-optimized pinned), every claiming age's `SpendAt85/SpendAtMidpoint/SpendAt80` for a 90-95 run equal `SpendingOptimizer.SpendAtSurvival` of that age's break-evens (`new PathSimulator(template, start, benefit, TaxOptimized, None, PathSimulator.SeededPaths(template, n)).BreakEven(path)`, sorted) at 0.95/0.925/0.90, and the 80-85 run's at 0.85/0.825/0.80; `Mixed()` at 200 paths with 90-95: `VerifiedSurvivalRate` in [0.90, 0.95] and `Recommended.SpendAtMidpoint` below the 80-85 run's; with purchase options (`WithPurchase`) and 90-95, `TotalSteps` and the listener's `StepDone` count equal the 80-85 figures
- [X] T007 [P] [US1] Web tests in MonteCarloSimulation.Web.Tests/OptimalEndpointTests.cs: `ToInputs()` with neither field has `Survival == SurvivalRange.Default`, with 90/95 has (90, 95); `POST /api/optimal` with neither field and with 80/85 give identical `start` and `result` lines and the same sorted progress lines (FR-010); with 90/95 at 167 paths the streamed `result.optimum` equals `JsonSerializer.Serialize(SpendingOptimizer.Optimize(request.ToInputs(purchase)).Optimum)` and `totalSteps` equals the 80-85 request's

### Implementation

- [X] T008 [US1] In MonteCarloSimulation.Web/OptimalRequest.cs add `public double? SurvivalMin { get; set; }`, `public double? SurvivalMax { get; set; }` (with a comment: whole percents, both or neither, neither = 80-85), `public SurvivalRange ToSurvivalRange()` (a method, so serialization never evaluates it), and `Survival = ToSurvivalRange()` in `ToInputs`; update the class comment
- [X] T009 [US1] In MonteCarloSimulation.Web/wwwroot/inputs.js add `survivalRange(source)` (`{ min: source?.survivalMin ?? 80, max: source?.survivalMax ?? 85 }`) and `survivalTarget(range)` (the midpoint, one decimal only when it has a half) to `window.Inputs`
- [X] T010 [US1] In MonteCarloSimulation.Web/wwwroot/optimal.html add the `<fieldset class="survival-range">` after the `.markets-choice` fieldset inside `.submit-row` (legend `optimal.survival` "Survival range" with the `optimizer-full` badge; `optimal.survivalMinLabel` "Minimum survival" + `<input type="number" name="survivalMin" min="50" max="99" step="1" value="80" required data-requires="optimizer-full">`; `optimal.survivalMaxLabel` "Maximum survival" + the same for `survivalMax` with `value="85"`; hint `optimal.survivalHint` "The Optimizer recommends the spend at the middle of the range."); give the intro `id="optimal-intro"` and the paths hint `id="paths-hint"`, dropping their `data-i18n` (English kept); update the submit-row comment
- [X] T011 [US1] In MonteCarloSimulation.Web/wwwroot/styles.css style `.survival-range` like `.markets-choice` (share the rules: selector lists)
- [X] T012 [US1] In MonteCarloSimulation.Web/wwwroot/optimal.js: `initSurvivalRange()` (custom validity: `t('optimal.survivalInvalid')` for an empty, fractional or out-of-range field, `t('optimal.survivalOrder')` on the minimum when min ≥ max, readonly fields skipped; `lastValidRange`; `renderRangeText()` fills `#optimal-intro` and `#paths-hint` from `t('optimal.intro', range)`/`t('optimal.pathsHint', range)`; on `input`, on `i18n:change`, and once after `I18n.ready`); `readRequest` sends `survivalMin`/`survivalMax` as numbers; `renderCard` judges `inBand` against `range.min / 100` and `range.max / 100` from `Inputs.survivalRange(lastRequest)` and passes `{ amount, atMax, atMin, max, min }` to `optimal.spendAbout` and the range to `optimal.bandNote`; `renderClaimingTable` passes `{ max }`, `{ mid }`, `{ min }` to the three spend headings
- [X] T013 [US1] In MonteCarloSimulation.Web/wwwroot/i18n/en.json and es.json: move `optimal.intro` and `optimal.pathsHint` from static text into both files with `{min}`/`{max}`; add the static keys' Spanish (`optimal.survival`, `optimal.survivalMinLabel`, `optimal.survivalMaxLabel`, `optimal.survivalHint`) to es.json; add `optimal.survivalInvalid`, `optimal.survivalOrder`; reword `optimal.spendAbout` (`{atMax}`, `{atMin}`, `{max}`, `{min}`), `optimal.bandNote` (names `{min}`–`{max}`%, holds for low volatility and for a range narrower than one market's share) and `optimal.table.spend85/825/80` (`{max}`, `{mid}`, `{min}`)
- [X] T014 [US1] PagesTests in MonteCarloSimulation.Web.Tests/PagesTests.cs: the two fields as T010 writes them, inside `.submit-row` and outside `.markets-choice`, with the legend's `optimizer-full` badge; `#optimal-intro` and `#paths-hint` carry no `data-i18n`

**Checkpoint**: Optimizer and Web tests pass; commit `#126 The Optimal page aims for the survival range entered`

## Phase 4: User Story 2 - The range is checked (P1)

**Goal**: an invalid range never runs: the page says why on the field, the server refuses with a keyed 400.

**Independent Test**: the tests below pass; quickstart.md step 5 behaves as written.

- [X] T015 [P] [US2] Tests in MonteCarloSimulation.Web.Tests/OptimalEndpointTests.cs: `Validate()` with neither → no survival error; (49, 85) and (90.5, 95) and (null, 85) → `survivalMin`; (80, 100) and (80, null) → `survivalMax`; (85, 85) and (90, 80) → `survivalMin` only; one `POST /api/optimal` with 90.5 → 400 whose `errors` has `survivalMin`
- [X] T016 [US2] In MonteCarloSimulation.Web/OptimalRequest.cs add `ValidateSurvival(errors)` called from `Validate` after the paths check: neither → nothing; each field null, not whole or outside `SurvivalRange.Lowest`-`Highest` → `errors["survivalMin"/"survivalMax"] = $"Survival must be a whole percent from {SurvivalRange.Lowest} to {SurvivalRange.Highest}."`; both fine and min ≥ max → `errors["survivalMin"] = "The minimum survival must be below the maximum."` (literal assignments, so the i18n test's scan finds them)
- [X] T017 [US2] In en.json and es.json add `field.survivalMin` ("Minimum survival"), `field.survivalMax` ("Maximum survival"), `server.survivalWhole` ("Survival must be a whole percent from {low} to {high}.") and `server.survivalOrder` ("The minimum survival must be below the maximum."), each with its Spanish

**Checkpoint**: commit `#126 The survival range is checked on the page and the server`

## Phase 5: User Story 3 - Free keeps 80-85 (P2)

**Goal**: Free sees the fields locked at 80 and 85 with the Plus badge; the server refuses another range.

**Independent Test**: the tests below pass; quickstart.md step 7 behaves as written.

- [X] T018 [P] [US3] Tests in MonteCarloSimulation.Web.Tests/TierAccessTests.cs: a Free visitor's 90/95 → 403 with `survivalMin` and `survivalMax`; 80/95 → 403 with only `survivalMax`; 95/90 → 400 (validation first); 80/85 sent → the same `teaser` line as neither sent; a Plus visitor's 90/95 streams a `result`
- [X] T019 [US3] In MonteCarloSimulation.Web/FreeTier.cs add `LockedSurvivalRange(OptimalRequest request, Access access)` (without `Features.OptimizerFull`, each end that differs from `SurvivalRange.Default` → `"Choosing the survival range is a Plus feature."` on its key), and call it in `/api/optimal` in MonteCarloSimulation.Web/Program.cs beside `LockedOptimizerAnnuity`
- [X] T020 [US3] In en.json and es.json add `server.plusSurvival` ("Choosing the survival range is a Plus feature.") with its Spanish

**Checkpoint**: commit `#126 Free keeps 80-85: the server refuses another range`

## Phase 6: User Story 4 - The hand-off carries the range (P2)

**Goal**: the Scenario runner's note and comparison sentence name the range the result was found with.

**Independent Test**: the Node test below passes; quickstart.md step 6 behaves as written.

- [ ] T021 [P] [US4] Tests in tools/run-story/run-story.test.mjs: `tip(f)` and `tip(f, { min: 80, max: 85 })` give `story.tip.lower` at 79%, `inRange` at 80% and 89%, `more` at 90%; `tip(f, { min: 90, max: 95 })` gives `story.tip.lowerChosen` at 89%, `inRangeChosen` at 90% and 99%, `moreChosen` at 100%, with `min` 90 and `max` 95 in its values
- [ ] T022 [US4] In MonteCarloSimulation.Web/wwwroot/run-story.js: `tip(f, range)` with the range's thresholds (below min; below max + 5; else) on the rounded percent, today's keys for 80-85 and the `…Chosen` keys otherwise (quoted strings), values `{ amount, min, max }`
- [ ] T023 [US4] In MonteCarloSimulation.Web/wwwroot/optimal.js `simulatorHandoff` adds `survivalMin`/`survivalMax` (from `Inputs.survivalRange(lastRequest)`); in MonteCarloSimulation.Web/wwwroot/app.js `handoffText` passes `target: Inputs.survivalTarget(Inputs.survivalRange(handoff))` to `runner.handoff`, the results view adds `survivalRange` for the run an Optimal-page hand-off started (`handoff && !handoff.kind`), and `storyLines` passes it to `RunStory.tip`; update the comments there
- [ ] T024 [US4] In en.json and es.json: `runner.handoff` says `{target}%` where it said 82.5%; add `story.tip.lowerChosen`, `story.tip.inRangeChosen`, `story.tip.moreChosen` ("… the {min}–{max}% range you chose on the Optimizer …") with their Spanish

**Checkpoint**: commit `#126 The hand-off carries the range to the Scenario runner`

## Phase 7: Polish & cross-cutting

- [ ] T025 Run `node tools/i18n/review-sheet.mjs` and commit docs/i18n-review.csv with the text
- [ ] T026 [P] Update CLAUDE.md (the Goal; the Optimizer paragraph: `SurvivalRange`, `OptimizationInputs.Survival`, the spend fields' meaning, `survivalMin`/`survivalMax`, `FreeTier.LockedSurvivalRange`; the Optimal page paragraph; the hand-off's fields and `{target}`; the results summary's comparison sentence) and README.md (the Optimizer paragraph)
- [ ] T027 [P] Amend .specify/memory/constitution.md principle I (80-85% the default and the range every model choice was measured at; a Plus visitor may aim the Optimizer at another range; moving the target isn't a change to the choices' rules); Version 1.2.0, Last Amended 2026-12-18 (FR-014)
- [ ] T028 Rerun the scratch "before" program (T001) against the finished code: every hash and step count must match; note the figures for the PR
- [ ] T029 Run `dotnet test MonteCarlo.sln -c Release` and, from Git Bash, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`; fix whatever is wrong (code or test) until both pass
- [ ] T030 Browser check per quickstart.md as a Plus visitor (a throwaway `Tiers__Plus__AccessCode` in the environment) and as Free, in English and Spanish; record the default household's 90-95 result and run time; stop every process started

**Checkpoint**: commit `#126 Docs and constitution`; push; open the PR

## Dependencies

- Phase 2 blocks everything. US1 (Phase 3) adds `OptimalRequest`'s fields (T008), which US2 and US3 validate and refuse, so run the phases in order: 2 → 3 → 4 → 5 → 6 → 7. US4's run-story change (T021-T022) is independent of the server and could run beside Phase 3.
- Within a phase, write the tests first and see them fail where the code doesn't exist yet.

## Parallel opportunities

- T002 with T003 (test and new file); T006 with T007 (different test projects); T015, T018, T021 in their phases; T026 with T027.

## Implementation strategy

MVP is Phases 2-3 (a Plus visitor can aim for 90-95 and gets a correct answer); Phases 4-6 make it safe (validation), paid (Free) and consistent across the hand-off; Phase 7 documents and verifies it.
