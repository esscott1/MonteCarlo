# Contract: launching the game, and starting fresh

## `window.GameLaunch` (`game-launch.js`)

No text. Loaded after `inputs-file.js`, before the page's own script, on `index.html`, `optimal.html` and `play.html`.

| Member | Contract |
|---|---|
| `open({ from, page, day, inputs })` | Builds the file, stores the launch, opens `play.html#launch` in a new tab and removes the launch from this tab, whatever happens. Returns `false` when storage or the new tab is refused. Must be called within the click |
| `take()` | Game page only. Returns `{ launch }` (`{ from, file }`, the file parsed), `{ missing: true }` when the address says one was expected and there's none to read, or `{}`. Removes the launch and strips `#launch` |
| `recommended({ shared, optimum, mix, rateSex })` | The runner plan `{ shared, runner }` of a recommendation. Pure |

`recommended` gives: `monthlySpending` = `spendAtMidpoint / 12`, rounded; the Social Security `startDate` and rounded `monthlyBenefit`; `iterations` `'99'`; the allocations of `mix.chosen` when there's a mix decision; and, in order, the purchase on the plan start date (when its amount is above 0) then each of `arrivalPurchases`, as `spia` rows with `ownQuote: false`, `rateSex`, `cola` when `annualIncrease` is above 0, and `paidWith` from `funding`.

## Page elements

| Page | Element | Contract |
|---|---|---|
| Scenario runner, Optimizer | `#play-game` | A `button type="button"`, for every tier, disabled while a run or search works. An invalid input shows its message and nothing opens |
| Scenario runner, Optimizer | `#play-game-note` | `role="status"`. Says when the new tab couldn't be opened; cleared at the next press |
| Game | `#play-new-plan` | Shown at the bank and the desk while a plan or interview is held. Asks with `play.newPlan.ask` |
| Game | `#road-clear-plan` | The same button on the road, by the driving controls, for the whole trip |
| Game | `#road-new-plan` | The ending's button, which now asks the same question |
| Game | `#road-start-over`, `#road-ending-start-over` | "Start this trip over"; the question says the plan stays |
