# Research: Graduated withdrawals by date, changing mid-year

No open questions remained after the spec's Clarifications; these are the design decisions and what else was weighed.

## R1. How a split year's spending is computed

- **Decision**: precompute per model year, in `RetirementTimeline.Build`, a `WithdrawalSplit(WithdrawalShare, ChangeAmount)` only for years a change starts strictly inside. Spending in such a year is `(Withdrawal × WithdrawalShare + WithdrawalChangeScale × ChangeAmount) × InflationFactor`; every other year keeps today's `PlannedWithdrawal × InflationFactor × Fraction`.
- **Rationale**: the timeline is market-independent, so the split is worked out once per run, not per simulated year, and the hot path stays allocation-free. Keeping today's expression untouched when there's no split is what makes FR-008 bit-identical: floating-point products depend on order, so rewriting every year as a sum of parts (`W × F + 0`) would change results at the last bit. Keeping `Withdrawal` and the scale as separate factors lets Optimize's one factor (`PathSimulator.SetWithdrawal`) scale the split exactly as it scales whole years.
- **Alternatives considered**: (a) a list of parts per year, summed in `RunSimulator` (allocates or walks a list each year, and still needs the fast path); (b) daily or monthly simulation steps (a far larger change to the engine, out of scope: the spec keeps one return and one spending amount per year); (c) storing the split's spending pre-multiplied by `Withdrawal` (breaks Optimize, which changes `Withdrawal` per probe).

## R2. Each part's share of the year

- **Decision**: whole months ÷ 12 for each part, with one remainder part taking `Fraction −` the others: the first part in model year 0, the last part otherwise.
- **Rationale**: the owner chose month starts and month-based splitting: two months at $7,500 and ten at $6,000 read exactly in the year table (SC-001). The plan's first and last years are already partial by days (`Fraction`); letting the part that touches the plan start (year 0) or the plan end (the last year) absorb the difference keeps the shares summing to `Fraction`, so a change equal to the amount before it changes spending only by floating-point rounding. In a full middle year the last part's remainder equals its months ÷ 12 up to rounding.
- **Alternatives considered**: day-based shares everywhere (consistent with `Fraction`, but the owner chose months, and 59/365 ≠ 2/12 makes the year table's total harder to read); months everywhere (in a partial first year starting on a 1st, e.g. July 1, 6/12 ≠ 184/365, so adding a same-amount change would change spending).

## R3. Bit-identity for January 1 changes and the baseline

- **Decision**: a change whose date is a model year's start (January 1, or the plan start, which validation forbids) is "in force for the whole year": `WithdrawalChange` is set and no split is made. Before the engine changes, a test records hashes of every `RunYearDetail` field for seeded runs with whole-year changes (several plan starts, both orders, conversions on and off, a failing case); after the change, the same scenarios with each change dated January 1 of its year must hash the same.
- **Rationale**: SC-003 and FR-008 need proof against the code before the feature, which can't run beside the new code. Recording hashes first is how #130 proved its unticked results unchanged.
- **Alternatives considered**: comparing against hand-computed expectations (doesn't cover taxes, conversions and IRMAA end to end).

## R4. Year count ↔ date (page)

- **Decision**: pure functions in `date-fields.js`: `yearsAfter(planStart, date)` = n + (date − anniversaryₙ) ÷ (anniversaryₙ₊₁ − anniversaryₙ) in days, where anniversaryₙ = `addYears(planStart, n)` (clamped like `DateOnly`, so a February 29 plan start uses February 28 in other years) and n is the last whole anniversary on or before the date; `dateAfterYears(planStart, years)` is the inverse, rounded to the nearest day; `nearestFirstOfMonth(date)` (ties to the earlier); `firstOfMonth(date)`; `formatYears(y)` rounds to 2 decimals and drops trailing zeros.
- **Rationale**: FR-003/FR-004. Change dates are firsts of months, at least 28 days (0.0767 years) apart, and 2-decimal rounding moves a year count by at most 0.005 years (under 2 days), so the nearest first of the month to a shown year count is always the date it was shown for (SC-004). A typed date uses the first of the month it falls in (the owner's answer), a typed year count the nearest first (the only rule that round-trips: rounding 4.17 years down could land just before the 1st it names).
- **Alternatives considered**: days ÷ 365.25 (simpler, but not exact across leap years and doesn't land whole numbers on anniversaries); `type="month"` input (not supported by Firefox and Safari on desktop, and the owner asked for a date field like the app's others).

## R5. API shape

- **Decision**: `withdrawalChanges[i]` is `{ date: "yyyy-mm-dd", amount }`; `year` is no longer read. The server checks the date is present, the 1st of a month, after the plan start, before the plan end, and unique; errors keyed `withdrawalChanges[i].date`. The engine record's property is `Date`, so `/api/run` echoes `parameters.withdrawalChanges[i].date`.
- **Rationale**: one source of truth (the date); the year count is presentation. Pages are served `no-cache`, so no old page sends `year` to a new server for long; a request with only `year` gets a field error rather than a silently wrong date.
- **Alternatives considered**: accepting either `year` or `date` (two meanings to validate and test, for no remaining caller: old links are decoded in the browser).

## R6. Links

- **Decision**: version 5 writes each change's monthly amount and `date` (yyyymmdd); version 4 decoding converts each year N to January 1 of (plan start's year + N). Versions 1-3 still open with no changes.
- **Rationale**: a version's order never changes (CLAUDE.md, shared links). January 1 of the same calendar year is exactly when a version 4 change started, and R3 makes it run identically (SC-005).

## R7. What doesn't change

- The Optimal page, its hand-off (still no changes), Gordon, the Strategy Lab and Model Info. The Free lock (`FreeTier.LockedWithdrawalChanges`) keeps refusing every row by index. `ParametersCopy` and `Scenario.Copy` copy the list reference as today; their property tests construct `WithdrawalChange` values, which change to dates.
