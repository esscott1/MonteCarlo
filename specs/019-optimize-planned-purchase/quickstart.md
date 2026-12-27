# Quickstart: checking #151

From `C:\src\MonteCarlo-151-optimize-planned-purchase` (Git Bash for Node):

```bash
dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~OptimizeWithAPlannedTaxDeferredPurchase_NeverStarvesIt"
dotnet test MonteCarlo.sln
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs
```

## Browser check (Plus)

1. Start the app from this worktree on a port other than 5091 and 5191, with a throwaway `Tiers__Plus__AccessCode` in the environment only. Enter the code on `/access.html`.
2. On the Scenario runner, add a 400,000 SPIA paid with Tax Deferred on January 1, 2030, then press Optimize.
3. Either the row stays and the run's summary shows it bought in some runs, or it's gone and the note says what replaced it. Check the note in English and Spanish.
4. Stop the app by its process id.
