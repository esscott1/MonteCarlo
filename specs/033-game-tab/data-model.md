# Data model: Game tab

## Per-class returns (Core, in the run results)

| Field on `RunYearDetail` | Meaning |
|---|---|
| `StockReturn`, `BondReturn`, `CashReturn` | the year's annual draw for each class, as fractions; null without an asset mix |

Rule: `StockWeight × StockReturn + BondWeight × BondReturn + CashWeight × CashReturn` is `RateOfReturn`, bit for bit.

## Trip (browser only, `GameTrip.build(view, market, { preview })`)

| Field | Meaning |
|---|---|
| `market` | `worst`, `p10`, `p50`, `p90`, `best` |
| `startBalance` | the starting total |
| `years[]` | one per year the run has, cut to 3 in the preview |
| `ending` | `{ kind: 'finish', year, age, balance }`, `{ kind: 'shortfall', year, age, short, share, stillReceived, locked }` or `{ kind: 'preview' }` |

### Trip year

| Field | Meaning |
|---|---|
| `calendarYear`, `months` | the year and the months of it the plan covers |
| `spent`, `desired` | the year's spending and the plan's spending, future dollars |
| `monthlySpent`, `monthlyDesired` | those ÷ `months` |
| `balance`, `charge` | the total at the year's end (never below 0) and its share of `startBalance`; `charge` is null when `startBalance` is 0 |
| `recharge[]` | any of `socialSecurity`, `annuity`, `pay`, `moneyArriving` |
| `returns` | `{ stocks, bonds, cash }`, a class with 0% allocation left out; null when the results carry none or in the preview |
| `signs[]` | `{ type: 'phase', key }` or `{ type: 'event', kind, name }`, in date order; no events in the preview |
| `rough` | true in a shortfall year |

## Market button

| Button | Place in `RunStory.ranked(runs)` |
|---|---|
| Worst case | first |
| 10th, 50th, 90th percentile | `floor((n - 1) × 0.1 / 0.5 / 0.9)` |
| Best case | last |

## Feature

`game`: in Plus and Pro. Without it: the preview on the page, and no class returns in `/api/run`'s response.
