# Quickstart: check the Financial Freedom Planner wording

Run from the worktree `C:\src\MonteCarlo-164-financial-freedom-planner`, in Git Bash for the Node and npm steps (CLAUDE.md: `bash` from PowerShell is the WSL launcher on this machine).

## 1. Build and the .NET tests

```bash
dotnet build MonteCarlo.sln
dotnet test MonteCarlo.sln -c Release
```

Expected: the build succeeds and every test passes. The Web tests that pin the messages and titles are updated (plan.md, Approach by requirement).

## 2. The Node tests and the i18n check

```bash
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs
node tools/i18n/review-sheet.mjs
git diff --stat docs/i18n-review.csv
```

Expected: `tools/i18n/i18n.test.mjs` passes, which means every changed English string has its Spanish and the review sheet is current. The regenerated `docs/i18n-review.csv` is committed with the Spanish.

## 3. The browser tests

```bash
cd tests/browser
npm ci                        # once per clone
npx playwright install chromium   # once per clone and Playwright version
npm test
```

Expected: every flow passes. If a layout baseline fails only because a label's box moved, review the diff and run `npm run test:update`, then `npm test` again.

## 4. Text search (SC-001)

Search the visitor-facing sources for the retired wording. The result must show only the allowed exceptions.

```bash
grep -rniE "Retirement Portfolio Explorer|Monte Carlo Portfolio Optimizer|Graduated Withdrawals|survival" \
  MonteCarloSimulation.Web/wwwroot/i18n/en.json MonteCarloSimulation.Web/wwwroot/i18n/es.json \
  MonteCarloSimulation.Web/wwwroot/*.html MonteCarloSimulation.Web/*.cs README.md .github/ISSUE_TEMPLATE
```

Expected: no matches, except `gordon.*` lines (research.md, section 3) and the Model Info strings, which are excluded. Retirement wording: `retirement` appears only in "full retirement age", "outside retirement accounts", and the excluded Gordon and Model Info lines.

## 5. Figures unchanged (FR-019, SC-003)

The engine, the Optimizer and the Strategy Lab compute no differently. Confirm the seeded results with the existing tests and the lab's self-checks:

```bash
dotnet test MonteCarloSimulation.Optimizer.Tests -c Release
dotnet test MonteCarloSimulation.StrategyLab.Tests -c Release
```

Expected: `OptimalEndpointTests` and the Optimizer tests that compare against the default result pass unchanged, since none of their expected figures are edited.

## 6. Look at it (optional)

```bash
dotnet run --project MonteCarloSimulation.Web
```

Open http://localhost:5091: the home page shows "Financial Freedom Planner", the heading "See where you really stand.", and the two tiles. Switch to Español to check the Spanish terms. Open the Spending Optimizer and check "Minimum confidence" and "Confidence range". Close the server cleanly afterwards (CLAUDE.md, Windows gotcha).
