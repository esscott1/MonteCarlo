# Data Model: Money arriving later, and several owned annuities

## Core (`MonteCarloSimulation.Core`)

### MoneyArrival (new, public `sealed record`)

| Field | Type | Meaning |
|---|---|---|
| `Amount` | double | Nominal dollars, 0 or more |
| `Year` | int | Model-year index (0 = the retirement's calendar year). It arrives at the end of that model year. |
| `Kind` | `MoneyKind` | `AfterTax` goes to Brokerage, balance and basis. `TaxDeferred` goes to Tax Deferred, with no basis. |

- `static int LastYear(DateOnly retirementDate, int years)` is the highest valid `Year`. It equals `RetirementTimeline.Build(...).Count − 1`.
- Core does no validation; the Web validates (below).

### MoneyKind (new, public enum)

`AfterTax`, `TaxDeferred`

### SimulationParameters (changed)

| Removed | Added |
|---|---|
| `double NewMoney`, `int YearNewMoney` | `IReadOnlyList<MoneyArrival> MoneyArrivals { get; set; } = []` |
| `Annuity? Annuity` | `IReadOnlyList<Annuity> Annuities { get; set; } = []` |

`Annuity` itself is unchanged: `MonthlyPayment`, `FirstPayment`, `Basis`, `AnnualIncrease`, and the constants.

### RetirementYear (internal, changed)

| Field | Change |
|---|---|
| `AnnuityPayments` | The most payments any one annuity makes that year (reporting only) |
| `AnnuityIncome`, `AnnuityTaxable` | Sums over every annuity |
| `AnnuityIncomeEach` (new) | `double[]`, one entry per annuity in list order; the same array instance each run |
| `ArrivalAfterTax`, `ArrivalTaxDeferred` (new) | That year's arrivals, summed by kind |

### Accounts (internal, changed)

- `DepositTaxable(double amount)` (new): `Taxable += amount`. Basis is untouched.

### RunYearDetail (public record, changed; serialized camelCase by `/api/run`)

| Field | Type | Meaning |
|---|---|---|
| `MoneyArrivedAfterTax` (new) | double | After-tax arrivals deposited at the end of this year |
| `MoneyArrivedTaxDeferred` (new) | double | Tax Deferred arrivals deposited at the end of this year |
| `AnnuityIncomeEach` (new) | `IReadOnlyList<double>` | Each annuity's gross income this year, in list order |
| `AnnuityIncome`, `AnnuityTaxableIncome`, `AnnuityTax` | (same) | Now sums over every annuity |
| `AnnuityPayments` | (same) | The most payments any one annuity makes this year |

## Web (`MonteCarloSimulation.Web`)

### MoneyArrivalRequest (new)

| Field | JSON | Validation (error key `moneyArrivals[i].<field>`) |
|---|---|---|
| `Amount` | `amount` | ≥ 0 |
| `Years` | `years` | 0 ≤ years ≤ `MoneyArrival.LastYear(retirementDate, years)` |
| `Kind` | `kind` | `"afterTax"` or `"taxDeferred"` |

### AnnuityRequest (new; today's flat `annuity*` fields as one row)

| Field | JSON | Validation (error key `annuities[i].<field>`) |
|---|---|---|
| `MonthlyAmount` | `monthlyAmount` | > 0 |
| `Investment` | `investment` | ≥ 0 |
| `Type` | `type` | `"spia"` or `"dia"` |
| `StartDate` | `startDate` | DIA only: on or after `EarliestDiaStart(today)` |
| `TaxDeferred` | `taxDeferred` | — |
| `Cola` | `cola` | — |

`ToAnnuity(retirementDate)` maps a row as `RunRequest.ToAnnuity` does today.

### RunRequest / OptimalRequest (changed)

- **Removed**: `newMoney`, `yearNewMoney`, and from `RunRequest` also `includeAnnuity` and the flat `annuity*` fields.
- **Added**: `moneyArrivals: MoneyArrivalRequest[]` (0–3; more is a 400 on `moneyArrivals`). `RunRequest` also gets `annuities: AnnuityRequest[]` (0–3; more is a 400 on `annuities`).
- `IPlanInputs` exposes the arrivals in place of `NewMoney`.

### Free tier (`FreeTier`)

| Rule | Error key |
|---|---|
| An arrival with `amount != 0` without `inheritance` | `moneyArrivals[i].amount` |
| Any annuity without `annuity` | `annuities` |
| An annuity with `cola` without `annuity-cola` | `annuities[i].cola` |

## Relationships and lifecycle

- A scenario has 0–3 arrivals and 0–3 owned annuities. They are independent of each other and of the balances.
- **Arrivals** are fixed events. Each is deposited once, at the end of its model year.
- **Annuities** pay monthly from their first payment to the end of the horizon, nominal, and rise by `AnnualIncrease` each January after their first payment's year.
- **The Optimizer** never adds to `MoneyArrivals`. It may set `Annuities` to one bought SPIA when the template has none, as today.
