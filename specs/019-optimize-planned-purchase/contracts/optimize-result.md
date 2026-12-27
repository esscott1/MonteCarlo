# Contract: `movedPurchases` in Optimize's result

**Where**: `POST /api/run/optimize` streams NDJSON as today (`start`, `progress`, `result`, `done`). The `result` event's `optimum` (a `SpendOptimum`) may now carry `movedPurchases`.

## Shape

`movedPurchases` is written only when Optimize moved at least one planned purchase. Otherwise the key is absent, and the bytes are exactly today's.

```json
{
  "type": "result",
  "optimum": {
    "recommended": { "...": "unchanged" },
    "purchase": { "...": "unchanged shape; spendWithout is the plan after moves" },
    "arrivalPurchases": [],
    "movedPurchases": [
      {
        "annuityIndex": 0,
        "from": "2030-01-01",
        "to": "2027-01-01",
        "price": "<the entered investment, or less>",
        "monthlyPayment": "<number>",
        "monthlyPer100k": "<number>",
        "rateAsOf": "2026-10-01",
        "annualIncrease": 0,
        "funding": "TaxDeferred",
        "spendBefore": "<number>",
        "spendAfter": "<number, greater than spendBefore>"
      }
    ]
  }
}
```

Placeholders stand for the numbers; dates are an example.

## Rules

- `annuityIndex` is the 0-based index into the request's `annuities` (the runner's row order).
- `to` is always the request's `retirementDate`.
- `funding` is the planned purchase's own account. It never changes in a move.
- `price` is at most the entered investment.
- `spendAfter > spendBefore`: a move is reported only when it strictly raised the midpoint spend.
- No annuity whose request row had `paidWith` set to a balance is ever reported as owned.

## Other endpoints

- `/api/optimal` sends no planned purchases, so it never carries `movedPurchases`.
- `start.totalSteps` adds one claiming-age search per movable planned purchase, and is still known before the run.
