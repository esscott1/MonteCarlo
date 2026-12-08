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

### Planned purchases (US4)

Each annuity row may add:

```json
{ "monthlyAmount": 2400, "investment": 400000, "type": "spia", "startDate": null, "taxDeferred": false, "cola": false,
  "paidWith": "brokerage", "purchaseDate": "2034-01-01" }
```

- `paidWith`: `"owned"` (default when missing), `"taxDeferred"`, `"brokerage"`, `"roth"`, `"arrival1"`–`"arrival3"`.
- `purchaseDate`: required for a balance source. It is ignored for a money-arriving source, whose date is January 1 after that row's year.
- **400** on `annuities[i].paidWith` (unknown value, or a missing or empty money-arriving row), `annuities[i].purchaseDate` (missing, before the Retire On date, or not before the horizon's end), `annuities[i].startDate` (a planned DIA not after the purchase date, more than 2 years after it, or past the horizon) and `annuities[i].investment` (purchases from one money-arriving row costing more than its amount).
- **Echo**: `parameters.annuities[i].purchase` is `{ date, source: "TaxDeferred"|"Brokerage"|"Roth"|"MoneyArriving", arrivalIndex }`, or null for an owned annuity.
- **Each `years[]` entry** adds `annuityPurchasedEach` and `annuityPurchaseShareEach` (arrays, one per annuity) and `annuityPurchaseTax`. `FreeRunView` keeps the two lists. `annuityPurchaseTax` is tax detail, so it's held back like the other tax fields.

## `POST /api/optimal`

Removed: `newMoney`, `yearNewMoney`. Added: `moneyArrivals` with the same shape, validation and Free rule. Its stream (`start`, `progress`, `result`/`teaser`, `done`) is unchanged.
