# Contract: DateFields additions (date-fields.js)

Pure functions on `yyyy-mm-dd` strings, no DOM or text, tested by `tools/date-fields/date-fields.test.mjs`. A non-plausible input gives `null`.

| Function | Result |
|---|---|
| `yearsAfter(planStart, date)` | Exact year count: n + (date − anniversaryₙ) ÷ (anniversaryₙ₊₁ − anniversaryₙ) in days, anniversaryₙ = `addYears(planStart, n)`, n the last whole anniversary on or before `date`. |
| `dateAfterYears(planStart, years)` | The inverse, rounded to the nearest day. |
| `firstOfMonth(date)` | The 1st of the month `date` falls in. |
| `nearestFirstOfMonth(date)` | The nearer of `firstOfMonth(date)` and the next month's 1st; a tie goes to the earlier. |
| `formatYears(years)` | Rounded to 2 decimals, trailing zeros dropped, as a string (`"4"`, `"4.25"`, `"14.5"`). |

`KINDS` adds `graduatedDate`; `range('graduatedDate', { retirementDate, years }, today)` = `{ min: the first 1st after the plan start, max: the last 1st before the plan end }`, `EARLIEST`/`LATEST` when a fact isn't plausible.

Properties the test pins, for plan starts including January 1, July 1, July 15 and February 29:
- every allowed change date D: `nearestFirstOfMonth(dateAfterYears(p, Number(formatYears(yearsAfter(p, D))))) === D`;
- `yearsAfter(p, addYears(p, n)) === n` for whole n;
- `yearsAfter(p, '2030-10-01')` for p `2026-07-01` is 4.25 to 2 decimals; `dateAfterYears('2026-07-01', 4.3)` snaps to `2030-11-01`.
