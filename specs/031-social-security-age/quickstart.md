# Quickstart: checking the age beside the Social Security start date

Run from the worktree `C:\src\MonteCarlo-180-social-security-age`, in Git Bash.

## Automated

```bash
# Once per clone: (cd tests/browser && npm ci && npx playwright install chromium)
node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"
dotnet test MonteCarlo.sln -c Release
(cd tests/browser && npm test)
```

All pass. `flows/social-security-age.spec.js` covers the wording, every way the dates change, and the narrow window.

## By hand

`dotnet run --project MonteCarloSimulation.Web`, then http://localhost:5091, Scenario runner, Other Income.

1. "Age 62" shows beside the default start date, 7/7/2031.
2. Pick 11/7/2033: "Age 64 and 4 months".
3. Clear the month, or enter a 2029 date: the age goes away.
4. Change the birthdate to 7/7/1968 in Demographics: "Age 65 and 4 months" beside 11/7/2033.
5. Switch to Spanish: "65 años y 4 meses".
6. Narrow the window to a phone's width: the page doesn't scroll sideways.
