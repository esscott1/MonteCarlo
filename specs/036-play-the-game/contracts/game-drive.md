# Contract: `POST /api/game/drive`

Replays one known market of a plan with the player's decisions applied. Pull request C.

## Request

```json
{
  "plan": { "...": "the body POST /api/run takes, as the game first posted it" },
  "market": {
    "withdrawalStrategy": "TaxOptimized",
    "rothConversionTarget": "Bracket12",
    "years": [ { "rate": 0.0712, "stock": 0.101, "bond": 0.032, "cash": 0.034 } ]
  },
  "decisions": [
    { "year": 2031, "kind": "spend", "monthlyChange": -300, "name": "Spending change" },
    { "year": 2033, "kind": "stopWork" },
    { "year": 2036, "kind": "claim" },
    { "year": 2040, "kind": "annuity", "amount": 200000, "paidWith": "taxDeferred", "cola": false }
  ]
}
```

- `market.years` has exactly one entry per model year of the plan (`MonteCarloEngine.ModelYears(parameters)`), each `rate` a finite number of at least -1; `stock`, `bond`, `cash` are reported back as given (all three or none).
- `withdrawalStrategy` is `ProRata` or `TaxOptimized`; `rothConversionTarget` is `None`, `Bracket12`, `Bracket22` or `Bracket24` (never `Automatic`: the pair is the one `/api/run` reported).
- `decisions` may be empty (at most 200), in year order; rules in [data-model.md](../data-model.md).

## Answers

| Status | When | Body |
|---|---|---|
| 400 | the plan fails `/api/run`'s validation (same keys, prefixed `plan.`), or the market or a decision fails its rules (`market.years`, `decisions[i].<field>`) | validation problem |
| 403 | the visitor lacks `game` (key `game`, checked before anything else), the plan holds inputs their tier can't use (the keys `/api/run` gives, prefixed `plan.`), or a decision buys an annuity or its COLA without the feature (key `decisions`) | validation problem, as `FreeTier.Refused` |
| 200 | otherwise | below |

```json
{
  "run": { "years": [], "laterYears": [], "shortYears": [], "failureYear": null },
  "planAsDriven": { "...": "a POST /api/run body" },
  "leftOut": [],
  "claimOffers": [ { "age": 62, "monthly": 2450 } ],
  "offers": [ { "year": 2027, "spend": true, "work": { "kind": "stopWork", "lastDay": "2030-06-30" }, "claim": null, "annuity": { "date": "2028-01-01", "age": 58.49 } } ],
  "desiredMonthly": 5700,
  "asSetUp": { "endingBalance": 0, "shortYears": 6, "failureYear": 2051 }
}
```

- `run` is serialized exactly as a run inside `/api/run`'s answer for a visitor with `game` and the visitor's `tax-detail` (the same view and rules).
- `asSetUp` is the same replay with no decisions.
- `offers` and `desiredMonthly` are in [data-model.md](../data-model.md); the page posts once with no decisions when a trip starts, to have the offers.
- Not compressed differently from `/api/run`; one JSON answer, no stream.

## Guarantees the tests pin

1. With no decisions, `run` equals the run the market came from, every field of every year, later years included.
2. With decisions, every year up to and including the first decision's year equals that run's (after an annuity is bought, but for a trailing 0 in the per-annuity lists: data-model.md).
3. `planAsDriven` posted to `/api/run` validates, and replayed on the same market gives `run` again when `leftOut` is empty.
4. Without `game`: 403 and nothing else.
5. Nothing is written anywhere; two identical requests give identical bytes.
