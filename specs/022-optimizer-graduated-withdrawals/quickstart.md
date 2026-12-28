# Quickstart: checking graduated withdrawals on the Optimizer

## Automated

```bash
dotnet test MonteCarlo.sln
# from Git Bash
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs
```

Look for: Core's offset tests (each year spends start + offset, never below $0; lean and full runs agree), the Optimizer's `WithdrawalOffsets` and savings-raise-the-start tests, the web tests for `/api/optimal` with changes (Plus streams, Free 403, signed amounts accepted), `PagesTests` (seven tabs on the Optimal page), and `tools/graduated-plan/`.

## In a browser

1. `dotnet run --project MonteCarloSimulation.Web`, open http://localhost:5091/access.html and enter the Plus code.
2. Open the Optimizer. Note the starting spend from Find optimal with the defaults.
3. On Graduated Withdrawals, add −1,000 in year 8 and −1,000 in year 18. Each row shows its age and running change (start − $1,000, start − $2,000).
4. Find optimal. The starting spend is higher than in step 2; the card lists the two later amounts ($1,000 and $2,000 below the start), and each row shows its amount.
5. Edit a change: the rows' amounts disappear until the next result.
6. Run in Scenario runner: Monthly Withdrawal = the start, and the runner's Graduated Withdrawals tab holds the two totals with years 8 and 18. Survival lands near 82.5%.
7. Add −20,000 in year 5 and Find optimal: that year shows $0 a month and the message names it.
8. As Free (Use the Free version on the access page): the tab is locked with the Plus badge.
9. On the Scenario runner, its own tab and Optimize behave as before.
