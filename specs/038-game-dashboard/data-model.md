# Data Model: Play the game - dashboard fixes

Nothing is stored. These are the figures the change adds.

## `SimulationRunOutput.InflationFactors` (Core; `inflationFactors` in `/api/run`'s JSON)

| | |
|---|---|
| Type | a list of numbers, one per model year of the plan, in order |
| Value | that year's `RetirementYear.InflationFactor`: prices in that calendar year against 2026 |
| Depends on | the plan start date and the plan's length only |
| Sent to | every tier |

## The trip (`GameTrip.tripOf`)

| Field | On | Meaning |
|---|---|---|
| `startMonthly` | the trip | the plan's withdrawal ÷ 12: the starting monthly spend, in today's dollars |
| `inflation` | each year | the year's factor; 1 when the result has none |
| `monthlySpentToday` | each year | `monthlySpent` ÷ `inflation` |
| `monthlyDesiredToday` | each year | `monthlyDesired` ÷ `inflation` |
| `balanceDirection` | each year | `'up'`, `'down'` or null: the balance against the year before's, in whole dollars; null in the first year |

## The scales (`GameTrip.dials(trip)`)

| Dial | Maximum | With a starting spend of 0 |
|---|---|---|
| today's dollars | 2 × `startMonthly` | 1.25 × the largest `monthlyDesiredToday`, at least 1 |
| future dollars | 4 × `startMonthly` | 1.25 × the largest `monthlyDesired`, at least 1 |

Set when a trip starts (a new plan, another market, Start over, Drive again); kept when a decision's replay swaps the trip.

`GameTrip.maxLabel(value)`: 16000 → "16K"; 13200 → "13.2K"; 32000 → "32K"; 900 → "900".
