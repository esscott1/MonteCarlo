# Data model: removing the Optimizer's annuity

All of this is page state for the open tab, in plain objects. Nothing is stored on the server or sent in a request, apart from the hand-off's `boughtFrom` in sessionStorage.

## Took

What one purchase took from each balance field, in dollars:

```text
{ initialTaxableBalance, initialBrokerageBasis, initialBrokerageUnrealizedGain, initialRothBasis, initialRothUnrealizedGain }
```

- **Source**: an Optimizer decision (`optimum.purchase`, an `AnnuityPurchaseDecision`) through `BoughtAnnuity.took(decision)`:
  - each field reads `decision.source[FIELDS[field]] ?? 0` (`fromTaxDeferred`, `fromBrokerageBasis`, `fromBrokerageGain`, `fromRothBasis`, `fromRothGain`);
  - every field is 0 without a purchase (`amount` missing or ≤ 0);
  - with no `source`, the whole `amount` comes from `initialTaxableBalance`.
- Brokerage's two amounts already include the sale's estimated tax (`brokerageSaleTax`), so the tax is never added separately.
- A purchase after money arrives takes nothing: `none()`, every field 0.
- **Rules**:
  - Amounts are ≥ 0.
  - Giving back adds each positive amount to the field as it stands (a blank or non-number counting as 0) and rounds to the cent (`addBack`).
  - A field with nothing taken is left as it is.

## The Optimal page's purchase state (`optimal.js`)

| Variable | Meaning | Set by | Cleared by |
|---|---|---|---|
| `bought` | `{ decision, full, arrivals }`: the purchase the inputs show (today's) | `applyPurchase` with a purchase | `applyPurchase` without one; **Remove** (sets `null`) |
| `purchaseRemoved` (new) | the visitor removed the last result's purchase | **Remove** | `applyPurchase` (each result or teaser) |
| `running` (new) | Find optimal is working | the submit handler's start | its `finally` |

States:

1. **No result**: `bought` null, `purchaseRemoved` false. The Annuity tab says "Nothing considered yet" (or that purchases are off), and Remove is hidden.
2. **Purchase shown**: `purchaseShown()` (a plan-start purchase with `amount > 0`, or at least one purchase after money arrives) and not running. The balances are lowered with notes, each note having its edit sentence and a Remove link. The tab shows what was bought, and Remove is shown.
3. **Removed**: `bought` null, `purchaseRemoved` true. The balances are full and the notes are gone. The tab shows the "removed" status line, and its fields read 0 with COLA unticked and the tax-deferred box at its default. The card, while a result is shown, has its "still includes it" line.
4. **Running**: Remove is hidden in every state. A result moves to state 2, or to 1 when nothing was bought. Errors or a stop keep the earlier state, 2 or 3.

Transitions: state 2 goes to 3 on Remove. Any state goes to 4 on Find optimal. State 4 goes to 1 or 2 on a result, or back to the earlier state on errors or a stop.

`readRequest` is unchanged: each balance is `cents(parseNumber(field) + taken(field))`, where `taken` reads `bought`. In state 3 it adds 0.

## A runner mark (`app.js`)

```text
optimizerMarks: WeakMap<HTMLFieldSetElement (a .annuity-row), { took: Took }>
```

- **Created** by:
  - `markRows(rows, BoughtAnnuity.fromResult(optimum))` after Optimize;
  - `markRows(rows, BoughtAnnuity.fromHandoff(h))` after a hand-off that has `boughtFrom`.

  The plan-start purchase's mark holds what it took. Each purchase after money arrives holds `none()`.
- **Shown**: `.annuity-optimizer-mark` reads "Added by the Optimizer.", plus "Remove gives back {amounts}." when `byAccount(took)` isn't empty.
- **Ends** (deleted, nothing given back):
  - the visitor edits the row (a trusted `input`/`change` in it, or Use this rate);
  - `clearAnnuities` (a hand-off or shared link replacing the form; the element goes).
- **Gives back, then ends**:
  - the row's Remove (`giveBack` of its `took`);
  - losing `annuity` (`giveBack` of every mark's total, then the rows go).
- **Narrowed**: Gordon fills a balance, so `took = forget(took, fields)`. The mark stays.
- **Replaced**: an Optimize result removes the rows left out of its request and marks the rows it adds.
- **Not saved**: a reload starts with no marks, and a shared link's rows open unmarked (FR-013).

`rowMarks()` is `annuityRows().map((row) => optimizerMarks.get(row) ?? null)`, aligned with `annuityRequest().annuities`.

## The hand-off addition (`simulatorHandoff`, version 3)

```text
boughtFrom?: Took   // what each balance gave for the plan-start purchase; all 0 when there was none
```

- Always written by `optimal.js` from this feature on, and optional for the reader.
- Missing (an older hand-off): every row opens unmarked, as today (US5.3).
- Present: the `annuities` entry without `paidWith` (the plan-start purchase) is marked with `boughtFrom`, and every entry with `paidWith` (a purchase after money arrives) with `none()`.
- The hand-off's balances stay what's left after the purchase, as today. `boughtFrom` only says what Remove gives back.
