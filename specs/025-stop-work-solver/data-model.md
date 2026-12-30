# Data model: Stop-work date solver

Nothing is stored. These shapes live for one request. The JSON form is in [contracts/stop-work-api.md](contracts/stop-work-api.md).

## Question

| Field | Meaning | Rule |
|---|---|---|
| household inputs | the Scenario runner's `OptimizationInputs`, with the job | the job's end date is ignored |
| monthly spend | today's dollars a month | above 0 |
| survival target | percent | 50 to 99, decimals allowed, default 82.5 |

The one-more-year question has the household, the target and the **work years** already answered (0 to the horizon), and no spend.

## Work years

`N`, a whole number from 0 to the horizon.

- `N = 0`: no job in the plan.
- `N ≥ 1`: the job ends the day before the `N`th anniversary of the plan start.
- A job starting after that day is no job for that `N`.

The entered `Withdrawal` stays on the template, so graduated withdrawals move with the spend as they do in Optimize.

## Answer

| Field | `years` | `stopNow` | `notReachable` | `noJob` |
|---|---|---|---|---|
| spend, target, plan end date and age, not modeled | yes | yes | yes | yes |
| work years | 1 or more | 0 | none | none |
| last day worked | yes | none | none | none |
| age then | yes, on the last day worked | yes, on the plan start | none | none |
| survival reached | yes, at least the target | yes | none | none |
| Social Security start | yes | yes | none | none |
| annuities, replaced planned annuities | yes | yes | empty | empty |
| best survival and its work years | none | none | yes | none |

Which outcome:

- the spend is affordable at `N = 0` → `stopNow`, job or no job;
- else no pay entered → `noJob`;
- else the fewest `N` that allows it → `years`;
- else → `notReachable`.

**Plan end** is the plan start plus the horizon in years; working longer doesn't move it. Ages are whole years.

## One-more-year comparison

| Outcome | When | Figures |
|---|---|---|
| `compared` | `N` below the horizon | monthly spend at the target for `N` and `N + 1`, and the difference (it can be negative) |
| `noLongerFits` | `N` is the horizon | the spend for `N` only |
| `noJob` | no pay entered | none |

`noJob` comes first: with no pay, the answer is `noJob` even at the horizon.

Monthly figures are rounded to whole dollars as the runner's page rounds them.

## Inside the solver

- **Annuity plan**: a list of purchases (amount, level or COLA, funding, money-arriving row), and which planned purchases are kept.
- **Run results**: work years → the Optimize run's whole plan (recommendation and the parameters it was found with).
- **Screen results**: (work years, annuity plan) → pass or fail.
