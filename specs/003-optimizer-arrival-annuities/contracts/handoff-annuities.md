# Contract: hand-off annuities (`sessionStorage.simulatorHandoff`, version 3)

The Optimal page writes this hand-off, and the Scenario runner reads it once. This feature doesn't change the version. Each entry of `annuities` gains optional fields, so the list can hold:
- the annuity bought on the Retire On date (as today);
- each annuity bought with money arriving.

```jsonc
{
  "version": 3,
  // ...the other fields as today...
  "moneyArrivals": [ { "amount": 1000000, "years": 10, "kind": "afterTax" } ],   // full amounts, never lowered
  "annuities": [
    {                                   // bought on the Retire On date (as today)
      "investment": 400000,
      "monthlyPayment": 2448.0,
      "cola": false,
      "taxDeferred": true,
      "saleTax": 0
    },
    {                                   // new: bought with money arriving 1
      "investment": 600000,
      "monthlyPayment": 4410.0,
      "cola": true,
      "taxDeferred": false,             // from the arrival's kind: false for after-tax money
      "type": "spia",
      "paidWith": "arrival1",           // arrival1-arrival3, the money-arriving row (1-based)
      "purchaseDate": "2038-01-01"      // January 1 after the arrival; the runner shows it, read-only
    }
  ]
}
```

## Rules

- **Order.** The Retire On purchase comes first, then the arrival purchases in date order.
- **At most 3 entries.** The Optimizer's cap guarantees it.
- **`paidWith`.** A missing `paidWith` means an annuity already owned, as today. An `arrivalN` entry becomes a runner row whose **Paid with** is Money arriving N. Its tax-deferred box follows the money, its purchase date is shown read-only, and it pays from that date.
- **Money arriving.** The rows keep their full amounts. The runner's engine takes the planned purchase's price from the money as it arrives (#114).
- **Older hand-offs.** Version 2, and version 3 without the new fields, read exactly as today.

## The runner's own Optimize (`app.js`, `applyOptimized`)

`applyOptimized` builds the same entries from the result, with two differences:
- It **appends** them after the rows the visitor already has, instead of replacing them. The cap of 3 holds because the Optimizer counted those rows.
- The Retire On purchase still lowers the balances it was paid from (as today). Arrival purchases lower nothing.

`handoff.annuities` (the hand-off note's detail, also read by Gordon) lists every purchase. `handoff.annuity` stays the Retire On purchase for compatibility.
