# Contract: `POST /api/optimal` withdrawal changes

## Request (added field)

```json
{
  "withdrawalChanges": [
    { "year": 8,  "amount": -12000 },
    { "year": 18, "amount": -12000 }
  ]
}
```

- Optional; missing or `[]` means none, and the response is byte for byte what it is today.
- `amount`: the **change** to monthly spending × 12, signed, in today's dollars. Changes build on each other in year order.
- `year`: 1 to the plan's last model year (`MoneyArrival.LastYear`), at most one change per year.
- At most 5 rows.

## Errors

- `400` validation problem, keyed `withdrawalChanges` (more than 5) or `withdrawalChanges[i].year` (range or repeat). No sign check on `amount`.
- `403` validation problem for a visitor without `graduated-withdrawals`: `withdrawalChanges[i]` = "Graduated withdrawals are a Plus feature.", after the 400 checks and the existing 403 checks.

## Response

Unchanged shape. `result.recommended.spendAtMidpoint` (and every claiming age's spends) is the **starting** spend; the plan in each year is `max(0, start + the changes so far)`.

## Hand-off (`sessionStorage.simulatorHandoff`, `version: 3`)

Optional `withdrawalChanges`: `[{ "year": 8, "amount": 93600 }, ...]`, the runner's rows (annual totals). Missing: the runner's rows are cleared, as today.
