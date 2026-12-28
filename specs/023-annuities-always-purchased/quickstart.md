# Quickstart: checking that annuities are always bought

Run everything from the worktree `C:\src\MonteCarlo-159-annuities-always-purchased`.

## Automated

```bash
dotnet test MonteCarlo.sln
# from Git Bash:
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs
node tools/i18n/review-sheet.mjs   # then confirm docs/i18n-review.csv changed only where wording changed
```

Expected: all pass. The new checks:
- **Core**:
  - An After-tax purchase pays from Brokerage, then Roth.
  - It buys a share when both together are short.
  - Seeded runs without an annuity, and with a Tax Deferred planned purchase, are bit-identical to `master`.
  - `EngineFingerprint` is unchanged.
- **Optimizer**:
  - The plan-start purchase is a planned purchase and the balances are untouched.
  - The engine run of the chosen plan on the Optimizer's paths gives its survivors (SC-003).
- **Web**:
  - `paidWith` missing, `owned`, `brokerage` or `roth` is a 400 on `annuities[i].paidWith`.
  - A missing purchase date is a 400 on `annuities[i].purchaseDate`.
  - The Paid with options are pinned by `PagesTests`.
- **Node**: shared links write `t`/`a`; the hand-off rows; Gordon's messages.

## In a browser

1. Run the app: `dotnet run --project MonteCarloSimulation.Web` and open http://localhost:5091. Enter the Plus code on `/access.html`.
2. **Scenario runner, Annuity tab**:
   - Add annuity. Paid with shows Tax Deferred (selected) and After-tax only, and Purchase date shows the plan start date.
   - Run. The purchase year in a run's year table notes the purchase from Tax Deferred.
3. Change the row to After-tax and set Brokerage below the price.
   - Run. The year table shows Brokerage paying and Roth paying the rest.
4. **Optimal page**:
   - Find optimal with the defaults. The Tax Deferred field still shows its entered amount with no note under it, and the Annuity tab names Tax Deferred and the plan start date.
   - Select Run in Scenario runner. The runner's balances equal the Optimal page's, and Annuity 1 is Paid with Tax Deferred on the plan start date.
5. **Runner Optimize**: press Optimize. The balances stay, and the purchase is added as a planned row.
6. **Share scenario** with an After-tax annuity, then open the link in a new tab. The row comes back After-tax with its date.
7. Switch to Spanish and check the Annuity tab, the hand-off note and the results wording.

## Measuring (gate 4)

Release build, local web app, Plus visitor, the Optimal page's defaults: the fastest of 12 runs, alternated with a `master` build. Report both run times and the new decision (the amounts, the payments, and the 82.5% spend without and with each purchase).
