# Data Model: Money arriving later, several annuities, and planned annuity purchases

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

`Annuity` keeps `MonthlyPayment`, `FirstPayment`, `Basis`, `AnnualIncrease` and the constants, and (US4) gains `PlannedPurchase? Purchase` (null = already owned, as today).

### PlannedPurchase (new, US4, public `sealed record`)

| Field | Type | Meaning |
|---|---|---|
| `Date` | `DateOnly` | The purchase date: when the price leaves the source |
| `Source` | `PurchaseSource` | `TaxDeferred`, `Brokerage`, `Roth` or `MoneyArriving` |
| `ArrivalIndex` | int | For `MoneyArriving`, the index into `MoneyArrivals`; otherwise -1 |

- **Price** = the annuity's investment. For a planned annuity, `Basis` is set from the source (0 for Tax Deferred money, the price otherwise), not from the page's tax-deferred box.
- **First payment**: a SPIA pays from `Date`; a DIA from its own date, after `Date` and at most 2 years later (the Web validates).
- **A money-arriving purchase** has `Date` = January 1 after the arrival's model year (the Web sets it).

### PurchaseSource (new, US4, public enum)

`TaxDeferred`, `Brokerage`, `Roth`, `MoneyArriving`

### RetirementYear (internal, changed)

| Field | Change |
|---|---|
| `AnnuityPayments` | The most payments any one annuity makes that year (reporting only) |
| `AnnuityIncome`, `AnnuityTaxable` | Sums over every annuity |
| `AnnuityIncomeEach` (new) | `double[]`, one entry per annuity in list order; the same array instance each run |
| `ArrivalAfterTax`, `ArrivalTaxDeferred` (new) | That year's arrivals, summed by kind; (US4) less what money-arriving purchases took from them |
| `PlannedIncome`, `PlannedTaxable` (new, US4) | Per annuity, the year's full-price income and taxable part of each balance-funded planned annuity (0 for the others); a run scales them by its purchase share |
| `Purchases` (new, US4) | The balance-funded purchases dated in this model year, in row order: annuity index, source, price, and `FractionAfter` (the part of the calendar year from the purchase date to the model year's end). Empty in almost every year |

### PurchaseYear (new, US4, internal)

One year's balance-funded purchases in one run: the price taken from each source, the share bought (1 when in full), the gains the Brokerage sale realized, and the gains-tax sale. The run keeps each annuity's share (0 until bought) for its remaining years; that small array is allocated only for parameters with a balance-funded purchase.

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
| `AnnuityPurchasedEach` (new, US4) | `IReadOnlyList<double>` | The price each annuity's purchase paid this year (0 in other years), in list order |
| `AnnuityPurchaseShareEach` (new, US4) | `IReadOnlyList<double>` | The share of each planned purchase bought in this year (1 in full; 0 when none happened this year) |
| `AnnuityPurchaseTax` (new, US4) | double | The capital gains tax the year's Brokerage-funded purchases caused (part of `CapitalGainsTaxAmount`) |

`BrokerageWithdrawal` includes the gains-tax sale but not the price; `RealizedGains` includes both sales' gains. The price is reported only in `AnnuityPurchasedEach`, so withdrawals less taxes still equal the year's spending plus surcharges and surpluses.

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
| `TaxDeferred` | `taxDeferred` | Owned only; ignored for a planned purchase (the source decides) |
| `Cola` | `cola` | — |
| `PaidWith` (US4) | `paidWith` | `"owned"` (default), `"taxDeferred"`, `"brokerage"`, `"roth"`, `"arrival1"`, `"arrival2"`, `"arrival3"` (an existing row with an amount above 0) |
| `PurchaseDate` (US4) | `purchaseDate` | Balance sources: required, on or after the Retire On date and before the horizon ends. Money-arriving: ignored, set to January 1 after the row's year (which must be before the horizon ends) |

For a planned row, `StartDate` (DIA) must be after the purchase date and at most 2 years after it, and before the horizon ends. Every purchase from one money-arriving row together may not cost more than its amount (error on the later row's `investment`).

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
- **The Optimizer** never adds to `MoneyArrivals`. It may set `Annuities` to one bought SPIA when the template has none, as today. A planned purchase counts as an annuity, so the Optimizer weighs no purchase of its own.
- **Planned purchases (US4)** are made once, in their purchase year. A balance-funded one is bought in full or in part per run, and its annuity pays that share for the rest of the run.
