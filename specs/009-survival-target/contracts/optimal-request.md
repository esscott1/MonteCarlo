# Contract: POST /api/optimal (survival range)

Only what changes. Everything else in the request, the stream's events and their order is as before.

## Request: two optional fields

```json
{ "...": "the Optimal page's inputs as today", "survivalMin": 90, "survivalMax": 95 }
```

| Sent | Result |
|---|---|
| neither | runs with 80 and 85, exactly as before |
| both, whole, 50-99, min < max | runs with that range |
| only one | 400, `errors.survivalMin` or `errors.survivalMax` (the missing one): "Survival must be a whole percent from 50 to 99." |
| a value below 50, above 99 or not whole (90.5) | 400 on that field, same message |
| min ≥ max (both otherwise valid) | 400, `errors.survivalMin`: "The minimum survival must be below the maximum." |
| Free visitor (no `optimizer-full`), valid range other than 80-85 | 403 (after any 400), `errors.survivalMin` and/or `errors.survivalMax` for each end that differs: "Choosing the survival range is a Plus feature." |

400s and 403s are validation problems (`application/problem+json`, `errors` keyed by field), as for the other inputs. The order is as today: Free limits (`LimitOptimizer`), then validation, then the paid-input refusals.

## Response

The stream (`start`, `progress`, `result` or `teaser`, `done`) keeps its shape and field names. In `result.optimum`:

- `recommended.spendAtMidpoint` and each `claimingAges[i].spendAtMidpoint`: the spend at the range's midpoint ((min + max) / 2).
- `spendAt85`: the spend at the range's maximum; `spendAt80`: at its minimum.
- `verifiedSurvivalRate`: the share of paths surviving at the recommended spend, as before (the page judges it against the range it sent).
- `start.totalSteps`: the same for any range.

With 80 and 85 (or neither), every byte of `start` and `result` is what it was before this change.

`POST /api/run/optimize` and `POST /api/run/optimize-social-security` take no range: always 80-85.
