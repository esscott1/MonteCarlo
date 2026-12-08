# Data Model: The Optimizer buys annuities with money that arrives later

These are changes to existing types. Nothing is stored.

## Core

### `MoneyArrival` (record, existing)

| Member | Change | Meaning |
|---|---|---|
| `PurchaseDate(DateOnly retirementDate)` | **new** | January 1 after the arrival's model year: `new DateOnly(retirementDate.Year + Year + 1, 1, 1)`. This is the first day the money can buy an annuity. The Web's `AnnuityRequest.ArrivalPurchaseDate` calls it. |

## Optimizer

### `AnnuityPurchaseOptions` (record, existing)

| Field | Change | Meaning / rule |
|---|---|---|
| `MonthlyPer100k`, `RateAsOf`, `Step`, `ConsiderCola`, `ConsiderAfterTax` | unchanged | The Retire On purchase, as today. |
| `ArrivalRates` | **new**, `IReadOnlyList<double?>?`, default null | The payout per $100,000 at the household's age on each arrival's purchase date. Indexed like `Template.MoneyArrivals`. A null list, a missing index, a null entry or a value ≤ 0 means no purchase from that arrival. |

### `ArrivalOpportunity` (record, **new**, Optimizer-internal or public for tests)

| Field | Type | Rule |
|---|---|---|
| `ArrivalIndex` | int | Index in `Template.MoneyArrivals`. |
| `Date` | DateOnly | `MoneyArrival.PurchaseDate(RetirementDate)`. Must be before `RetirementDate.AddYears(Years)`. |
| `MonthlyPer100k` | double | `ArrivalRates[ArrivalIndex]`. Must be > 0. |
| `Available` | double | `Amount` less the prices of the template's planned purchases from this arrival. There must be at least one `Step`. |
| `Funding` | `AnnuityFunding` | `TaxDeferred` for a `MoneyKind.TaxDeferred` arrival, else `AfterTax`. |

Opportunities are ordered by `Date`, then `ArrivalIndex`.

### `AnnuityPurchase` (static, existing)

| Member | Change |
|---|---|
| `MaxAnnuities = 3` | **New.** The most annuities a plan holds (the runner's row limit). |
| `Amounts`, `AfterTaxAmounts`, `Steps` | Return none when the template holds `MaxAnnuities` (was: any annuity). |
| `Apply(...)` | Appends the bought annuity to `template.Annuities` (was: replaced the list). |
| `ArrivalOpportunities(template, options)` | **New.** The rule above. |
| `ArrivalCandidates(opportunity, options)` | **New.** Each `Step` up to `Available`, level, then with the COLA when `ConsiderCola`. Every candidate's `Funding` is the opportunity's. |
| `ApplyArrival(template, opportunity, amount, cola)` | **New.** A copy of the template with one appended `Annuity`, described below. `MoneyArrivals` is unchanged. |
| `ArrivalMonthlyPayment(rate, amount, cola)` | **New**, or `MonthlyPayment` generalized to take a rate. `Math.Round(rate × (cola ? 0.9 : 1) × amount / 100_000, 2)`. |

The annuity `ApplyArrival` appends:

| Field | Value |
|---|---|
| `MonthlyPayment` | `ArrivalMonthlyPayment(rate, amount, cola)` |
| `FirstPayment` | the opportunity's `Date` |
| `Basis` | 0 for `TaxDeferred` money, else the amount |
| `AnnualIncrease` | `Annuity.ColaIncrease` with the COLA, else 0 |
| `Purchase` | `new PlannedPurchase(Date, PurchaseSource.MoneyArriving, amount, ArrivalIndex)` |

### `AnnuityPurchaseDecision` (record, existing)

| Field | Change | Meaning |
|---|---|---|
| existing fields | unchanged | `MonthlyPer100k` is the rate used: for an arrival purchase, the rate at its date. `AmountsConsidered` counts the stage's own candidates. `SpendWithout`/`SpendWith` and `MoneyLeftWithout`/`MoneyLeftWith` are the plan before and after this stage. |
| `PurchaseDate` | **new**, `DateOnly?` | The Retire On date for the Retire On decision, the opportunity's date for an arrival purchase. |
| `ArrivalIndex` | **new**, `int?` | Null for the Retire On decision, else the arrival's index. |
| `Source` | meaning extended | For an arrival purchase, `new AnnuitySource(funding, 0, 0, 0, 0, 0, 0)`: nothing is taken from the balances, but the funding says pre-tax or after-tax. |

### `SpendOptimum` (record, existing)

| Field | Change | Meaning |
|---|---|---|
| `Purchase` | unchanged | The Retire On stage's decision, or null when it wasn't weighed. |
| `ArrivalPurchases` | **new**, `IReadOnlyList<AnnuityPurchaseDecision>`, default empty | The kept arrival purchases, in date order. |
| `Purchases` | **new**, derived get-only and serialized | `Purchase` when its `Amount` > 0, then `ArrivalPurchases`. Empty means nothing was bought (FR-008). |

### `SpendingOptimizer` (static, existing)

| Member | Change |
|---|---|
| `TotalSteps(inputs)` | Today's count, plus, for each `ArrivalOpportunities` entry with candidates, `1 + 9 × (ConsiderCola ? 2 : 1)`. There are no arrival opportunities when the template already holds `MaxAnnuities` annuities. |
| `Optimize(...)` | Runs the arrival stages after the Retire On stage, as in plan.md. A stage skipped at run time by the cap reports its steps as done at once. |

## Web (request side, unchanged shape)

- `OptimalRequest` and `RunRequest` already carry `moneyArrivals` (#114). No request field is added.
- `OptimalRequest.PurchaseOptionsAt(figures, ageAtRetirement, female, cola, afterTax, birthdate, retirementDate, arrivals)` gains the last three. `ArrivalRates[i] = figures.Model.MonthlyPer100k(age on arrival i's purchase date, sex)?.Monthly`. The age is `(date − birthdate) days / 365.25`, the same rule as `AgeAtRetirement`.
- `OptimizerPurchases.ForAsync` gains the birthdate, retirement date and arrivals. It passes arrivals only when `access.Can(Features.Annuity)`.

## State on the pages

### Optimal page (`optimal.js`)

| State | Change |
|---|---|
| `bought` | Gains `arrivals`: the result's `arrivalPurchases`. |
| `arrivalTaken(i)` | New: the amount its purchase took from arrival row *i*. |
| `readRequest` | Adds `arrivalTaken(i)` back to `moneyArrivals[i].amount`. |
| `arrivals:change` | When the row count changes, the `arrivals` add-backs are cleared. |

### Hand-off (`sessionStorage.simulatorHandoff`, version 3)

The entries of `annuities` gain optional fields: see [contracts/handoff-annuities.md](contracts/handoff-annuities.md).
