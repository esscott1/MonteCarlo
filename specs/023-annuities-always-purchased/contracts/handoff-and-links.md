# Contract: the hand-off, the runner's Optimize fill and shared links

## simulatorHandoff (sessionStorage, Optimal page → Scenario runner)

`version: 3` stays. What changes:

- The request's balances are the balances entered on the Optimal page. The runner doesn't lower them.
- `annuities[0]`, the plan-start purchase when there is one:

```json
{
  "investment": 1000000, "monthlyPayment": 6314, "cola": false, "type": "spia",
  "paidWith": "taxDeferred", "purchaseDate": "2026-07-01"
}
```

  `paidWith` is `taxDeferred` or `afterTax` (from the decision's `funding`). `purchaseDate` is the plan start date. `taxDeferred` and `saleTax` are no longer sent.
- Purchases after money arrives keep `arrival` (1-3) and `purchaseDate`. Their `paidWith` is `taxDeferred` or `afterTax`.
- Older hand-offs aren't converted (the app isn't released; a hand-off is read once, right after it's written).

## The runner's Optimize (`/api/run/optimize` → the form)

- Balance fields are left as they are.
- Each purchase in the result is added as a row: the plan-start one Paid with `taxDeferred`/`afterTax` on the plan start date, arrival ones on their dates.
- Each planned row that `replacedPurchases` names is removed first (unchanged, #151). That now covers any row, since every row is a purchase.

## Shared links (`index.html#s=4.<base64url>`)

Version 4 keeps its field order. In `ANNUITY_FIELDS`, `paidWith` is written as:

| Letter | Meaning | Written by new links |
|---|---|---|
| `t` | Tax Deferred | yes |
| `a` | After-tax (Brokerage, then Roth) | yes |
| `b`, `r` | old Brokerage / Roth | no; read as `a` |
| `o`, `1`-`3` | old Already owned / money-arriving row | no; that annuity is dropped |

Every annuity a link writes has its `purchaseDate`. Versions 1 to 3 decode as before, but any annuity they hold that would be Already owned is dropped. `featuresNeeded` is unchanged.
