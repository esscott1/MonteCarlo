# Data model: Graduated withdrawals by date

## WithdrawalChange (Core, public record)

| Field | Type | Rule |
|---|---|---|
| `Date` | `DateOnly` | First of a month; after `RetirementDate`, before `RetirementDate.AddYears(Years)` (validated by the web). Replaces `int Year`. |
| `Amount` | `double` | Annual, today's dollars, ≥ 0 (unchanged). |

`MaxChanges = 5` (unchanged). `SimulationParameters.WithdrawalChanges` holds them in any order; the timeline uses the latest date at or before a point.

## RetirementYear (Core, internal) — changed fields

| Field | Type | Meaning |
|---|---|---|
| `WithdrawalChange` | `double?` | Amount in force for the whole year (latest change with `Date ≤ Start`), or null for `Withdrawal`. Set only when `WithdrawalSplit` is null. |
| `WithdrawalSplit` | `WithdrawalSplit?` | Null unless at least one change has `Start < Date < End`. |

## WithdrawalSplit (Core, internal record)

| Field | Type | Meaning |
|---|---|---|
| `WithdrawalShare` | `double` | Share of the year spent at `Withdrawal` (the part before the plan's first change; 0 when a change was already in force at the year's start). |
| `ChangeAmount` | `double` | Σ over the year's other parts of share × that part's change amount (annual, today's dollars, unscaled). |

**Parts**: boundaries `Start, d₁, …, dₖ, End` (the changes inside the year, sorted). Part *j* spends the amount in force from its start. Share = whole months between its boundaries ÷ 12, except the remainder part (the first in model year 0, the last otherwise), which takes `Fraction − Σ others`. Invariant: shares sum to `Fraction` (up to rounding).

**Planned spending for the year** (`RunSimulator.PlannedSpending`): split → `(Withdrawal × WithdrawalShare + WithdrawalChangeScale × ChangeAmount) × InflationFactor`; no split → `PlannedWithdrawal × InflationFactor × Fraction` (today's expression).

Example: plan July 1, 2026, Withdrawal 90,000, change 72,000 from 2034-03-01. Model year 2034 (full): parts Jan–Feb (2/12 at Withdrawal), Mar–Dec (remainder, 10/12 at 72,000) → `WithdrawalShare` 1/6, `ChangeAmount` 60,000 → spending (15,000 + 60,000) × inflation₂₀₃₄.

## WithdrawalChangeRequest (Web)

| Field | Type | Rule (error key) |
|---|---|---|
| `Date` | `DateOnly?` | Required; the 1st; after the plan start; before the plan end; unique (`withdrawalChanges[i].date`). Checked once the plan start and horizon are valid. Replaces `int Year`. |
| `Amount` | `double` | ≥ 0 (`withdrawalChanges[i].amount`). |

More than 5 rows → `withdrawalChanges`. A Free visitor's rows → `withdrawalChanges[i]` (unchanged).

## Page row (runner, Graduated Withdrawals tab)

| Input | Name | Notes |
|---|---|---|
| Monthly amount | `graduatedAmount{i}` | unchanged |
| Date | `graduatedDate{i}` | `type="date"`, kind `graduatedDate`; the source of truth sent to the server |
| Years after the plan starts | `graduatedYear{i}` | `type="number"`, `step="any"`, `min="0"`, required; display of the date's year count to ≤ 2 decimals |

**State transitions of a row**: typing years → date follows (nearest 1st); leaving years → years rewritten from the date. Typing a plausible date → years follow (1st of its month); leaving the date → date moved to the 1st of its month. Plan start changes → date kept, years recomputed. Horizon or plan start changes → range rechecked by the shared date behaviour.
