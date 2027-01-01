# Research: Carry on past a run's first shortfall

## R1. Who carries on

**Decision**: carrying on is an option of the engine's entry point, off by default: `MonteCarloEngine.Run(parameters, carryOn: true)`, which only `/api/run` passes. `RunSimulator`'s lean mode (`Survives`) and the `Simulate` overloads the Strategy Lab and the tests call stop at the first short year, as today.

**Why**: the searches only need to know whether a run survived, and `LeanRunTests` requires the lean and full modes to agree on every final balance. The Optimizer's bought-in-full count (`PathSimulator.RunViaEngine`) calls the engine per path and must not get slower or change.

**Rejected**: a property on `SimulationParameters`. It isn't part of the plan being simulated, and `ParametersCopy`, `Scenario.Copy` and the shared links would each have to carry it.

## R2. The result's shape

**Decision**: `RunSummary.Years` keeps ending with the failure year. Two additions: `LaterYears` (the years after it, empty for a run that lasted or that wasn't asked to carry on) and `ShortYears` (the model-year index of every short year, the first included; empty for a run that lasted).

**Why**: every derived figure (`EndingBalance`, the averages, lifetime tax, `BalanceBands`, `AllRates`, the aggregates on `SimulationResult`) and every script that reads `run.years` (the per-run table, its sorting, the failure trace, `RunStory`, Gordon's digest) is then calculated as today without being touched. Only the year table and the trip read the new list.

**Rejected**: one longer `Years` list. About a dozen places in Core and the page treat its last entry as the failure year.

**A year's own figures** need nothing new for the shortfall: `RunStory.yearShortfall` already works it out from a year's planned withdrawal and what it received, and the trip and the year table use it for every short year.

## R3. A short year

Today the strategy's plan already takes everything the run may reach when the need can't be met (`WithdrawalPlan.IsShortfall`), and a failed year already skips the Roth contribution. But the year still converts and harvests, because the run ends there anyway.

**Decision**, when carrying on:
- A year whose plan is short (`plan.IsShortfall`) makes no conversion and no harvest. That includes the first short year.
- A year that fails another way (a purchase's gains tax that can't be paid, a balance below $0) stays as it is and counts as short.
- After any short year, each balance and basis is floored at $0 (`Accounts.FloorAtZero`), so the next year starts clean.
- Everything else runs as in any year: the return, purchases, the RMD, IRMAA and its two-year lookback, money arriving, surplus deposits.

**Why skip the conversion in the first short year too**: conversions ignore the 59½ gate and land in Roth as basis, which can be withdrawn at any age. A conversion in a short year before 59½ would unlock money the next year and show a recovery the household couldn't have had.

**Consequence**: whether and when a run falls short is decided before the conversion step, so survival and failure years are identical to today. The first short year's own tax and balances differ from today's where it used to convert or harvest (spec FR-009).

## R4. The later years' returns

**Decision**: the engine draws the later years' returns from a second `Random`, not the one the iterations share. The public `Run` makes it with `new Random()`; the internal seeded overload takes one as an optional argument.

**Why**: the shared `Random` is drawn lazily, so a run that drew more years would shift every later iteration's market. With a second source, every seeded run is the same market as before up to its first short year, which is what lets the before-and-after hashes be compared.

## R5. The year table

**Decision**: `app.js` builds a failed run's table from `years` followed by `laterYears`. Each row whose model year is in `shortYears` gets the class `short-year` (an orange background from a new `--short-year` token pair) and, at the top of its Withdrawal cell, "Short of plan by {amount} ({percent}%)" from `RunStory.yearShortfall`. Today's full sentence stays at the end of the table, about the first short year, followed by the line that the chart and averages count the run as $0 from that year.

**Why**: a sentence under each of twenty short years would bury the table. The failure trace is unchanged: it reads `years` only.

The Free view (`FreeRunView`) works by type, so `laterYears` gets the tax-detail preview with no change; its reference test's slow path learns the new list.

## R6. The trip's years and endings

**Decision**: `GameTrip.build` plays `years` then `laterYears`. A year is `rough` when it is in `shortYears`, whose entry gives what it `spent`. Three endings:
- `finish`: the run lasted (as today).
- `arrived`: it reached the plan's end having fallen short; it carries the balance left and the count of short years.
- `wall`: the first year *k* such that every year from *k* on has no Social Security, annuity income, pay or money arriving, spent nothing, and ended with a balance under half a dollar. The trip's years stop at *k*.

The preview takes the first three years, then `preview`, or `wall` if it comes first.

`run.failed`, the ranking and `pick` are untouched. Without `laterYears` (a result from before this feature can't exist in the page, but the tests build them by hand) a failed run ends at `arrived` after its failure year.

## R7. Speed and age

**Decision**: `SPEEDS = [0.5, 1, 2, 4]`, starting at the first; the label comes from the number, so "0.5×". The speed lives in `game.js`'s state, which a page load resets and nothing else does.

Each trip year's `age` becomes `calendarYear - birth year` (today it is the age at the year's start). The marker's text is one key, `game.marker.year`.

## R8. The progress bar

**Decision**: an `<input type="range" id="game-progress">` under the scene, `min` 0, `max` the trip's end position in years, `step` `any`. `game.js` already keeps the trip as one number, `position`, and draws from it; the bar reads and writes that number.
- `input` sets `position` and redraws; the ending is shown only at `max`.
- Dragging pauses the frame loop and letting go resumes it if it was playing (`pointerdown`/`change`).
- Its own `keydown` handles the arrows (a whole year), Home and End; the browser's default step is suppressed.
- `aria-valuetext` is "{year}, age {age}".
- Stepping mode rounds to whole years. Before the first result it is disabled.

**Why a range input**: dragging, touch, focus and the screen reader's slider role come with it, and the browser tests can `fill` it.

## R9. Red returns and recharge amounts

**Red**: a return whose shown figure (one decimal) is below zero gets the class `negative`, coloured by a new `--game-negative` token in the game pair. The test is on the rounded figure, so "-0.0%" can't happen and isn't red.

**Amounts**: each recharge source becomes `{ key, amount }`:
- Social Security: `socialSecurityIncome ÷ socialSecurityMonths`.
- Pay: `wageIncome ÷ wageMonths`.
- Annuity: the sum over annuities of `annuityIncomeEach[i] ÷ annuityPaymentsEach[i]`. The results carry only the largest payment count today, so `RunYearDetail` gains `AnnuityPaymentsEach`, from the counts `RetirementTimeline` already holds. It is written only for plans with annuities.
- Money arriving: the year's whole amount.

## R10. Checks before and after

On the untouched code, T001 saves: hashes of seeded engine runs year by year (a plan where many runs fail early, one before 59½, one with a job, one with annuities), the Optimizer's default result, the `/api/optimal` stream, the lab's fingerprints, and `/api/run`'s time and size for a plan where every run lasts and one where most fall short. T040 compares: years before each run's first short year and all failure years identical; the rest unchanged.

## As built

What changed from the decisions above while building, and what was measured.

- **A short year is run twice** (R1, R2). Deciding "short" from the withdrawal plan alone was wrong under the Pro-rata order, which can ask an account for more than it holds, and for a Roth holding less than its basis. So each year is first simulated exactly as before, which gives the verdict every search and survival rate uses; only when that fails, and only for `/api/run`, the year's starting balances are put back and it is run again as a short year: the plan capped at what each account really holds, no conversion, harvest or Roth contribution, balances never below $0. A year that is short only of an annuity purchase's gains tax shows "Short of plan" without an amount.
- **`ShortYears` holds what each short year spent** (`ShortYear(Year, Spent)`), from the engine, since the page can't work it out from the row when money was withheld for tax.
- **The returns sign is white with a blue edge**, not blue: red text can't be read on the blue board.
- **The progress bar can be moved before Play**, as soon as there are results.

**Measured** (Release, in-process, 99 runs, fastest of 40; the asset-mix household of `LeanRunTests`):

| | Time | Result as JSON |
|---|---|---|
| Every run lasts, as before | 22.1 ms | 6,606,093 bytes |
| Every run lasts, carrying on | 23.2 ms | 6,606,093 bytes (identical) |
| 98 of 99 fall short, as before | 7.6 ms | 2,120,087 bytes |
| 98 of 99 fall short, carrying on (2,392 later years) | 10.3 ms | 6,161,757 bytes |

So a run in which nearly every market falls short takes less time and sends less than the same household with every run lasting (SC-013), though more than it did when it stopped at the first shortfall. Without carry-on, 14 households × 40 seeded runs give the same failure years and the same year-by-year figures as the code before (hashes compared), so the Optimizer, Optimize, the stop-work solver and the Strategy Lab, none of which carry on, are unchanged; their tests pass untouched.
