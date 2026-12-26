# Contract: `withdrawalChanges` on the Scenario runner's endpoints

Applies to `POST /api/run`, `POST /api/run/optimize` and `POST /api/run/optimize-social-security`. They all read `RunRequest`. `/api/optimal` is unchanged.

## Request (added field)

```json
{
  "withdrawal": 90000,
  "withdrawalChanges": [
    { "year": 5,  "amount": 96000 },
    { "year": 20, "amount": 78000 }
  ]
}
```

- `withdrawalChanges` is optional; missing or `[]` means none, and the response is byte-identical to today's for the same run.
- `amount` is annual dollars in today's dollars (the page sends monthly × 12, like `withdrawal`).
- Rows may come in any order.

## Order of checks (unchanged pattern)

1. Validation: 400 validation problem, with keys as in data-model.md.
2. `FreeTier.LockedInputs`, then `FreeTier.LockedAnnuity`, then **`FreeTier.LockedWithdrawalChanges`**: 403 validation problem keyed `withdrawalChanges[i]` for a visitor without `graduated-withdrawals`.
3. `FreeTier.SplitAccounts`, then the run.

## Response

- `/api/run` echoes `parameters.withdrawalChanges` as `[{ "year": 5, "amount": 96000 }, …]`. Each year's `withdrawal` in `runs[i].years[j]` is the planned amount in force, inflated and prorated.
- `/api/run/optimize` streams as today. `result.spendAtMidpoint` and its siblings are starting amounts: the plan with every row multiplied by `spendAtMidpoint ÷ withdrawal` is the one searched.
- `/api/run/optimize-social-security` compares claiming ages with the rows as entered.
