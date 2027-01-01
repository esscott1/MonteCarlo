# Data model: Carry on past a run's first shortfall

## RunSummary (Core; `/api/run`'s `result.runs[i]`)

| Field | Type | Meaning |
|---|---|---|
| `Years` | list of `RunYearDetail` | Unchanged: every year to the end, or to the first short year. |
| `FailureYear` | int? | Unchanged: the first short year's model index. |
| `LaterYears` | list of `RunYearDetail` | New. The years after `FailureYear`, to the end of the plan. Empty for a run that lasted, and when the engine wasn't asked to carry on. |
| `ShortYears` | list of `ShortYear(Year, Spent)` | New. Each short year in order: its model-year index and what it spent toward its plan (at most the plan, never below 0). The first entry's year is `FailureYear`. Empty for a run that lasted. |

Every derived figure reads `Years` only.

## RunYearDetail

| Field | Type | Meaning |
|---|---|---|
| `AnnuityPaymentsEach` | list of int | New. Each annuity's number of payments in the year, beside `AnnuityIncomeEach`. Empty without annuities. |

## Trip (`GameTrip.build`)

| Field | Change |
|---|---|
| `years[i].age` | The age reached in the calendar year. |
| `years[i].rough` | True in every short year. |
| `years[i].spent` | From the year's shortfall in every short year. |
| `years[i].recharge` | A list of `{ key, amount }`. |
| `years` | `Years` then `LaterYears`, cut at the wall's year or the preview's third. |
| `ending` | `{ kind: 'finish', year, age, balance }`, `{ kind: 'arrived', year, age, balance, shortYears }`, `{ kind: 'wall', year, age }` or `{ kind: 'preview' }`. `shortfall` is gone. |

## Scene state (`game.js`)

`data-state`: `parked`, `driving`, `paused`, `finished`, `arrived`, `wall`, `preview-end`. `stopped` is gone. `data-rough` as today, now for every short year.
