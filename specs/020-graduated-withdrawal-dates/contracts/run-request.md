# Contract: /api/run's withdrawal changes (and the runner's Optimize endpoints)

Applies to `POST /api/run`, `POST /api/run/optimize` and `POST /api/run/optimize-social-security`, which share `RunRequest`.

## Request

```json
"withdrawalChanges": [
  { "date": "2034-03-01", "amount": 72000 },
  { "date": "2041-01-01", "amount": 60000 }
]
```

- `date`: `yyyy-mm-dd`, the first of a month. Replaces `year`, which is no longer read.
- `amount`: annual, today's dollars (the page sends monthly × 12), unchanged.
- Order doesn't matter; the server sorts by date.

## Validation (400, after the existing field checks; checked once the plan start date and horizon are valid)

| Condition | Key | Message (English; `server.*` template for Spanish) |
|---|---|---|
| more than 5 rows | `withdrawalChanges` | `At most 5 withdrawal changes.` (unchanged) |
| `date` missing | `withdrawalChanges[i].date` | `Required.` |
| not the 1st | `withdrawalChanges[i].date` | `Must be the first of a month.` |
| on or before the plan start, or on or after the plan end | `withdrawalChanges[i].date` | `Must be from {first} to {last}.` (the first 1st after the plan start, the last 1st before its end, `yyyy-mm-dd`) |
| same date as another row | `withdrawalChanges[i].date` | `Each date can have only one withdrawal change.` |
| `amount` < 0 | `withdrawalChanges[i].amount` | `Must be non-negative.` (unchanged) |

## Free tier (403, unchanged)

Without `graduated-withdrawals`, every row is refused: `withdrawalChanges[i]` → `Graduated withdrawals are a Plus feature.`

## Echo

`parameters.withdrawalChanges[i]` is `{ "date": "2034-03-01", "amount": 72000 }` (the Core record, camelCase), sorted by date. `yd.withdrawal` in each year is the year's planned spending, the split included.
