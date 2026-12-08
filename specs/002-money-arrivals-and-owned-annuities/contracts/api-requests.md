# Contract: request and response changes

All JSON is camelCase. Removed fields are no longer read. A request that still sends them simply has no arrivals or annuities.

## `POST /api/run` (and `/api/run/optimize`, `/api/run/optimize-social-security`, which take the same body)

Removed: `newMoney`, `yearNewMoney`, `includeAnnuity`, `annuityMonthlyAmount`, `annuityInvestment`, `annuityType`, `annuityStartDate`, `annuityTaxDeferred`, `annuityCola`.

Added:

```json
{
  "moneyArrivals": [
    { "amount": 1000000, "years": 10, "kind": "afterTax" },
    { "amount": 300000, "years": 3, "kind": "taxDeferred" }
  ],
  "annuities": [
    { "monthlyAmount": 1500, "investment": 300000, "type": "spia", "startDate": null, "taxDeferred": true, "cola": false },
    { "monthlyAmount": 2200, "investment": 250000, "type": "dia", "startDate": "2036-03-01", "taxDeferred": false, "cola": true }
  ]
}
```

- **Defaults**: both lists default to empty when missing.
- **400 validation problem**, with keys as listed in [data-model.md](../data-model.md):
  - more than 3 entries in either list;
  - `amount < 0`;
  - `years < 0` or `years > MoneyArrival.LastYear(retirementDate, years)`;
  - an unknown `kind`;
  - each annuity checked by today's rules.
- **403 for a Free visitor** (after validation, as today):
  - `moneyArrivals[i].amount`: an arrival with a non-zero amount;
  - `annuities`: any annuity;
  - `annuities[i].cola`: a COLA.
- **Response**:
  - `parameters` echoes `moneyArrivals` (`{ amount, year, kind: "AfterTax"|"TaxDeferred" }`) and `annuities` (`{ monthlyPayment, firstPayment, basis, annualIncrease }`) in place of `newMoney`/`yearNewMoney`/`annuity`.
  - Each `years[]` entry adds `moneyArrivedAfterTax`, `moneyArrivedTaxDeferred` and `annuityIncomeEach` (an array, one per annuity).
  - The Free view (`FreeRunView`) keeps these fields; they aren't tax detail.
- **`/api/run/optimize`** weighs no annuity purchase when `annuities` isn't empty, as it does today for `includeAnnuity`.

## `POST /api/optimal`

Removed: `newMoney`, `yearNewMoney`. Added: `moneyArrivals` with the same shape, validation and Free rule. Its stream (`start`, `progress`, `result`/`teaser`, `done`) is unchanged.
