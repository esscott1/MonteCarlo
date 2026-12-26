# Data model: Graduated withdrawals

## Core

**`WithdrawalChange`** (new, public record): `(int Year, double Amount)`
- `Year`: the model year it takes effect (0 = the plan's first calendar year; year N starts January 1 of the plan's first calendar year + N). The web allows 1 to `MoneyArrival.LastYear(retirementDate, years)`.
- `Amount`: annual, today's dollars, 0 or more.
- `const int MaxChanges = 5`.

**`SimulationParameters`**
- `IReadOnlyList<WithdrawalChange> WithdrawalChanges { get; set; } = []`: in any order; Core applies the latest one at or before each year. Echoed by `/api/run` as `parameters.withdrawalChanges`.
- `internal double WithdrawalChangeScale { get; set; } = 1`: multiplies each changed amount. Only `PathSimulator` sets it. Not serialized, because it's internal.

**`RetirementYear`** (internal record): new `double? WithdrawalChange`. It holds the amount in force (annual, today's dollars), or null when no change has started. Market-independent, built once.

**Per-year planned withdrawal** (computed, `RunSimulator.PlannedWithdrawal`):

```
change ?? none → parameters.Withdrawal
change = a     → a × parameters.WithdrawalChangeScale
spending       = planned × year.InflationFactor × year.Fraction
```

`RunYearDetail.Withdrawal` already reports `spending`, so the year table needs no new field.

## Web

**`WithdrawalChangeRequest`** (new): `{ year: int, amount: number }`, where `amount` is annual like `RunRequest.withdrawal`.

**`RunRequest.WithdrawalChanges`**: `List<WithdrawalChangeRequest>`, default empty.

Validation, errors keyed:

| Rule | Key | Message (English; translated via `server.*`) |
|------|-----|-----|
| more than 5 rows | `withdrawalChanges` | At most 5 withdrawal changes. |
| null row | `withdrawalChanges[i]` | Must be non-negative. (as money rows) |
| amount < 0 | `withdrawalChanges[i].amount` | Must be non-negative. |
| year outside 1 to last year | `withdrawalChanges[i].year` | Must be between 1 and {last} years after the plan starts. |
| year repeated | `withdrawalChanges[i].year` (each repeat) | Each year can have only one withdrawal change. |
| Free visitor, any row | `withdrawalChanges[i]` (403) | Graduated withdrawals are a Plus feature. |

**Feature**: `graduated-withdrawals` in Plus and Pro.

## Page state

- Rows in `#graduated-rows`, at most 5, each `fieldset.graduated-row` with `graduatedAmount{i}` (monthly, money field) and `graduatedYear{i}` (number, min 1, max = last year).
- Payload: `withdrawalChanges: [{ year, amount: monthly × 12 }]`, empty when the visitor lacks the feature.
- Shared link v4: rows as `(monthly, year)` pairs (see contracts/scenario-link-v4.md).
