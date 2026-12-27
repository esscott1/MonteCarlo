# Data model: keep or replace a planned purchase

## Optimizer

- **`SetAside` (internal)**: the result of going through the planned purchases by date.
  - `Free`: a copy of the template with each planned price off its account. Money arriving into that account before the purchase date counts first (Q1).
  - `FromArrival[i]`: what's taken from money-arriving row `i`.
- **`ReplacedPurchase` (public, in the result)**: one per planned purchase Optimize replaced.

  | Field | Meaning |
  |---|---|
  | `AnnuityIndex` | its place in the request's `annuities` (0-based) |
  | `SpendIfKept` | the midpoint annual spend of the plan that keeps it |
  | `SpendIfReplaced` | the midpoint annual spend of the plan without it, with Optimize's purchases |

- **`SpendOptimum.ReplacedPurchases`**: `IReadOnlyList<ReplacedPurchase>?`, `JsonIgnore(WhenWritingNull)`, null when none was replaced. The plan the optimum describes doesn't hold the replaced purchases. Its `Purchase`/`ArrivalPurchases` are what Optimize bought.

## Page

- **`HandoffAnnuities.kept(entered, optimum)`** (new `wwwroot/handoff-annuities.js`; no DOM, no `t()`). It returns `{ keep, replaced }`:
  - `keep`: the indexes of the entered rows to keep, in order;
  - `replaced`: one `{ n, price, date, account }` per removed row, with `n` its row number as entered.

  With no `replacedPurchases`, `keep` is every index and `replaced` is empty.
