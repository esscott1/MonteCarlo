# Research: Let the Optimizer choose the stocks/bonds/cash mix

Decisions taken while planning, each with what was weighed. The spec's clarifications are the owner's defaults; these settle how to build them.

## R1. Drawing each mix's markets

**Decision**: each candidate mix draws its own paths with `PathSimulator.SeededPaths(MixSearch.At(template, w), N)`, Core's `RunSimulator.SeededReturns` on a template holding that mix.

**Why**: `AssetMix.DrawReturn` draws three standard normals a year whatever the weights, so path *i* uses the same random numbers at every mix and only the blend differs (FR-007). Drawing them Core's way makes a mix's paths exactly those of a request with that mix typed in (FR-008), with no Core change.

**Alternatives**: draw the normals once and blend per mix in the Optimizer. Cheaper (no repeated Box-Muller), but it would copy Core's blend formula into the Optimizer (principle II) and risk a last-digit difference. Drawing costs about 3 × 41 normals per path, small next to the runs: 84 mixes × 500 paths is about 5 million normals, spread over every core.

## R2. The grid and its weights

**Decision**: `MixSearch.Grid(step)` lists (stocks, bonds, cash) in whole percents, multiples of `step`, summing to 100, ordered by stocks then bonds ascending; each weight is `percent / 100.0`. 231 mixes at 5%, 66 at 10%. A mix's fine neighbours are the 5%-grid mixes with every class within 5 points of it and not on the 10% grid (at most 6 per mix, so at most 18 for the coarse best 3).

**Why**: `percent / 100.0` is the double the page sends for that percent typed in (`Number(value) / 100`), so the result at a grid mix is the hand-typed one to the last digit (spec, Assumptions). Every grid mix sums to within 1e-15 of 1, inside the request's 1e-6 check. Neighbours on the 10% grid were already screened in the coarse stage, so the fine stage screens only new mixes.

## R3. The screen

**Decision**: one run per path of each mix at the user's-mix plan's recommended claiming age, order, conversion line and midpoint spend (before purchases); ranked by survivors, then after-tax money left, then the lower blended std. dev., then the lower stock share, then the lower bond share. Two steps: the coarse screen, then the fine one.

**Why**: the same shape as the purchase screens (`ScreenPurchases`), so it's cheap (84 × 500 runs, about a fifth of one plan's search) and deterministic: each mix's sum runs over its paths in order on one thread. The tie-breaks give one fixed order (SC-005), the std. dev. first as the spec asks ("the steadier one").

**Alternatives**: screen at every claiming age (9× the cost, little gain: the finalists' full searches weigh every age anyway); screen at the 5% grid directly (231 mixes, about 3.5× the screen's cost).

## R4. The finalists' full searches

**Decision**: the best 2 screened mixes other than the user's, each searched exactly as `Plan` searches a template, run together in one parallel loop over their 2 × *A* (mix, claiming age) pairs.

**Why**: `Plan`'s loop over 9 ages leaves 3 of 12 cores idle; 18 pairs keep them busy and finish sooner than two loops of 9. Each age's search is today's `BestCandidate`, independent of the others, so the result is exactly `Plan`'s (FR-008).

**Alternatives**: warm-start the finalists from the user's mix's break-evens (the spec's allowed speed-up). A hint changes where a path's bisection starts, so the break-even can differ by up to the $100 precision: the result at the chosen mix would no longer be bit-identical to typing it in (FR-008). Kept in reserve, only if the run time misses (the timing is recorded in tasks.md).

## R5. Never worse, and the tie-breaks

**Decision**: `ChosenWins(user, chosen)` is `chosen.Recommended.SpendAtMidpoint > user.Recommended.SpendAtMidpoint`, comparing whole plans, each with its own purchases. Stage 5 runs only when the better finalist's plan before purchases beats the user's before purchases; otherwise its steps are reported at once.

**Why**: the user's whole plan is today's result, so the ticked recommendation is never below it (FR-006, SC-001), and a tie keeps the user's mix. Running stage 5 only when the finalist wins before purchases matches the spec's proposed search; a finalist that loses before purchases could still win after them, but the spec chose not to pay a second purchase pass for that case.

## R6. The fresh-market check

**Decision**: paths *N*..2*N*−1 (`RunSimulator.SeededReturns(template, years, N, N)`) at the winning mix, one run each of the winning template (its annuities included) at the recommended age, order, line and spend; the share that survives, as a fraction, with *N* as `FreshPaths`.

**Why**: *N* runs, a small fraction of one step; a different random sequence from the search's (seeds *N* and up), so it isn't fitted to them. Computed only when ticked, after the last progress step (FR-011).

## R7. Where the decision travels

**Decision**: `OptimizationResult.Mix` (a `MixDecision`, null when unticked) beside `Optimum`, and `OptimalResultEvent.Mix`, both `[JsonIgnore(Condition = WhenWritingNull)]`.

**Why**: `Optimum` stays exactly the winning mix's own `SpendOptimum` (FR-008 compares it directly), and a result without a decision serializes byte for byte as today (FR-003). The Optimizer project already uses System.Text.Json's attributes through the shared framework.

## R8. The page's two mixes

**Decision**: `optimal.js` keeps `mixShown = { user, chosen }` while the fields show a chosen mix. `readRequest` sends `user` in its place; an edit to an allocation field, unticking the box, or a result that kept the user's mix ends it.

**Why**: the same idea as the purchase add-back (`bought`): the fields show the result, the request carries the user's own inputs, so a rerun starts from the user's mix (FR-013, SC-005).

## R9. The hand-off

**Decision**: `assetMix`'s three allocations come from the decision's `chosen` (the mix the result was found at); `userMix` (`stockAllocation`, `bondAllocation`, `cashAllocation`) is added only when the user's mix wasn't kept. Version stays 3.

**Why**: the runner tests the plan that was recommended (FR-014); older pages ignore `userMix`, and a hand-off without it reads as today.

## R10. Run time

**Estimate**: without purchases, the user's plan (1), the screens (about 0.2), the two finalists (about 2, a little less in one loop) and the fresh check: about 3 × the unticked run. With purchases, today's run plus the two finalists, the screens and one more purchase pass when the finalist wins: about 2.4×. The measured figures are recorded in tasks.md and the PR.
