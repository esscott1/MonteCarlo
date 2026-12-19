# Contract: POST /api/optimal (changes for #130)

## Request

One new field, optional:

| Field | Type | Default | Meaning |
|---|---|---|---|
| `optimizeMix` | boolean | false | Let the Optimizer choose the stocks/bonds/cash allocation. The allocation fields sent are the user's own mix: the starting point and the comparison. |

Every other field is unchanged. The allocation is still validated as today (each 0-1, the three summing to 1), ticked or not.

## Errors, in order

1. `FreeTier.LimitOptimizer` (Free only; doesn't touch `optimizeMix`).
2. **400** validation problem, as today. A non-boolean `optimizeMix` is the JSON reader's 400.
3. **403** validation problem (`FreeTier.Refused`), adding for a visitor without `optimizer-full`:

   ```json
   { "errors": { "optimizeMix": ["Letting the Optimizer choose the mix is a Plus feature."] }, "status": 403 }
   ```

## Stream (`application/x-ndjson`)

- `start`: `totalSteps` is `SpendingOptimizer.TotalSteps(inputs)`: unchanged unticked; ticked `2T + A + 2` (123 for the Optimal page's defaults, 29 with purchases off).
- `progress`: one per step, as today.
- `result`: `optimum` as today, for the mix the result was found at; ticked, also `mix` (data-model.md, `MixDecision`). Unticked, no `mix` key: the line is byte for byte today's.
- `teaser` (Free): unchanged.
- `done` / `error`: unchanged.

## Unchanged endpoints

`/api/run`, `/api/run/optimize` and `/api/run/optimize-social-security` take no such field and never optimize the mix.
