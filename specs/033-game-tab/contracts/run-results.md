# Contract: per-class returns in `/api/run`

Each year of each run, and of `lastSuccessfulRun`, gains three figures for a visitor with the `game` feature:

```json
{ "calendarYear": 2031, "rateOfReturn": 0.0612, "stockReturn": 0.0904, "bondReturn": 0.0181, "cashReturn": 0.0338 }
```

- Annual draws as fractions, like `rateOfReturn`; in a partial year they are still the annual figures.
- Weighted by `parameters.assetMix`, they give `rateOfReturn`.
- Without `game`, the three properties are absent from every year. Nothing else in the response depends on `game`.
- `tax-detail` keeps working as today and is independent: each of the four combinations of the two features is a valid response.
- The request doesn't change. No other endpoint's response changes.
- `/api/me` lists `game` among a Plus or Pro visitor's features and in each offer's features.
