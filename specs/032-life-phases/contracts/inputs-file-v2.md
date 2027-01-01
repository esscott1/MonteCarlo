# Contract: the saved inputs file, version 2

Version 1 ([029's contract](../../029-save-load-inputs/contracts/inputs-file.md)) with two changes.

1. `shared` gains:

```json
"lifePhases": { "slowGoAge": "75", "laterLifeAge": "85" },
"events": [
  { "kind": "mortgage", "date": "2036-05-01", "monthlyChange": "-500", "futureDollars": true },
  { "kind": "medicare", "premium": "1400", "costs": "432", "futureDollars": false },
  { "kind": "other", "name": "Travel", "date": "2030-01-01", "monthlyChange": "300", "futureDollars": false }
]
```

2. `lifePhases` is gone from `runner` and `optimizer`.

- Values are the strings in the fields, as in version 1, so an unfinished entry comes back as it was.
- `events` has 0 to 7 rows, at most one `medicare`. Medicare's date isn't saved: it follows the birthdate. `costs` is left out while it still follows the estimate.
- **Reading version 1**: ages 75 and 85, no events. If it held `lifePhases` rows, the result says so and the page's note names them as left out.
