# Contract: `window.HandoffAnnuities`

**File**: `MonteCarloSimulation.Web/wwwroot/handoff-annuities.js`. It is loaded on the Scenario runner after `run-sort.js` and before `app.js`. It has no DOM and no text: no `document`, no `I18n`, no `t(`.

## `rows(entered, optimum)`

### Input

- `entered`: the request's `annuities` array as `annuityRequest()` built it. Each item has `{ monthlyAmount, investment, type, startDate, taxDeferred, cola, paidWith, purchaseDate }`.
- `optimum`: the `result` event's `optimum`.

### Output

```js
{
  updates: [ { index, purchaseDate, monthlyPayment, investment } ],
  added:   [ { investment, monthlyPayment, cola, taxDeferred, saleTax?, type?, paidWith?, purchaseDate?, arrival? } ]
}
```

**`updates`**: one entry per `optimum.movedPurchases` entry, in its order.
- `index` is `annuityIndex`.
- `purchaseDate` is `to`.
- `monthlyPayment` and `investment` are the move's `monthlyPayment` and `price`.

**`added`**: Optimize's own purchases, as `applyOptimized` builds them today.
- First comes the plan-start purchase (when `purchase.amount > 0`). It has no `paidWith`, so it is Already owned, with the balances lowered by the page.
- Then each `arrivalPurchases` entry: `paidWith` is `brokerage` or `taxDeferred`, with `purchaseDate` and `arrival`.

### Guarantees (pinned by `tools/handoff-annuities/handoff-annuities.test.mjs`)

- An entered row whose `paidWith` is `taxDeferred`, `brokerage` or `roth` is never the target of anything that makes it owned. `updates` never carries `paidWith`.
- Without `movedPurchases`, `updates` is empty, and `added` is exactly what `applyOptimized` adds today.
- The output is plain data. `app.js` applies `updates` to the existing rows (purchase date, Return (monthly $), investment) and passes `added` to `addHandoffAnnuities`.
