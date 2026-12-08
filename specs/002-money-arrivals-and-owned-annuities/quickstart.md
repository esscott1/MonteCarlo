# Quickstart: checking the feature end to end

## Prerequisites

- The worktree is `C:\src\MonteCarlo-114-money-arrivals`, on branch `feature/114-money-arrivals`.
- The .NET 10 SDK and Node 22.
- A Plus access code, from user-secrets `Tiers:Plus:AccessCode`.

## 1. Automated tests

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
```

Expected: everything passes, including the new tests in `MoneyArrivalTests`, `AnnuityTests`, `LeanRunTests`, `CashFlowTests`, the Web validation and Free-tier tests, and the scenario-link and Gordon tests.

## 2. Bit-identity against the baseline

Use the baseline captured before the first code change (plan phase 1) and compare it after the change:
- the seeded engine outputs for the test households and the page default (byte-for-byte JSON);
- the Optimal default result (`OptimalDefaults`);
- `dotnet run -c Release --project MonteCarloSimulation.StrategyLab -- --quick`, whose `summary.json` numbers must equal the baseline's. The output folder name changes, because the engine fingerprint covers the report's shape.

## 3. In the browser

Run `dotnet run --project MonteCarloSimulation.Web`, open http://localhost:5091/access.html, and enter the Plus code.

1. **Scenario runner, defaults.** Run. The results should equal a run of today's page with the same seed: one after-tax row of $1,000,000 in year 10, no annuity.
2. **Arrivals.**
   - Add a Tax Deferred row of $300,000 in year 3 and run.
   - In the year table, that year notes "$300,000 into Tax Deferred", and the next year's Tax Deferred balance includes it.
   - Before 59½ it isn't drawn.
   - Add a third row: **Add** disappears. Remove one: it comes back.
3. **Horizon.** Set a row's years past the horizon. The form refuses it with the row named. Sending the same request with the browser's dev tools returns a 400.
4. **Annuities.**
   - Add **Annuity 1**: SPIA, tax-deferred, $1,500/month.
   - Add **Annuity 2**: DIA, after-tax, $250,000, $2,200/month from a date four years out, with a COLA.
   - Run. Each year lists "Annuity 1" and "Annuity 2" with their own amounts.
   - Annuity 2 pays nothing before its date, and its tax-free basis footnote is shown.
   - Ticking the COLA lowers only that row's payment by 10%.
5. **Share.**
   - Press Share scenario and open the link in a new tab: every row comes back and runs.
   - Open the pinned version-1 link from the test file: one after-tax row and one annuity row.
6. **Optimal page.**
   - Add a Tax Deferred row and run Find optimal: the result reflects it.
   - Run in Scenario runner: the runner shows every row, plus the bought annuity as one row.
7. **Free.** Use "Use the Free version" on the access page.
   - Each page shows one locked money-arriving row with the Plus badge and no **Add**.
   - The runner's **Add annuity** is locked with the badge.
   - A request with an arrival or an annuity returns a 403.
8. **Gordon.** Go through the setup with an inheritance. The question says "years after you retire", and row 1 is filled as after-tax.
9. **Spanish.** Switch the language. Every new label, note and message is in Spanish.
10. **Planned purchases (US4).**
    - Add an annuity paid with **Brokerage**: a SPIA, $400,000, purchase date seven years after the Retire On date, and **Use this rate**. The rate is for the age on that date.
    - Run. In the purchase year, the Withdrawal cell notes the purchase, Brokerage falls by about the price, and the Taxes cell includes the sale's gains tax. The annuity pays from that date, and nothing in the years before.
    - Switch it to **Tax Deferred**: no tax on the transfer, and every payment is ordinary income.
    - Lower Brokerage until some runs can't pay the price: those runs buy part, the year notes the share and the lower payment, and the summary says in how many runs it was bought in full.
    - Add a DIA paid with **Money arriving 1**: the purchase date shows January 1 after that row's year, and the start date accepts only dates up to 2 years after it. That row's deposit falls by the price.
    - Share the scenario and open the link: the sources and dates come back.

## 4. Timing

Time the Optimal page's default request (Release, same machine) before and after. It should be no more than 5% slower.
