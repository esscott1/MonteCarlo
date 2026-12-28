# Research: Graduated withdrawals on the Optimizer, as monthly changes

## R1. How the engine keeps a change at exact dollars

- **Decision**: an internal switch on `SimulationParameters`, `WithdrawalChangesAreOffsets` (false by default). When it is true, each `WithdrawalChange.Amount` is the **cumulative offset** from `Withdrawal` (annual, today's dollars, may be negative), and `RunSimulator.PlannedWithdrawal` returns `Math.Max(0, Withdrawal + amount)` for a year with a change in force. When it is false, the expression is today's `amount * WithdrawalChangeScale`, unchanged.
- **Rationale**:
  - The Optimizer already sets `Withdrawal` to each spend it tries (`PathSimulator.SetWithdrawal`). In offset mode every changed year then spends the start tried plus its offset, so the search needs no new code: the shift happens in the engine, and every stage of the search (claiming ages, candidates, purchases, the mix, verified and fresh survival) goes through `PathSimulator.Probe`.
  - Spending stays monotone in the start tried (`max(0, S + c)` never decreases as `S` grows), so bisection and the break-even reading stay valid.
  - With the switch off (the Scenario runner, the Strategy Lab, every Optimizer run without changes) the operands and their order are exactly today's, so results are bit-identical. A `bool` test adds nothing measurable to a year.
- **Alternatives**:
  - *Shift set by `PathSimulator`* (`amount + (spend − base)`): works too, but needs a base and a second internal property for the same effect, and the engine on its own (`MonteCarloEngine.Run`) couldn't run an offset plan for tests.
  - *Change the runner's scaling to a shift*: rejected by the owner (the Scenario runner doesn't change).
  - *Run the Optimizer twice, rebasing the scale on the first answer*: about twice the run time and still approximate.

## R2. Who turns the switch on

- **Decision**: the Optimizer, not the web app. A new public `WithdrawalOffsets.Apply(SimulationParameters template, IReadOnlyList<WithdrawalChange> changes)` in `MonteCarloSimulation.Optimizer` takes the page's **changes** (each an annual signed delta and its year), sorts them by year, turns them into cumulative offsets, puts them on the template's `WithdrawalChanges` and sets `WithdrawalChangesAreOffsets`. `OptimalRequest.ToInputs` calls it only when there are changes.
- **Rationale**: Core's switch is internal (Core grants `InternalsVisibleTo` to the Optimizer, not the web app). A public Core property would be serialized in `/api/run`'s echoed `parameters`, changing the runner's response for nothing. Putting the cumulative sum in the Optimizer keeps it in C# beside its tests.
- **Copying**: `ParametersCopy.Of` must copy the switch: `PathSimulator` and the mix search copy the template, and a lost switch would silently scale instead. A test pins it.

## R3. What the page sends

- **Decision**: `OptimalRequest.WithdrawalChanges`, the same row shape as the Scenario runner's (`WithdrawalChangeRequest`: `year`, `amount` annual = monthly × 12), but each `amount` is a signed **change**, not a total. `WithdrawalChangeRequest.Validate` gains `allowNegative` (false for `RunRequest`, true for `OptimalRequest`); the other checks (at most 5, years 1 to the last model year, one per year) are shared.
- **Rationale**: one request shape and one set of year rules for both pages; the meaning of `amount` is fixed by which endpoint receives it. The runner's validation is unchanged.
- **Free**: `FreeTier.LockedWithdrawalChanges` gets an overload taking the rows, used by `/api/optimal` after `LockedOptimizeMix`, keyed `withdrawalChanges[i]` like the runner's.

## R4. What's computed on the page

- **Decision**: a small pure script, `graduated-plan.js` (`window.GraduatedPlan`, no DOM, no text, loaded before `optimal.js`, Node-tested in `tools/graduated-plan/`), holds the arithmetic the page shows and hands over:
  - `running(changes)`: each change's cumulative monthly change, in year order;
  - `amounts(startMonthly, changes)`: each change's monthly amount (`max(0, start + running)`), and the first year that hit $0, if any;
  - `totals(startMonthly, changes)`: the runner's rows for the hand-off (annual whole-dollar totals by year).
- **Rationale**: the card, the rows and the hand-off must agree to the dollar; one tested function each keeps them so. The Optimizer's result shape doesn't change: the starting spend is already `spendAtMidpoint`, and the plan is the start plus the changes.
- **Rounding**: the start is `Math.round(spendAtMidpoint / 12)`, as the hand-off's `withdrawalMonthly` already is; each amount is that plus whole-dollar changes, so every figure is whole dollars.

## R5. The tab's code

- **Decision**: the Optimal page's tab is new code in `optimal.js` (add, remove, renumber, year/date kept in step, the year checks, the age, running and result lines). `app.js`'s Graduated Withdrawals code is not touched; its only change is reading the hand-off's rows (R6).
- **Rationale**: the owner asked that the Scenario runner not change. The two tabs differ (signed changes and running lines here, totals there). The pieces that are already shared stay shared: the date fields' range and messages (`date-fields.js` kind `graduatedDate`, applied by `Inputs.initDateFields` by field name), `Inputs.setDate`, `Inputs.lastArrivalYear`, money formatting, the `inputs.graduated.*` messages.
- **Alternative**: moving the runner's row code into `inputs.js` for both pages. Rejected for now: it edits the runner's code. It can be a later cleanup.
- **Signed money input**: the field's `pattern` allows a leading minus (`-?[0-9,]*\.?[0-9]*`); `parseNumber` and `formatWithCommas` already handle it. `formatMoneyInputLive` is checked to keep a typed leading minus (a task).

## R6. The hand-off

- **Decision**: the hand-off (still `version: 3`) adds an optional `withdrawalChanges`: the runner's rows as monthly totals × 12 by year (`GraduatedPlan.totals`). In `app.js`, `applySimulatorHandoff` calls `setWithdrawalChanges(h.withdrawalChanges ?? [])` where it now calls `clearWithdrawalChanges()`, and only when the tab isn't locked (as the shared-link path does).
- **Rationale**: an older hand-off without the field still clears the rows, exactly as today. A total of $0 is a valid runner row.

## R7. Run time

- **Decision**: measure the Optimal page's defaults with and without two changes (Release, the local web app as a Plus visitor, fastest of 12) and record it in CLAUDE.md. The search does the same steps either way; the target is ≤ 5% (SC-004).

## R8. Byte-for-byte without changes

- **Decision**: verify with the existing checks (seeded engine runs, the Optimal default result, `EngineFingerprint`) and the `/api/optimal` stream tests, before and after. With no rows, `ToInputs` doesn't call `WithdrawalOffsets.Apply`, the switch stays false, and the template is exactly today's.
