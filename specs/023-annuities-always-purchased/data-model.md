# Data Model: Annuities are always bought from the user's money

## Core

### PurchaseSource (enum, changed)

| Value | Meaning |
|---|---|
| `TaxDeferred` | Paid from Tax Deferred, a transfer into a qualified annuity (no tax at purchase, not limited by the 59½ gate). Unchanged. |
| `AfterTax` | Paid from Brokerage first, up to `Brokerage × (1 − 0.20 × gainFraction)`, then from eligible Roth (basis only before 59½). Replaces `Brokerage` and `Roth`. |

### PlannedPurchase (record, unchanged shape)

`(DateOnly Date, PurchaseSource Source, double Price)`.

### Annuity (record, changed)

| Field | Change |
|---|---|
| `Purchase` | `required PlannedPurchase` (no longer nullable). Every annuity is bought. |
| `Basis` | Still set by the builder: 0 for Tax Deferred money, the price for After-tax money. |
| `MonthlyPayment`, `FirstPayment`, `AnnualIncrease` | Unchanged. A SPIA's `FirstPayment` is its purchase date; a DIA's is after it and no more than 2 years later. |

### RetirementYear (internal, changed)

- Removed: `AnnuityPayments`, `AnnuityIncome`, `AnnuityTaxable`, `AnnuityIncomeEach` (owned annuities only).
- `Planned` is non-null whenever the plan has an annuity; its `Income` holds every annuity's payments and income for the year.

### RunYearDetail (changed)

- Added: `AnnuityPurchaseFromRoth` (double): the part of this year's After-tax purchases Roth paid. It isn't a withdrawal and isn't tax detail.
- Unchanged: `AnnuityIncome`, `AnnuityTaxableIncome`, `AnnuityTax`, `AnnuityPayments`, `AnnuityIncomeEach` (now always from the run's shares), `AnnuityPurchasedEach`, `AnnuityPurchaseShareEach`, `AnnuityPurchaseTax`.

### PurchaseYear (internal, changed)

`Buy` handles `AfterTax` (R1) and records the Roth part for the report. `PayGainsTax` is unchanged (gains come only from the Brokerage part).

## Optimizer

### AnnuityPurchaseDecision (changed)

| Field | Change |
|---|---|
| `Source` | Removed. |
| `Funding` | Added: `AnnuityFunding` (`TaxDeferred`, `AfterTax`), the money that pays. |
| The rest (`Amount`, `MonthlyPayment`, rate and as-of date, spends and money left with and without, `AmountsConsidered`, `AnnualIncrease`, and for arrival purchases `PurchaseDate`, `ArrivalIndex`) | Unchanged. |

### AnnuitySource (record)

Removed, with `AnnuityPurchase.Source`.

### AnnuityPurchase (changed behaviour)

| Member | Behaviour |
|---|---|
| `Apply` | Adds a planned purchase on the Retire On date (`TaxDeferred` or `AfterTax`); the balances are unchanged. |
| `ApplyArrival` | After-tax money → `AfterTax`; Tax Deferred money → `TaxDeferred`. |
| `AfterTaxAmounts` | Capacity = Brokerage less its 20% gain room + Roth basis + Roth gains when 59½ on the Retire On date, from `SetAside`'s money. |
| `SetAside` | `AfterTax`: after-tax arrivals, then Brokerage, then Roth (today's Roth order). |
| `Candidates`, `Amounts`, `ArrivalOpportunities`, `MaxAnnuities` | Unchanged. |

## Web request

### AnnuityRequest (changed)

| Field | Rule |
|---|---|
| `PaidWith` | Required: `taxDeferred` or `afterTax` (case-insensitive). Otherwise a 400 on `annuities[i].paidWith`: "Must be Tax Deferred or After-tax." |
| `PurchaseDate` | Required: on or after the plan start and before the plan ends; a 400 on `annuities[i].purchaseDate`. |
| `Investment` | Positive; a 400 on `annuities[i].investment`. |
| `StartDate` (DIA) | After the purchase date, no more than 2 years after it, before the plan ends. The owned 2-years-from-today rule is removed. |
| `Cola` | With `taxDeferred` money, refused when the first payment is before 59½ (unchanged rule, now for every Tax Deferred row). |
| `TaxDeferred` | Removed (the money decides). |

## Validation and state rules

- A plan holds 0 to 3 annuities, every one a purchase (`AnnuityPurchase.MaxAnnuities`, `AnnuityRequest.MaxRows`).
- In each simulated market, a purchase buys a share from 0 to 1 of what was planned. Its payments and basis scale by that share for the rest of the run (unchanged).
