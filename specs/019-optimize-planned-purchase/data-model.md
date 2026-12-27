# Data Model: Optimize never spends money a planned annuity purchase will use

No storage. These are the in-memory shapes the Optimizer and the page use.

## Planned purchase (existing, unchanged)

An `Annuity` whose `Purchase` is a `PlannedPurchase(Date, Source, Price)`, with `Source` one of `TaxDeferred`, `Brokerage` or `Roth`. It comes from a runner row whose Paid with is a balance. Its index in `SimulationParameters.Annuities` is its row's index on the page.

**Rule**: it is never turned into an owned annuity: `Purchase` is never removed (FR-008).

## Set-aside (new, internal to the Optimizer)

`AnnuityPurchase.SetAside(template)` gives, per account:

| Field | Meaning |
|---|---|
| `FromBalance` | Taken off the plan-start balance (Tax Deferred, Brokerage, Roth) |
| `FromArrival[i]` | Taken off money-arriving row *i* (Tax Deferred or Brokerage only) |

**How it's filled**: planned purchases are taken in date order, then list order. Each draws from the money arriving into its account with `PurchaseDate ≤ Date`, latest first, up to what each has left, then from the plan-start balance, up to that balance.

**Rules**:
- All zero when there are no planned purchases.
- Never more than the money there.
- Growth, withdrawals and conversions aren't predicted.

## Free view (new, internal)

`AnnuityPurchase.FreeView(template)` is a copy of the template with `FromBalance` removed:

| Account | How `FromBalance` comes off |
|---|---|
| Tax Deferred | off `InitialTaxableBalance` |
| Brokerage | off basis and gain in proportion |
| Roth | off gains first when the planned date is at or after 59½, else off basis first |

`Amounts`, `AfterTaxAmounts` and `Source` read it. `Apply` changes the real template.

## Arrival opportunity (existing record, changed rule)

`ArrivalOpportunity.Available` = the row's amount − `FromArrival[row]`. The row gives no opportunity when that is under one step.

## Moved purchase (new)

`AnnuityPurchase.Move(template, options, index)` returns a template where annuity `index`:

| Field | After the move |
|---|---|
| `Purchase.Date` | `RetirementDate` |
| `FirstPayment` | `RetirementDate` (only SPIAs move) |
| `Purchase.Price` | `min(Price, what its account can pay on the plan start date)` |
| `MonthlyPayment` | `MonthlyPayment(options.MonthlyPer100k, price, cola)` |
| `Basis` | 0 for Tax Deferred, else the new price |
| `Purchase.Source`, `AnnualIncrease` | unchanged |

**Movable** (`MovableAnnuities`) when all of these hold:
- `Purchase.Date > RetirementDate`;
- `options.MonthlyPer100k > 0`;
- for a Tax Deferred COLA purchase, `ColaAllowedFromTaxDeferred(Birthdate, RetirementDate)`;
- it is a SPIA: `FirstPayment == Purchase.Date`. A planned DIA is never movable (the owner's gate 3 decision).

## PlannedPurchaseMove (new public record, in OptimizationModels.cs)

| Field | Type | Meaning |
|---|---|---|
| `AnnuityIndex` | int | The annuity's index: its row on the runner (0-based) |
| `From` | DateOnly | The planned date as entered |
| `To` | DateOnly | The plan start date |
| `Price` | double | The price it's bought at (the entered price, or less if the account can't pay it) |
| `MonthlyPayment` | double | The first payment after the move |
| `MonthlyPer100k` | double | The rate used |
| `RateAsOf` | string | The rate's as-of date |
| `AnnualIncrease` | double | 0.02 with the COLA, else 0 |
| `Funding` | PurchaseSource | Which account pays: TaxDeferred, Brokerage, Roth |
| `SpendBefore` / `SpendAfter` | double | The midpoint annual spend before and after the move |

`SpendOptimum.MovedPurchases`: `IReadOnlyList<PlannedPurchaseMove>?`. It is null when nothing moved and then not written to JSON.

**Relationship**: `SpendOptimum.Purchase.SpendWithout` is the plan after moves.

## Hand-back rows (new, page)

`HandoffAnnuities.rows(entered, optimum)` returns `{ updates, added }`:

- **`updates`**: one per `optimum.movedPurchases` entry: `{ index, purchaseDate, monthlyPayment, investment }`. The row's Paid with, type and COLA stay as entered.
- **`added`**: Optimize's own purchases.
  - The plan-start purchase has no `paidWith` (Already owned, balances lowered).
  - Purchases after money arrives have `paidWith` `brokerage` or `taxDeferred`, plus `purchaseDate` and `arrival`.

**Rule**: no entered row whose `paidWith` is a balance comes back with `paidWith` missing or `owned`.
