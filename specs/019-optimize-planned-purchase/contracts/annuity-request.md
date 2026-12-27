# Contract: annuities on the Scenario runner's endpoints

Applies to `POST /api/run`, `POST /api/run/optimize` and `POST /api/run/optimize-social-security`. Validation runs as today: a 400 first, then `FreeTier.LockedInputs`/`LockedAnnuity` (unchanged) and the rest.

## Accepted row

```json
{ "monthlyAmount": 2600, "investment": 400000, "type": "spia", "paidWith": "taxDeferred",
  "purchaseDate": "2030-01-01", "cola": false }
```

- `paidWith`: `taxDeferred`, `brokerage` or `roth`.
- `purchaseDate`: on or after `retirementDate` and before `retirementDate + years`.
- `investment` is positive.
- A DIA's `startDate` is after `purchaseDate` and no more than 2 years after it, before the plan ends.
- A COLA bought with Tax Deferred money doesn't start paying before 59½ (unchanged).

## Refused (400, `application/problem+json`, field errors)

| Request | Key | Message (English; Spanish through `server.*`) |
|---|---|---|
| `paidWith` missing, empty, `owned` or anything else | `annuities[i].paidWith` | Must be Tax Deferred, Brokerage or Roth. (`server.annuityPaidWith`, reworded) |
| `purchaseDate` missing or out of range | `annuities[i].purchaseDate` | The purchase date must be on or after the plan start date and before the plan ends. (`server.annuityPurchaseDate`, unchanged) |
| `investment` 0 or less | `annuities[i].investment` | A planned purchase's investment amount must be positive. (`server.annuityPurchaseInvestment`, unchanged) |

`server.annuityStart` (the owned DIA's 2-years-from-today rule) and `server.annuityInvestment` (an owned row's non-negative investment) are no longer produced. Their keys are removed from `en.json` and `es.json`.

## Echo

`/api/run` echoes `parameters.annuities` as today. Every annuity now has a `purchase` (`date`, `source`, `price`).
