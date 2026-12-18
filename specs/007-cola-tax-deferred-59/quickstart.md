# Quickstart: checking the 59½ COLA rule

Run from `C:\src\MonteCarlo-124-cola-tax-deferred-59`.

## Automated

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
```

Expected: every test passes, including the new Core (59½ date), Optimizer (no Tax Deferred COLA candidates before 59½, step count) and Web (400 on `annuities[i].cola`) tests.

## In a browser

1. `dotnet run --project MonteCarloSimulation.Web`, open http://localhost:5091/access.html and enter the Plus code, then open the Scenario runner.
2. Birthdate 1969-07-07, Plan start date 2027-01-01 (57½). Annuity tab → Add annuity → Paid with: Tax Deferred, Purchase date 2027-01-01, tick the COLA.
3. As soon as the COLA is ticked, the row shows "A COLA annuity bought with Tax Deferred money can't start paying before 59½…" naming Jan 7, 2029. Press Run: the Annuity tab is open, the browser points at the COLA box, and nothing runs. Change the birthdate to 1966-01-01 and back: the message goes and comes back without touching the row.
4. Change the purchase date to 2029-01-07: Run works. Change it back, switch Paid with to Brokerage: Run works. Untick the COLA with Tax Deferred: Run works.
4a. Tick the COLA again with Tax Deferred, purchase date 2028-01-01, and choose DIA: with Payments start 2029-07-01 Run works (a DIA is judged by its first payment); with 2029-01-06 the message is back.
5. Switch to Spanish: the message is in Spanish.
6. Optimize (Plus) on the defaults: the annuity bought, if any, is level when paid with Tax Deferred money, or after-tax with or without the COLA.
7. Optimal page, Find optimal with the defaults: the recommendation buys no Tax Deferred COLA annuity.
