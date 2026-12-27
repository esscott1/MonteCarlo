# Data model: Every annuity is a funded, dated purchase, and Optimize never spends its money twice

The shapes this feature adds or changes. Core's records (`Annuity`, `PlannedPurchase`, `PurchaseSource`) are unchanged (O2, FR-013).

## Requests (`MonteCarloSimulation.Web`)

### `AnnuityRequest` (each row of `annuities` on `/api/run`, `/api/run/optimize`, `/api/run/optimize-social-security`)

| Field | Before | After |
|---|---|---|
| `paidWith` | `owned` (also missing or empty), `taxDeferred`, `brokerage`, `roth` | `taxDeferred`, `brokerage`, `roth` only. Anything else, missing included, is a 400 on `annuities[i].paidWith`: "Must be Tax Deferred, Brokerage or Roth." |
| `purchaseDate` | required for a planned row | required for every row: from the plan start date to before the plan ends (400 on `annuities[i].purchaseDate`) |
| `taxDeferred` | read for an owned row | ignored: the account decides (Tax Deferred → no basis; otherwise the price is the basis), as for a planned row today |
| `startDate` (DIA) | owned: at least 2 years from today; planned: after the purchase, at most 2 years later | after the purchase and at most 2 years later (the owned rule goes) |

Every other field is unchanged. `ToAnnuities` keeps row order, so annuity `i` in the template is row `i` on the page.

## Optimizer (`MonteCarloSimulation.Optimizer`)

### `AnnuityPurchaseOptions` (changed)

Adds `PlannedRates`, an `IReadOnlyDictionary<DateOnly, double>?`: today's payout per 100,000 at the household's age on the plan start date and on each January 1 inside the plan. Ages outside 55-80 have no entry. It's null unless the template holds a planned SPIA. Every other field is unchanged.

### `AnnuityCandidate` (changed)

`AnnuityCandidate(double Amount, bool Cola, PurchaseSource Account)`, with `Funding => Account == TaxDeferred ? AnnuityFunding.TaxDeferred : AnnuityFunding.AfterTax`. Finalists are still picked one per `(Funding, Cola)` kind.

### `SetAside` (new, internal)

What the planned purchases need, by account:
- `FromBalance[TaxDeferred | Brokerage | Roth]`: from each plan-start balance;
- `FromArrival[i]`: from money-arriving row `i`.

### `PlannedChoice` (new, internal)

One choice for planned annuity `Index`: `Date`, `Price` (0 means remove) and `MonthlyPayment`. The baseline (the purchase as entered) is not a choice.

### `PlannedPurchaseChange` (new, public; in the result)

| Field | Meaning |
|---|---|
| `AnnuityIndex` | the annuity's place in the request's `annuities` (0-based) |
| `Removed` | true when Optimize took it out |
| `Account` | its `PurchaseSource` (unchanged by Optimize) |
| `OldDate`, `NewDate` | its purchase date as entered, and as changed (null when removed) |
| `OldPrice`, `NewPrice` | its price as entered, and as changed (0 when removed) |
| `OldMonthlyPayment`, `NewMonthlyPayment` | its first payment as entered, and as changed (0 when removed) |
| `OldFirstPayment`, `NewFirstPayment` | its first payment date (a SPIA's is its purchase date; a DIA's doesn't change) |
| `SpendWithout`, `SpendWith` | the plan's midpoint annual spend before and after this change |

### `AnnuityPurchaseDecision` (changed)

Adds `Account` (`PurchaseSource?`): the balance that pays. Written only when set (`JsonIgnore(WhenWritingNull)`), which is when something was bought, so a decision for no purchase serializes as before. `Source` keeps its shape. For the plan-start purchase its amounts are now all 0 (as an arrival purchase's already are): the purchase takes its price from that balance in each market, not from the balances entered.

### `SpendOptimum` (changed)

Adds `PlannedChanges` (`IReadOnlyList<PlannedPurchaseChange>?`, `JsonIgnore(WhenWritingNull)`): every planned purchase Optimize changed or removed, by annuity index. Null when it changed none, so a result without changes serializes as before. `Purchases` (Optimize's own) is unchanged.

## The page (`wwwroot`)

### `HandoffAnnuities.rows(entered, optimum, retirementDate)` (new script)

- **Input**:
  - `entered`: the request's `annuities`;
  - `optimum`: `plannedChanges`, `purchase`, `arrivalPurchases` from the result;
  - `retirementDate`: the plan start date (`yyyy-mm-dd`).
- **Output**: `{ rows, notes }`.
  - `rows` is in order: the entered rows not removed (each `kind: 'kept'` or `'changed'`, with its fields as Optimize left them), then Optimize's own purchases (`kind: 'added'`): the plan-start one with `paidWith` from its account and `purchaseDate` the plan start, then each arrival one, as today.
  - Each row carries the fields `fillAnnuityRow` reads: `investment`, `monthlyPayment`, `type`, `startDate`, `cola`, `paidWith`, `purchaseDate`, `arrival`.
  - `notes` lists `{ kind: 'changed' | 'removed' | 'added', n, account, oldDate, newDate, oldPrice, newPrice, payment }` for the note (O9). `n` is the row's number after renumbering, or the removed row's number before it.
- No row has `paidWith: 'owned'`.

### The Optimal page's hand-off (`simulatorHandoff`, version 3, changed)

Each item of `annuities` now has `paidWith` and `purchaseDate`. The plan-start purchase is `{ investment, monthlyPayment, cola, type: 'spia', paidWith, purchaseDate: retirementDate, taxDeferred }`; `saleTax` goes. The balances are as entered. When reading, an item without `paidWith` (an older hand-off) or with `owned` is dropped, with a note (O1).

### Shared links (`ScenarioLink`, version 4's format kept)

`decode` returns `droppedOwned` (a count) beside the request. Rows coded `o`, version 1 annuities and purchases from a missing money-arriving row are dropped. `encode` never writes `o`.
