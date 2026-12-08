# Contract: Optimal page → Scenario runner hand-off, version 3

The hand-off is stored in `sessionStorage` under `simulatorHandoff` and read and deleted once by `app.js`.

```json
{
  "version": 3,
  "moneyArrivals": [ { "amount": 1000000, "years": 10, "kind": "afterTax" } ],
  "annuities": [ { "investment": 600000, "monthlyPayment": 3400, "cola": true, "taxDeferred": true, "saleTax": 0 } ]
}
```

- **Every other field is version 2's, unchanged**: `recommendedAge`, `iterations`, `withdrawalMonthly`, the Social Security date and amount, `years`, `birthdate`, `retirementDate`, the five balances (already lowered by any purchase), `annualStandardDeduction`, `filingStatus`, `enableRothConversions`, `assetMix`.
- **`annuities`** holds 0 or 1 entries: the SPIA the Optimizer bought on the Retire On date, in today's `annuity` shape. The runner fills one annuity row from it. That row is a SPIA, tax-deferred unless `taxDeferred` is false, with the COLA when `cola` is set.
- **Version 2** is still accepted:
  - `newMoney`/`yearNewMoney` become one after-tax arrival when `newMoney` isn't 0;
  - `annuity` becomes a one-item list, or `[]` when null.
- **The runner's Optimize button** (`applyOptimized`) fills the rows the same way from the streamed decision.
