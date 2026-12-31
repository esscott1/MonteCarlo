# Quickstart: checking "Plan through age"

Run from the worktree `C:\src\MonteCarlo-166-plan-through-age`.

## Automated

```bash
dotnet test MonteCarlo.sln -c Release
node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"   # from Git Bash
cd tests/browser && npm ci && npx playwright install chromium && npm test
```

All pass. `flows/plan-through-age.spec.js` covers the rule on the page, the messages, links, the hand-off and Gordon's action.

## By hand

`dotnet run --project MonteCarloSimulation.Web`, then http://localhost:5091.

1. Both pages, Demographics: "Plan through age" holds 95; the line under it names the end date, 95 and the years.
2. Change the birthdate and the start date: the age stays, the line follows.
3. Enter 40, then 120, leaving the field each time: each message shows; Run stops there.
4. Run: the results name the years the line gave.
5. Share scenario, change the age, open the copied link: the shared age is back.
6. Spending Optimizer, age 90: Find optimal, then Run in Scenario Runner: 90 carries over.
7. Switch to Spanish and read the same places.
8. Model Info: the Spending Optimizer's section says a 40-year plan.
