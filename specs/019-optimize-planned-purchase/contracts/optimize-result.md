# Contract: Optimize's result event

`POST /api/run/optimize` and `POST /api/optimal` stream NDJSON as today: `start`, `progress`..., `result` (or `teaser`), `done`. Only the `result` event's `optimum` changes.

## Added: `optimum.plannedChanges`

Written only when Optimize changed or removed at least one planned purchase. Otherwise it's absent, and the event is byte for byte what it was.

```json
"plannedChanges": [
  { "annuityIndex": 0, "removed": false, "account": "TaxDeferred",
    "oldDate": "2030-01-01", "newDate": "2027-01-01",
    "oldPrice": 400000, "newPrice": 300000,
    "oldMonthlyPayment": 2600, "newMonthlyPayment": 1890.5,
    "oldFirstPayment": "2030-01-01", "newFirstPayment": "2027-01-01",
    "spendWithout": 0, "spendWith": 0 }
]
```

The example's payment and spend values are placeholders, not results. `annuityIndex` counts the request's `annuities` from 0. A removed one has `removed: true`, `newDate`/`newFirstPayment` null and `newPrice`/`newMonthlyPayment` 0.

## Added: `account` on each bought decision

`optimum.purchase` (when `amount > 0`) and each `optimum.arrivalPurchases[i]` gain `"account": "TaxDeferred" | "Brokerage" | "Roth"`, written only when something was bought. A plan-start purchase's `source` amounts are now all 0, as an arrival purchase's are. Its `source.funding` is still `TaxDeferred` or `AfterTax`, and `purchaseDate` is the plan start date.

## Changed meaning

- The plan the result describes holds Optimize's plan-start purchase as a planned purchase on the plan start date. The balances entered are not lowered.
- `amountsConsidered` counts Tax Deferred, Brokerage and Roth sizes separately (O4).

## Unchanged

`start`'s fields and `totalSteps` rule (now including the judge stage, R6), `progress`, `teaser`, `done`, `error`, and every field not named above.
