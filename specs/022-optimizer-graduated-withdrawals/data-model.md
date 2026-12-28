# Data model: Graduated withdrawals on the Optimizer

## Core

**`SimulationParameters`**
- `internal bool WithdrawalChangesAreOffsets { get; set; }` (false). True: each `WithdrawalChanges[i].Amount` is the cumulative offset from `Withdrawal` (annual, today's dollars, may be negative). Not serialized (internal). Copied by `ParametersCopy`.

**Planned spending per year** (`RunSimulator.PlannedWithdrawal`):

```
no change in force          → Withdrawal
change a, offsets           → max(0, Withdrawal + a)
change a, not offsets       → a × WithdrawalChangeScale      (today, unchanged)
spending                    = planned × year.InflationFactor × year.Fraction
```

`RetirementTimeline` is unchanged: `RetirementYear.WithdrawalChange` is still the amount of the latest change at or before the year.

## Optimizer

**`WithdrawalOffsets.Apply(SimulationParameters template, IReadOnlyList<WithdrawalChange> changes)`** (public static)
- `changes`: the page's changes, each `(Year, Amount)` with `Amount` an annual signed delta.
- Sorts by `Year`, sets `template.WithdrawalChanges` to `(Year, sum of Amount up to and including that year)` and `template.WithdrawalChangesAreOffsets = true`.
- Example: `(8, −12,000)`, `(18, −12,000)` → `(8, −12,000)`, `(18, −24,000)`.

No result type changes: `ClaimingAgeResult.SpendAtMidpoint` is the starting spend.

## Web

**`OptimalRequest`**
- `List<WithdrawalChangeRequest> WithdrawalChanges` (default empty). Each `amount` is annual (monthly × 12) and signed.
- `Validate`: `WithdrawalChangeRequest.Validate(WithdrawalChanges, RetirementDate, Years, horizonValid, errors, allowNegative: true)`.
- `ToInputs`: when `WithdrawalChanges.Count > 0`, `WithdrawalOffsets.Apply(template, WithdrawalChangeRequest.ToChanges(WithdrawalChanges))`.

**`WithdrawalChangeRequest.Validate`**: new optional `allowNegative = false`; the `amount` check runs only when it's false.

**`FreeTier.LockedWithdrawalChanges(IReadOnlyList<WithdrawalChangeRequest> rows, Access access)`**: the existing `RunRequest` overload calls it.

## Page

**Row** (`fieldset.graduated-row` in `#graduated-rows` on `optimal.html`): `graduatedChange<i>` (signed monthly dollars), `graduatedDate<i>`, `graduatedYear<i>`; lines `.graduated-when` (age), `.graduated-running` (running change), `.graduated-result` (monthly amount after a result).

**`GraduatedPlan`** (`graduated-plan.js`), changes as `{ year, monthly }`:
- `running(changes)` → `[{ year, running }]`, sorted by year, `running` = sum of `monthly` so far.
- `amounts(startMonthly, changes)` → `{ rows: [{ year, monthly }], firstZeroYear }`, `monthly = max(0, startMonthly + running)`; `firstZeroYear` the first year where `startMonthly + running < 0`, or null.
- `totals(startMonthly, changes)` → `[{ year, amount }]`, `amount = round(monthly) × 12`, whole dollars (the runner's rows).

**Hand-off** (`simulatorHandoff`, `version: 3`): optional `withdrawalChanges` = `GraduatedPlan.totals(withdrawalMonthly, lastRequest's changes)`; missing means none.
