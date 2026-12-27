# Quickstart: checking #151

Run everything from `C:\src\MonteCarlo-151-optimize-planned-purchase` (Git Bash for the Node tests).

## The regression test (FR-001)

```bash
dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~OptimizeWithAPlannedTaxDeferredPurchase_SpendsTheTaxDeferredMoneyOnce"
```

On the FR-001 commit it fails: Tax Deferred purchases add up to more than the Tax Deferred balance. After the fix it passes.

## Every suite

```bash
dotnet test MonteCarlo.sln
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs
node tools/i18n/review-sheet.mjs   # after any en.json/es.json change; then the i18n test passes
```

## In a browser (Plus)

1. Stop any stray web app you started yourself, then start this worktree's app on a free port other than 5091 and 5191. Give it a throwaway code in the environment only:
   ```powershell
   $env:Tiers__Plus__AccessCode = '<throwaway>'; dotnet run --project MonteCarloSimulation.Web --urls http://localhost:5291
   ```
2. Enter the code on `/access.html`, then open the Scenario runner.
3. **Annuity tab**:
   - Add annuity: Paid with offers Tax Deferred, Brokerage, Roth (Tax Deferred chosen), and the purchase date is the plan start date.
   - There's no Already owned option, line or footnote.
4. **The owner's scenario**:
   - Set the row to a 400,000 SPIA from Tax Deferred dated three years after the plan start, then press Optimize.
   - Afterwards no row is Already owned, the balances are the ones entered, and Tax Deferred rows (Optimize's own plus the planned one as left) add up to no more than the Tax Deferred balance.
   - The note names any change, removal or addition.
5. **Old links**: open a shared link made before this change with an owned annuity. The row is left out, and the note says so.
6. **Optimal page**:
   - Find optimal: the balances stay as entered, and the Annuity tab names the account and the plan start date.
   - Run in Scenario runner: the purchase is a planned row dated the plan start.
7. Stop the app by its process id.

## Run time (O11)

Build the FR-001 commit from `git archive` in the scratchpad and this worktree, both in Release. Time `POST /api/run/optimize` 12 times each, alternated, through the local web app as a Plus visitor:
- the regression scenario: after ≤ 2× before;
- the runner's defaults without annuities: about equal.

Keep the fastest of each.
