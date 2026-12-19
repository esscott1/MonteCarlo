# Data model: sorting the results table

All in the browser; nothing new from the server.

## Sort state (`view.sort`)

| Field | Values | Notes |
|---|---|---|
| `column` | one of `RunSort.COLUMNS`: `run`, `endingBalance`, `lowestBalance`, `avgReturn`, `avgTaxRate`, `highestReturn`, `lowestReturn`, `failureYear` | the `runner.table.*` key suffix of the heading |
| `direction` | `ascending` / `descending` | also the heading's `aria-sort` value |

Absent (`undefined`) means run-number order with no heading sorted (FR-003).

**Transitions** (`RunSort.next(sort, column)`, FR-002):

| Current | Activated heading | Next |
|---|---|---|
| none | any *c* | *c* ascending |
| *c* ascending | *c* | *c* descending |
| *c* descending | *c* | *c* ascending |
| *c* either | another *d* | *d* ascending |

**Lifetime** (FR-010): set on the results' `view`; kept through `renderView` redraws of the same `view` (language, tier); gone with any new `view` (new results, loading, errors, a failed request); never stored.

## A run's sort keys (`RunSort.key(run, index, column)`, FR-004)

From a `RunSummary` in `/api/run`'s `output.result.runs` (camelCase), compared as the cell shows it:

| Column | Source | Key |
|---|---|---|
| `run` | position | `index + 1` |
| `endingBalance` | `endingBalance` | whole dollars, read back from the cell's own currency format (`Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })`, as `formatCurrency`) |
| `lowestBalance` | `lowestBalanceValue` | whole dollars, as above (the amount only, not `lowestBalanceYear`) |
| `avgReturn` | `averageAnnualReturn` | percent to two decimals, read back from `(Number(v) * 100).toFixed(2)` (`formatPercent`'s expression) |
| `avgTaxRate` | `averageTaxRate` | percent to two decimals |
| `highestReturn` | `highestReturnValue` | percent to two decimals (the rate only, not `highestReturnYear`) |
| `lowestReturn` | `lowestReturnValue` | percent to two decimals (the rate only, not `lowestReturnYear`) |
| `failureYear` | `failureYear` when `failed` | the year; a survivor `Infinity` |

A text with a leading "-" that reads zero ("-$0", which `Intl` prints for any value that rounds to zero from below and for `-0` itself; "-0.00") is `-Number.MIN_VALUE`, just below a shown 0; two such texts are equal. Ties are broken by run number ascending in both directions (FR-005): descending flips the key comparison only, so it is not the ascending order reversed.

These are exactly the fields the cells in `renderPerRunTable` format today (`formatCurrency(run.endingBalance)`, `formatCurrency(run.lowestBalanceValue)`, `formatPercent(run.averageAnnualReturn)`, `formatPercent(run.averageTaxRate)`, `formatPercent(run.highestReturnValue)`, `formatPercent(run.lowestReturnValue)`, `run.failureYear` when `run.failed`); `PagesTests` pins both sides.
