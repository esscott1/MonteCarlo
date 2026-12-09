# Data Model: An Employment tab, a W-2 job's pay as income

## Employment (Core, new public record)

| Field | Type | Meaning |
|---|---|---|
| `MonthlyGross` | `double` | Gross W-2 pay per month in today's dollars; > 0 |
| `Start` | `DateOnly` | First paycheck date; paychecks fall on this day of the month |
| `End` | `DateOnly` | Last day worked; a paycheck on this date counts |

Rules:
- `Start` < `End`.
- `End` > the plan start (`RetirementDate`).
- `Start` < the plan's end.
- `SimulationParameters.Employment` is `Employment?`, null meaning no job. The Web never builds one with 0 pay.

## SimulationParameters (Core)

- **New:** `Employment? Employment` (default null).
- **Copiers:** `ParametersCopy.Of` and `Scenario.Copy` copy it. Their every-property tests gain an `Employment?` value.

## RetirementYear (Core, internal, precomputed per model year)

| New field | Meaning |
|---|---|
| `WageMonths` | Paychecks in this model year (inside the plan, start through end inclusive) |
| `WageIncome` | `MonthlyGross × InflationFactor × WageMonths` |
| `PayrollTax` | `PayrollTax.For(WageIncome, InflationFactor, FilingStatus)` |

## WageYear (Core, internal, one year's wage step)

`WageYear(Gross, Tax, PayrollTax, Need, Surplus)`:
- `Compute(wages, payrollTax, taxYear, need)`:
  - `Tax` = `OrdinaryTax(wages)`;
  - `net` = `wages − Tax − payrollTax`;
  - `Need` = `max(0, need − net)`;
  - `Surplus` = `max(0, net − need)`.
- `None(need)`: every amount is 0 and the need passes through unchanged.

## RunYearDetail (Core, the per-year report; JSON camelCase)

| New field | Meaning |
|---|---|
| `WageIncome` | Gross wages paid this year |
| `WageMonths` | Paychecks this year |
| `WageTax` | Federal income tax on the wages (stacked first); one of the "who paid" parts, so `OrdinaryTaxAmount` = `WageTax` + `SocialSecurityTax` + `AnnuityTax` + `TaxDeferredWithdrawalTax` + both conversion parts |
| `PayrollTax` | The employee's Social Security and Medicare tax; not part of `OrdinaryTaxAmount` |

- **Changed:**
  - `IncomeSurplusToBrokerage` includes the wage surplus;
  - `TaxRate`'s gross includes wages;
  - `Magi` includes wages, through the ordinary income.
- **Cash-flow identity, every year that doesn't fail:** wages + Social Security + annuity + Tax Deferred + Brokerage + Roth withdrawals + conversion tax withheld − (ordinary tax + capital gains tax + payroll tax) = spending + IRMAA + `IncomeSurplusToBrokerage` + `RmdSurplusToBrokerage`.
- **`RunSummary.LifetimeTaxesPaid`** adds `PayrollTax`.

## SpendOptimum (Optimizer)

- **New:** `IReadOnlyList<NotWeighedAge> NotWeighed` (default empty). It lists the claiming ages skipped because they're before both the job's end and 67, in age order.
- **New record:** `NotWeighedAge(int Age, DateOnly StartDate, double MonthlyBenefit)`.
- **`ClaimingAges`** now holds only the ages weighed. `Recommended` is one of them.

## EmploymentRequest (Web)

| JSON field | Type | Rules |
|---|---|---|
| `monthlyGross` | number | ≥ 0; 0 or a missing object means no job |
| `startDate` | `yyyy-MM-dd` | required when `monthlyGross` > 0; before `endDate`; before the plan's end |
| `endDate` | `yyyy-MM-dd` | required when `monthlyGross` > 0; after the plan start date |

It is on `RunRequest` (and so on `SocialSecurityRequest`) and on `OptimalRequest`. Runs echo it as `parameters.employment`.

## Page inputs (both pages, the Employment tab)

| Name | Default | Notes |
|---|---|---|
| `employmentMonthlyGross` | 0 | money field |
| `employmentStartDate` | the plan start date | follows the plan start until edited |
| `employmentEndDate` | empty | required while pay > 0 (custom validity message) |
