# Quickstart: checking the "Balances as of" date

Run from the worktree `C:\src\MonteCarlo-165-balances-as-of`.

## Automated

```bash
dotnet test MonteCarlo.sln -c Release
node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"   # from Git Bash
cd tests/browser && npm ci && npx playwright install chromium && npm test
```

All pass. `flows/plan-start.spec.js` covers the default at several dates, what follows it, links, hand-offs and Back.

If `dotnet restore` fails in Git Bash with `Value cannot be null (path1)`, run it from PowerShell.

## By hand

`dotnet run --project MonteCarloSimulation.Web`, then http://localhost:5091 (the main folder's app must not be running on that port).

1. Scenario Runner, Demographics: "Balances as of" holds the first of this month (1/1/2027 until February 2027), with the hint under it. Hover for the tooltip.
2. Your Money: the line names the same date. Change the date, come back: it follows. Clear the date: the line goes.
3. Employment: the start date matches; the end is "Last day of work". Enter pay, leave it empty, Run: "Enter your last day of work."
4. Run, Share scenario, change the date, open the copied link: the link's date is back.
5. Spending Optimizer: steps 1 to 3 again, then Find optimal and Run in Scenario Runner: the date carries over.
6. Switch both pages to Spanish and read the same places.
7. In Firefox: change the date, follow the link home, press Back: your date is still there.
8. Model Info: the Spending Optimizer's section says its plan starts 1/1/2027.
