# Contract: `window.HandoffAnnuities`

`wwwroot/handoff-annuities.js` has no DOM and no text, and calls no `t()`. It's loaded on `index.html` after `scenario-link.js` and before `app.js`. It's tested by `tools/handoff-annuities/handoff-annuities.test.mjs`. It isn't in the i18n test's `SCRIPTS`.

## `rows(entered, optimum, retirementDate) → { rows, notes }`

- **`entered`**: the request's `annuities` as posted. Each row: `monthlyAmount`, `investment`, `type`, `startDate`, `cola`, `paidWith`, `purchaseDate`.
- **`optimum`**: the `result` event's `optimum`. It reads `plannedChanges` (may be absent), `purchase` and `arrivalPurchases`.
- **`retirementDate`**: `yyyy-mm-dd`.

**`rows`** are in page order. Each is `{ kind, investment, monthlyPayment, type, startDate, cola, paidWith, purchaseDate, arrival }`:
1. Each entered row whose change isn't a removal:
   - `kind: 'kept'`, unchanged; or
   - `kind: 'changed'`, with the new `purchaseDate`, `investment` and `monthlyPayment`, and a SPIA's first payment following its date.
2. Optimize's plan-start purchase, when `purchase.amount > 0`: `kind: 'added'`, `type: 'spia'`, `paidWith` from `purchase.account` (`taxDeferred`/`brokerage`/`roth`), `purchaseDate: retirementDate`.
3. Each arrival purchase: `kind: 'added'`, `paidWith` from its account, its `purchaseDate`, and `arrival` (1-3).

**`notes`** come in the order the note sentences are written: changes and removals by original row number, then additions.
- `{ kind: 'changed', n, account, oldDate, newDate, oldPrice, newPrice, payment }`: `n` is the row's number after renumbering. Unchanged parts are equal, and the sentence names only the parts that differ.
- `{ kind: 'removed', n, account, oldDate }`: `n` is the row's number as entered.
- `{ kind: 'added', n, account, date, arrival }`.

**Invariants**:
- No row's `paidWith` is `owned`.
- No balance is touched (the caller doesn't lower any).
- At most 3 rows.
- With no `plannedChanges` and no purchase, `rows` equals `entered`, all `kept`.

## `fromHandoff(items) → { annuities, droppedOwned }`

Reads an Optimal-page hand-off's `annuities` (O1): an item without `paidWith`, or with `owned`, is dropped and counted; every other item is returned as is. `app.js`'s `applySimulatorHandoff` uses it and adds `runner.handoff.ownedDropped` to the note when `droppedOwned > 0`.

## Note keys (`en.json`/`es.json`)

| Key | English |
|---|---|
| `runner.handoff.changedAnnuity` | Optimize changed Annuity {n}, bought with {account}: {changes}. It now pays {payment} a month. |
| `runner.handoff.changedDate` | from {old} to {new} |
| `runner.handoff.changedPrice` | price {old} to {new} |
| `runner.handoff.removedAnnuity` | Optimize removed Annuity {n} (planned for {date} with {account}): the plan spends more without it. |
| `runner.handoff.addedAnnuity` | Optimize added Annuity {n}, bought with {account} on {date}. |
| `runner.handoff.ownedDropped` | This scenario held an annuity already owned, which the app no longer models. It was left out. |
| `runner.shared.ownedDropped` | (same sentence, for a shared link) |

`runner.handoff.saleTax` goes. `runner.handoff.arrivalAnnuity` and `runner.handoff.futureRate` stay. The arrival sentence stays as today for an arrival purchase; `addedAnnuity` is used for the plan-start purchase.
