# Contract: `/api/run` results

Each run in `result.runs` gains two fields. Nothing else in the response changes, and no other endpoint changes.

```json
{
  "years": [ "… to the end of the plan, or to the first short year, as today …" ],
  "failureYear": 24,
  "laterYears": [ "… the years after it, same shape as years …" ],
  "shortYears": [24, 25, 26, 31]
}
```

- A run that lasted: `"laterYears": []`, `"shortYears": []`.
- `failureYear`, `failed`, `endingBalance` and the other figures of a run are calculated from `years`, as today.
- `laterYears` entries follow the tax-detail rules of `years` for a visitor without `tax-detail`, and the class-return rules for one without `game`.
- Each year gains `annuityPaymentsEach`, a list beside `annuityIncomeEach`.
- `output.balanceBands`, `allRates` and the summary aggregates are unchanged: a run counts as $0 from its failure year.
