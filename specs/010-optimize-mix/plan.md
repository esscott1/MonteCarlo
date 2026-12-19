# Implementation Plan: Let the Optimizer choose the stocks/bonds/cash mix

**Branch**: `feature/130-optimize-mix` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/010-optimize-mix/spec.md`

## Summary

A ticked **Let the Optimizer choose the mix** box (Optimal page, Asset Classes tab, Plus: `optimizer-full`) sends `optimizeMix: true`. The Optimizer then runs today's whole search at the user's mix exactly as unticked, screens the 66 mixes of the 10% grid at that plan's recommended age, order, line and midpoint spend (one run per path), screens the 5%-grid neighbours of the best three, searches the best two screened mixes (other than the user's) in full before purchases, and, when the better of them beats the user's mix before purchases, runs today's purchase stages at that mix. The chosen mix's whole plan replaces the user's only when its midpoint spend is strictly higher, so ticking never lowers the recommendation. Every mix is judged on the same markets: each candidate's paths are drawn with `PathSimulator.SeededPaths` at that mix, which uses the same three standard normals per year whatever the weights. The result is today's `SpendOptimum` for the winning mix, identical to entering that mix by hand (FR-008), plus a `MixDecision` (chosen and user mix, both whole-plan spends, kept or not, and the plan's survival on fresh markets *N*..2*N*−1) beside it, written only when ticked, so the unticked stream is byte for byte today's. The page shows the chosen mix on the card and in the allocation fields (with a note giving the user's own, which re-running sends), and Run in Scenario runner carries the chosen mix.

## Technical Context

**Language/Version**: C# / .NET 10 (Optimizer, Web); vanilla JavaScript (wwwroot)

**Primary Dependencies**: none new

**Storage**: none (the box isn't remembered between visits)

**Testing**: xUnit (`MonteCarloSimulation.Optimizer.Tests`, `MonteCarloSimulation.Web.Tests`), Node `node --test` (`tools/*/*.test.mjs`, `.github/scripts/*.test.mjs`), a scratch "golden" program comparing result hashes and step counts against the base branch's code, a browser check, and a timing run through the local web app

**Target Platform**: Azure App Service (Linux), browsers

**Project Type**: web app + engine library

**Performance Goals**: ticked at most 4× unticked for the defaults at 500 markets, with and without purchases (FR-010)

**Constraints**: unticked bit-identical (engine, Optimizer result, step counts, stream bytes; FR-003); no Core change; the hot path (a simulated year) untouched; no Strategy Lab change; the progress total exact and announced up front; cancellation stops the mix search

**Scale/Scope**: one new Optimizer source file (`MixSearch.cs`), about 10 changed files, tests and docs

## Constitution Check

| Principle | How this plan meets it |
|---|---|
| I. The goal decides | The objective is the spend at the survival range's midpoint, as every other choice. The mix is a user input the user may hand over, not a choice of which account pays for spending or taxes; the order, line and purchases are still chosen by today's rules, at the chosen mix. No rule changes, so no lab rerun (spec, Assumptions). |
| II. One engine | No Core change and no financial math outside Core: each mix's market is Core's own `RunSimulator.SeededReturns` on a template whose `AssetMix` holds that mix; the search only calls today's `Plan`/purchase stages and `PathSimulator`. Unticked runs the same code path as today; results are bit-identical. |
| III. Tested before it ships | Optimizer tests pin the grid, the steps (123/29), never-worse, FR-008 (identical to the mix typed in), kept results equal to unticked, fresh-market figure, repeatability, cancellation; Web tests pin the field, the 403 after the 400, the unticked stream unchanged and the ticked stream's `mix`; PagesTests pin the checkbox and its badge; the golden program compares hashes with the base branch; both suites run; the page is checked in a browser. |
| IV. English and Spanish | Every new string is a `data-i18n` key or `t()` with Spanish; the server's message has a `server.*` template and `optimizeMix` a `field.*` name; the review sheet is regenerated. |
| V. Paid features in one place | Ticking is `optimizer-full` (a feature check). The page locks the box for Free and `/api/optimal` refuses a ticked Free request with a 403 keyed `optimizeMix` (`FreeTier.LockedOptimizeMix`), after validation's 400. |

Gate: passes. Re-checked after design: passes.

## Project Structure

### Documentation (this feature)

```text
specs/010-optimize-mix/
├── spec.md
├── plan.md            # this file
├── research.md        # decisions and the alternatives weighed
├── data-model.md      # MixWeights, MixDecision, the request field, the hand-off fields
├── contracts/
│   └── optimal-request.md   # POST /api/optimal: optimizeMix, its 403, the result event's mix
├── quickstart.md      # how to check it
├── tasks.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Optimizer/
├── MixSearch.cs                # new: the 5%/10% grids, a mix's neighbours, a template at a mix, the screen ranking
├── OptimizationModels.cs       # OptimizationInputs.OptimizeMix; MixWeights, MixDecision; OptimizationResult.Mix (omitted when null)
└── SpendingOptimizer.cs        # TotalSteps (2T + A + 2 when ticked); Optimize split into the user's whole plan and ChooseMix;
                                #   Plan runs several templates' claiming ages in one parallel loop (Plans); FreshSurvival

MonteCarloSimulation.Web/
├── OptimalRequest.cs           # OptimizeMix (bool, default false); ToInputs passes it
├── FreeTier.cs                 # LockedOptimizeMix(request, access): optimizer-full
├── Program.cs                  # /api/optimal adds LockedOptimizeMix to its 403 check
├── OptimalStream.cs            # OptimalResultEvent.Mix (omitted when null)
└── wwwroot/
    ├── optimal.html            # the checkbox, its badge and hint, and the note under the table (Asset Classes tab)
    ├── optimal.js              # readRequest (optimizeMix, the user's own mix), applyMix/restoreUserMix, the card's mix lines,
    │                           #   the hand-off's chosen mix and userMix
    ├── inputs.js               # Inputs.setAllocation(form, weights), Inputs.mixPercents(weights) (shared)
    ├── app.js                  # the hand-off note's chosen-mix sentence (userMix)
    └── i18n/en.json, es.json   # new keys

tests: Optimizer.Tests/OptimizerTests.cs (a new mix-search section); Web.Tests/OptimalEndpointTests.cs, TierAccessTests.cs,
       PagesTests.cs; docs/i18n-review.csv regenerated
docs: CLAUDE.md (Optimizer, Optimal page, hand-off), README (Optimizer paragraph)
```

**Structure Decision**: existing projects; one new source file (`MixSearch.cs`, no BOM, CRLF).

## Design

### 1. Steps (Optimizer)

`TotalSteps(inputs)`: today's count *T* (its body becomes `PlanSteps`), and when `inputs.OptimizeMix`, `2T + A + 2` with *A* = `AgesWeighed(template).Count`:

| Stage | Steps |
|---|---|
| 1. Today's whole run at the user's mix | *T* |
| 2. Coarse screen (66 mixes, 10% grid) | 1 |
| 3. Fine screen (5%-grid neighbours of the coarse best 3) | 1 |
| 4. The best 2 screened mixes, each searched in full before purchases | 2*A* |
| 5. The purchase stages at the better finalist, when it beats the user's mix before purchases; else reported at once | *T* − *A* |

Defaults: *T* = 56, *A* = 9 → 123; purchases off: *T* = *A* = 9 → 29. Stage 5's count is *T* − *A* at any mix: the purchase candidates and arrival opportunities depend on the balances, dates and options, never the mix, and a stage the three-annuity cap cuts already reports its steps at once.

### 2. The search (Optimizer)

`Optimize(inputs, listener, token)`:

1. Throw `ArgumentException` when `OptimizeMix` is set and `Template.AssetMix` is null (the Strategy Lab never sets it; the pages always send a mix).
2. As today: the user's paths, `Plan` (the plan without a purchase, `userWithout`), then the purchase stages (`Purchases(inputs, template, without, paths, …)`: today's body after `Plan`, returning a `WholePlan`: the best plan, its template with any annuities bought, and the optimum with `Purchase`/`ArrivalPurchases`). Unticked returns exactly today's `OptimizationResult`.
3. Ticked, `ChooseMix`:
   - **Probe**: `userWithout.Optimum.Recommended` (its start date, benefit, order, line) at its `SpendAtMidpoint`.
   - **Screen** (`ScreenMixes`): `Parallel.For` over the mixes (one worker per core, cancellable), each: `MixSearch.At(template, w)` (a `ParametersCopy` with `AssetMix = template.AssetMix with { weights }`, `Mean`/`StdDev` its blend, as `OptimalRequest.ToInputs` builds them), its paths `PathSimulator.SeededPaths(at, N)`, a `PathSimulator` at the probe's age/order/line, one `Probe` per path: survivors and the after-tax money left. Ranked by survivors, then money left, then the lower blended std. dev., then the lower stock share, then the lower bond share (`MixSearch.Rank`).
   - **Coarse**: `MixSearch.Grid(10)` (66). **Fine**: `MixSearch.Neighbours(w)` of the coarse best 3 (5% grid, each class within 5 points, not on the 10% grid; up to 18), in grid order.
   - **Finalists**: the best 2 of both screens' ranking that aren't the user's mix (compared by weights).
   - **Full search before purchases**: `Plans(inputs, [(at₁, paths₁), (at₂, paths₂)], …)`, one parallel loop over the 2 × *A* (mix, age) pairs, so 18 tasks keep 12 cores busier than two loops of 9. Each age's computation is today's `BestCandidate`, so each plan is exactly `Plan` at that template. The better finalist: higher `SpendAtMidpoint`, then the lower std. dev., then the grid order.
   - **Stage 5**: when that spend is strictly above `userWithout`'s, `Purchases` at that mix (from its plan), and the chosen whole plan wins only when its `SpendAtMidpoint` is strictly above the user's whole plan's (`ChosenWins`); otherwise `progress.Done(T − A)` and the user's plan stands.
   - **Fresh markets** (`FreshSurvival`): paths *N*..2*N*−1 at the winning mix (`RunSimulator.SeededReturns(winner.Template, years, N, N)`), one `Probe` each of the winning template (annuities bought included) at its recommended age, order, line and spend; the share surviving. After the last step, no step of its own.
   - Returns `new OptimizationResult(winner.Optimum, BenefitByAge, N) { Mix = new MixDecision(…) }`.

`Plan` becomes `Plans(...)[0]`; `BestCandidate`, `OptimumFor` and the purchase stages are unchanged. Everything new runs per mix or per path, outside a simulated year; LINQ only ranks the screen's scores.

**Why FR-008 holds**: the winner's optimum is produced by `Plan` + `Purchases` on `MixSearch.At(template, w)` with that template's own seeded paths, which is exactly what `Optimize` does for a request whose allocation fields hold `w` (the page sends `percent / 100`; the grid's weights are `percent / 100.0`, the same doubles). A test compares the JSON.

**Never worse**: the winner is the user's whole plan unless the chosen whole plan is strictly higher; the user's whole plan is today's result (FR-006, SC-001).

### 3. The request and the server (Web)

- `OptimalRequest.OptimizeMix` (`bool`, default false; the JSON reader's unkeyed 400 for a non-boolean, as `considerAnnuities`); `ToInputs` sets `OptimizeMix`. `RunRequest.ToOptimizerInputs` and Optimize Social Security don't (FR-016).
- `FreeTier.LockedOptimizeMix(request, access)`: with `optimizer-full`, nothing; otherwise, ticked, `errors["optimizeMix"] = "Letting the Optimizer choose the mix is a Plus feature."` `/api/optimal` adds it after `LockedSurvivalRange` (so the order stays `LimitOptimizer`, the 400, then the 403s).
- `OptimalResultEvent` gains `public MixDecision? Mix { get; init; }` with `[JsonIgnore(Condition = WhenWritingNull)]`; `OptimalStream` sets it from `result.Mix`. The teaser is unchanged (Free can't tick). `OptimizationResult.Mix` carries the same attribute, so a result serialized without a decision is byte for byte today's.

### 4. The Optimal page

`optimal.html`, Asset Classes tab, after the returns hint:

```html
<label class="checkbox-label">
    <input type="checkbox" name="optimizeMix" data-requires="optimizer-full">
    <span data-i18n="optimal.optimizeMix">Let the Optimizer choose the mix</span> <span class="paid-badge" data-feature="optimizer-full" hidden></span>
</label>
<p class="subgroup-hint" data-i18n="optimal.optimizeMixHint">…</p>
<p class="subgroup-hint" id="mix-note" hidden></p>
```

paywall.js locks it unticked (its HTML default) for Free with the Plus badge, greys it in Free Only, and unlocks it in place; the badge stays visible once enabled ("✓ Plus").

`inputs.js`: `setAllocation(form, weights)` (the three fields from fractions, as `setAssetMix` writes them, then `updateAllocation`) and `mixPercents(weights)` (`{ stocks, bonds, cash }` as whole-or-two-decimal percent text), shared with app.js.

`optimal.js`:
- `mixShown`: `{ user, chosen }` (fractions) while the fields show a chosen mix, else null. `readRequest` sends `optimizeMix: Paywall.can('optimizer-full') && box.checked` and, while `mixShown`, the user's own allocations in place of the fields' (FR-013).
- On `result`: `view.mix = event.mix ?? null`; `applyMix(view.mix, request)`: a decision that didn't keep the user's mix fills the fields with `chosen` (`Inputs.setAllocation`) and shows `#mix-note` (`optimal.mixNote` with the user's own percents); any other result restores the user's mix when one was shown. A teaser restores it too.
- An `input` on any allocation field drops `mixShown` and hides the note (the fields as edited are the user's mix); unticking the box restores the user's mix and hides the note.
- `renderCard`: with `view.mix`, after the spend line: kept → `optimal.mix.kept`; chosen → `optimal.mix.chosen` (percents, blended return and std. dev.) and `optimal.mix.compare` (the spend at the user's own mix beside the chosen one); always the fresh-market line `optimal.mix.fresh` with a footnote (`optimal.mix.freshNote`, taps handled by the form's own `Inputs.initFormFootnotes`, since the card sits inside the form). The card's colour and band note still read only `verifiedSurvivalRate` (FR-011).
- `simulatorHandoff(optimum, mix)`: `assetMix`'s allocations from `mix.chosen` when there's a decision (else the request's), and `userMix` (the request's three allocations) when it didn't keep the user's mix. Version stays 3.
- `i18n:change` redraws the note.

`app.js`: `handoffText`'s Optimal-page branch appends `runner.handoff.chosenMix` (the chosen percents from `assetMix`, the user's from `userMix`) when `userMix` is present; hand-offs without it read as today (FR-014).

### 5. Docs

CLAUDE.md: the Optimizer's market (the template's own unless `OptimizeMix`), the mix search (stages, steps, never-worse, fresh check, run time), the page's box/card/note and the hand-off's `userMix`. README's Optimizer paragraph: one sentence.

## Verification

- `dotnet test MonteCarlo.sln -c Release`, the Node tests, i18n review sheet.
- Golden program (scratchpad `golden130`, referencing an archived copy of the base commit and then the worktree): the default household's result hash and steps at 500/167 paths, with and without purchases, a 90-95 range, a job, and a 63/27/10 mix: all unchanged.
- Stream bytes: the unticked stream compared with the base branch's web app on the same request.
- Run time: Release, the local web app as a Plus visitor (a throwaway `Tiers__Plus__AccessCode`), the fastest of 12 alternated runs each, purchases on and off.
- Browser: the checklist in [quickstart.md](quickstart.md).

## Complexity Tracking

None: no constitution violations.
