# Quickstart: checking that money arriving no longer pays for annuities

Run from `C:\src\MonteCarlo-125-no-arrival-annuity-source`.

## Automated

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
```

Expected: every test passes, including the old-link mapping tests and `paidWith: arrival1` → 400.

## In a browser

1. `dotnet run --project MonteCarloSimulation.Web`, enter the Plus code on http://localhost:5091/access.html, open the Scenario runner.
2. Other Income: add money-arriving rows (three). Annuity tab → Add annuity: Paid with lists Already owned, Tax Deferred, Brokerage, Roth only.
3. Paid with Brokerage, purchase date January 1 after the first row's year: Run works, and the year table notes the purchase from Brokerage.
4. Optimize on the defaults ($1M after-tax in year 10): if it buys after the money arrives, the note says bought from Brokerage on that date, the annuity row is Paid with Brokerage with that purchase date, and the money-arriving row keeps $1,000,000. A run's year table shows the purchase in the year of its date (not the arrival's year), from Brokerage; some runs buy only a share (Brokerage keeps room for the sale's tax), which the table says.
5. Optimal page, Find optimal on the defaults: the card and Annuity tab describe any purchase after money arrives as from Brokerage on its date; the money-arriving row isn't lowered. Run in Scenario runner fills it as in step 4.
6. Open an old shared link holding a money-arriving purchase (one from the scenario-link tests): the annuity opens Paid with Brokerage on the mapped date and runs.
7. Switch to Spanish: the reworded texts are in Spanish.
