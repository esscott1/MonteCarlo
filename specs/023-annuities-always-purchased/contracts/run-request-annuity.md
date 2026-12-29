# Contract: the annuities in a run request

Applies to `POST /api/run`, `POST /api/run/optimize` and `POST /api/run/optimize-social-security` (the `annuities` array of `RunRequest`). Annuities need the `annuity` feature (Plus); a COLA needs `annuity-cola`. Those checks are unchanged (`FreeTier.LockedAnnuity`, 403).

## Request: one annuity

```json
{
  "monthlyAmount": 6314,
  "investment": 1000000,
  "type": "spia",
  "startDate": null,
  "cola": false,
  "paidWith": "taxDeferred",
  "purchaseDate": "2026-07-01"
}
```

| Field | Type | Rule |
|---|---|---|
| `monthlyAmount` | number | > 0 (with a COLA, the first year's payment) |
| `investment` | number | > 0 |
| `type` | `"spia"` or `"dia"` | required |
| `startDate` | date or null | a DIA only: after `purchaseDate`, no more than 2 years after it, before the plan ends |
| `cola` | bool | with `taxDeferred` money, its first payment (a SPIA's purchase date, a DIA's start date) must be on or after 59½ |
| `paidWith` | `"taxDeferred"` or `"afterTax"` | **required**. `afterTax` pays from Brokerage first, then Roth |
| `purchaseDate` | date | **required**: from the plan start date to the day before the plan ends |

**Removed**: `taxDeferred` (bool), now ignored if sent. The `paidWith` values `owned`, `brokerage`, `roth` and `arrival1`-`arrival3` are refused.

## Errors (400, validation problem)

| Key | Message (English; the page translates through `server.*`) |
|---|---|
| `annuities[i].paidWith` | Must be Tax Deferred or After-tax. |
| `annuities[i].purchaseDate` | The purchase date must be on or after the plan start date and before the plan ends. |
| `annuities[i].investment` | A planned purchase's investment amount must be positive. |
| `annuities[i].startDate` | A planned DIA's payments must start after its purchase date, no more than 2 years after it, and before the plan ends. |
| `annuities[i].cola` | (unchanged text) |

## Response

Unchanged shape. Each year gains `annuityPurchaseFromRoth` (number): the part of the year's After-tax purchases that Roth paid. The echoed `parameters.annuities[i].purchase.source` is `"TaxDeferred"` or `"AfterTax"`.
