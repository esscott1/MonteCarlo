# Data model: Let the Optimizer choose the stocks/bonds/cash mix

## Optimizer (`MonteCarloSimulation.Optimizer`)

### `OptimizationInputs.OptimizeMix` (bool, default false)

Ticked, `Optimize` also chooses the allocation (stage table in plan.md). Requires `Template.AssetMix` (an `ArgumentException` otherwise). `TotalSteps` is `2T + A + 2` when set, *T* otherwise.

### `MixWeights` (record)

| Field | Type | Meaning |
|---|---|---|
| `Stocks` | double | share in stocks, a fraction (0.75 = 75%) |
| `Bonds` | double | share in bonds |
| `Cash` | double | share in cash |

A grid mix's fields are `percent / 100.0` for whole percents in 5% steps summing to 100; the user's own mix is whatever the request sent. `Of(AssetMix)` reads one from a mix; equality is the record's (exact doubles).

### `MixDecision` (record), on `OptimizationResult.Mix`

| Field | Type | Meaning |
|---|---|---|
| `Chosen` | MixWeights | the mix the result was found at: a grid mix, or the user's own when it was kept |
| `ExpectedReturn` | double | what `Chosen` blends to with the user's returns (fraction) |
| `StdDev` | double | its blended standard deviation (fraction) |
| `UserMix` | MixWeights | the mix the request sent |
| `Kept` | bool | true when no searched mix's whole plan beat the user's (then `Chosen` = `UserMix` and the result is the unticked one) |
| `SpendAtUserMix` | double | today's recommendation at the user's mix (annual, its own purchases included) |
| `SpendAtChosenMix` | double | the recommendation's annual midpoint spend (= `SpendAtUserMix` when kept) |
| `MixesScreened` | int | how many grid mixes were screened (66 + the fine stage's) |
| `FreshPaths` | int | the fresh markets checked: the request's *N* |
| `FreshSurvivalRate` | double | the share of paths *N*..2*N*−1, at `Chosen`, that survive the whole recommended plan at its spend |

Null when unticked, and then not serialized (`JsonIgnore` when null), so the result's JSON is today's.

## Web

### `OptimalRequest.OptimizeMix` (bool, default false)

`optimizeMix` in the JSON. A non-boolean is the JSON reader's 400 (as `considerAnnuities`). A Free visitor's `true` is a 403 keyed `optimizeMix` after validation.

### `OptimalResultEvent.Mix` (`MixDecision?`)

The result event's `mix`, present only when ticked:

```json
{"type":"result","optimum":{…},"mix":{"chosen":{"stocks":0.75,"bonds":0.2,"cash":0.05},"expectedReturn":0.0705,"stdDev":0.1434,
 "userMix":{"stocks":0.6,"bonds":0.3,"cash":0.1},"kept":false,"spendAtUserMix":103356,"spendAtChosenMix":110400,
 "mixesScreened":84,"freshPaths":500,"freshSurvivalRate":0.818}}
```

(The figures are an illustration.)

## Page state (`optimal.js`)

- `view.mix`: the last result's decision, or null.
- `mixShown`: `{ user, chosen }` (`{ stockAllocation, bondAllocation, cashAllocation }`, fractions) while the allocation fields show a chosen mix; null otherwise. `readRequest` sends `user`'s allocations while it's set.

## Hand-off (`simulatorHandoff`, version 3)

- `assetMix`: as today, but its three allocations are the decision's `chosen` when there's a decision.
- `userMix` (optional): `{ stockAllocation, bondAllocation, cashAllocation }`, the request's own, only when the decision didn't keep it. Missing means the hand-off's mix is the user's own (as every hand-off before this feature).
