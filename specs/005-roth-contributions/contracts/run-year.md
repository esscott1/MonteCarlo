# Contract: a year in `POST /api/run`'s response

There are no new request fields: the app decides (FR-006), so `RunRequest`, `OptimalRequest`, the hand-off and shared links are unchanged.

Each `result.runs[i].years[j]` gains two numbers (camelCase JSON). Both are sent to every visitor; neither is in `FreeRunView.TaxDetailFields`:

| Field | Type | Meaning |
|---|---|---|
| `rothContribution` | number | Dollars put into Roth this year as a contribution (0 when none). |
| `rothContributionFromBrokerage` | number | The gross Brokerage sale that funded part of it. It's already inside `brokerageWithdrawal`, and its gains are inside `realizedGains`. |

**Changed meaning, in contributing years only:** `incomeSurplusToBrokerage` and `rmdSurplusToBrokerage` are what was deposited to Brokerage after the part that went to Roth.

**The page's identity** (`app.js`): `yearWithdrawals(yd) − yearTaxes(yd)` = `withdrawal + irmaaSurcharge + incomeSurplusToBrokerage + rmdSurplusToBrokerage + rothContribution`.

With no job, both new fields are 0 and every other field is unchanged, byte for byte apart from the two new keys.
