# Contract: `window.BoughtAnnuity`, the hand-off's `boughtFrom`, and the markup hooks

## `MonteCarloSimulation.Web/wwwroot/bought-annuity.js`

It is a plain IIFE assigning `window.BoughtAnnuity`. It has no `document`, no `I18n`, no `t(` call and no visible text. It loads on `optimal.html` and `index.html` after `i18n.js` (and `quota.js`) and **before `inputs.js`**. Every function is pure and never mutates its arguments. A **Took** is `{ initialTaxableBalance, initialBrokerageBasis, initialBrokerageUnrealizedGain, initialRothBasis, initialRothUnrealizedGain }` in dollars ([data-model.md](../data-model.md)).

| Member | Signature | Behaviour |
|---|---|---|
| `FIELDS` | object | `{ initialTaxableBalance: 'fromTaxDeferred', initialBrokerageBasis: 'fromBrokerageBasis', initialBrokerageUnrealizedGain: 'fromBrokerageGain', initialRothBasis: 'fromRothBasis', initialRothUnrealizedGain: 'fromRothGain' }`: the balance fields and the decision's `source` property for each, the map `inputs.js` called `PURCHASE_FIELDS` (same keys, same order). |
| `ACCOUNTS` | array | `[{ account: 'taxDeferred', fields: ['initialTaxableBalance'] }, { account: 'brokerage', fields: ['initialBrokerageBasis', 'initialBrokerageUnrealizedGain'] }, { account: 'roth', fields: ['initialRothBasis', 'initialRothUnrealizedGain'] }]` |
| `none()` | → Took | Every field 0. |
| `took(decision)` | → Took | `none()` unless `decision?.amount > 0`. With no `decision.source`, `initialTaxableBalance = amount` and the rest 0. Otherwise each field is `decision.source[FIELDS[field]] ?? 0`. This equals today's `Inputs.purchaseTaken(decision, field)` for every field. |
| `cents(value)` | → number | `Math.round(value * 100) / 100` |
| `addBack(value, amount)` | → number | `cents((Number.isFinite(value) ? value : 0) + amount)`. `NaN` (a blank field) counts as 0. For a finite `value`, it equals `cents(value + amount)`. |
| `giveBack(balances, took)` | → balances copy | Each field in `FIELDS` with `took[field] > 0` becomes `addBack(balances[field], took[field])`. Every other property is copied as it is (a `NaN` with nothing taken stays `NaN`). |
| `total(marks)` | → Took | The sum of the `took` of every non-null mark (`{ took }`). With no marks, `none()`. |
| `forget(took, fields)` | → Took | A copy with each listed field 0. |
| `byAccount(took)` | → `[{ account, amount }]` | Each `ACCOUNTS` entry's fields summed, kept only when `amount > 0.5`, in `ACCOUNTS` order. |
| `cleanStart(request, rowMarks)` | → request copy | `rowMarks[i]` belongs to `request.annuities[i]` (`null` = the visitor's own). The copy has `annuities` with the marked entries left out and the five balances given back by `total(rowMarks)` (`giveBack`); every other property is unchanged. With no marks the result deep-equals `request`. A missing `annuities` stays missing. |
| `fromResult(optimum)` | → `[{ took }]` | First `{ took: took(optimum.purchase) }` when `optimum.purchase?.amount > 0`, then `{ took: none() }` for each of `optimum.arrivalPurchases ?? []`. That is the order `applyOptimized` adds the rows in. |
| `fromHandoff(handoff)` | → `({ took } \| null)[]` | One entry per `handoff.annuities ?? []`. With no `handoff.boughtFrom`, every entry is `null`. Otherwise an entry without `paidWith` gets `{ took }` from `boughtFrom` (each field a finite number ≥ 0, else 0), and one with `paidWith` gets `{ took: none() }`. |

`inputs.js` keeps its exports with the same behaviour: `PURCHASE_FIELDS` is `BoughtAnnuity.FIELDS`, and `purchaseTaken(decision, field)` is `BoughtAnnuity.took(decision)[field] ?? 0`.

## Hand-off (`sessionStorage['simulatorHandoff']`, version 3)

The optional property added:

```json
"boughtFrom": {
  "initialTaxableBalance": 1000000,
  "initialBrokerageBasis": 0,
  "initialBrokerageUnrealizedGain": 0,
  "initialRothBasis": 0,
  "initialRothUnrealizedGain": 0
}
```

- Written by `simulatorHandoff` as `BoughtAnnuity.took(bought)` (`bought` = the plan-start decision, or `null`, which gives all zeros).
- Read by `applySimulatorHandoff` through `BoughtAnnuity.fromHandoff(h)`. `h.annuities` has already been mapped by `ScenarioLink.mapArrivalPurchase`, which keeps the order and `paidWith`.
- No other hand-off property changes. Missing `boughtFrom` means an older hand-off: no marks.

## Requests

None change. `/api/optimal` gets the same `readRequest()` body. `/api/run/optimize` gets `BoughtAnnuity.cleanStart(runRequest(), rowMarks())`: today's fields, with fewer `annuities` and larger balances when rows are marked. `/api/run`, `/api/run/optimize-social-security` and Share scenario use the form as shown. The shared link's format (`scenario-link.js`) doesn't change.

## Markup hooks

| Page | Element | Contract |
|---|---|---|
| `optimal.html`, Annuity tab | `<button type="button" class="secondary-button span-all" id="remove-bought" data-i18n="optimal.annuity.remove" hidden>` | Right after `#annuity-status`. No `data-requires` (FR-018). `optimal.js` shows it while `purchaseShown() && !running`. |
| `optimal.html`, Annuity tab | `<p class="annuity-status span-all" id="annuity-status" tabindex="-1" hidden>` | The focus target after the tab's Remove. |
| `optimal.html`, Your Money | `#td-purchase-note`, `#brokerage-purchase-note`, `#roth-purchase-note` each hold `<span class="purchase-note-text"></span>` and `<button type="button" class="link-button purchase-note-remove" data-focus="…" data-i18n="optimal.annuity.remove">` | `data-focus` is `initialTaxableBalance`, `brokerage` or `roth`. The note keeps `id="…-purchase-note" hidden`. |
| `index.html`, `#annuity-row-template` | `<p class="annuity-optimizer-mark subgroup-hint span-all" aria-live="polite" hidden></p>` | Right after the row's `<legend class="annuity-row-head">`. `app.js` fills and shows it while the row is marked. |
| `index.html`, `optimal.html` | `<script src="bought-annuity.js"></script>` | After `i18n.js`, before `inputs.js`. |

## Page functions (for reference; not a public API)

- **`optimal.js`**: `removePurchase(from)`, `initRemovePurchase()`; `renderPurchaseNotes`, `renderBalanceNotes` and `renderCard` read `purchaseRemoved`/`running`.
- **`app.js`**:
  - marks: `optimizerMarks`, `rowMarks()`, `markRows(rows, marks)`, `releaseOptimizerMark(row)`, `renderOptimizerMark(row)`;
  - money: `giveBackToBalances(took)`, `optimizerBalancesFilled(fields)` (global, called by `gordon.js`);
  - changed: `addHandoffAnnuities(annuities)` now returns the rows it added; `applyOptimized(optimum, request, leftOut)`.
