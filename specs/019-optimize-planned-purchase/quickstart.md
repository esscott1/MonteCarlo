# Quickstart: checking #151

Run everything from the worktree `C:\src\MonteCarlo-151-optimize-planned-purchase`. Run the Node tests from Git Bash.

## 1. The suites (before and after)

```bash
dotnet test MonteCarlo.sln
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs
```

Compare the pass counts with the baseline recorded in tasks.md (T001).

## 2. The regression test (FR-001)

```bash
dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~Optimize_NeverSpendsTaxDeferredMoneyAPlannedPurchaseWillUse"
```

- **Before the fix**: it fails. Its message names the Tax Deferred taken by Optimize's own purchase plus the planned price, against the 1,000,000 balance. The output is recorded in tasks.md.
- **After the fix**: it passes.

## 3. The Optimizer and endpoint cases

```bash
dotnet test MonteCarloSimulation.Optimizer.Tests --filter "FullyQualifiedName~Planned"
dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~RunOptimizeEndpointTests"
node --test tools/handoff-annuities/handoff-annuities.test.mjs
```

## 4. Byte-identical without planned purchases (FR-013)

Run the scratch hash harness, which is not committed: on the baseline (T005) and again after the fix (T036). The seven hashes and step counts must match. Both lists go in tasks.md.

## 5. In the browser (gate 4)

1. Run `dotnet run --project MonteCarloSimulation.Web`, open http://localhost:5091, and enter a Plus code on `/access.html`.
2. On the Scenario runner's Annuity tab, add an annuity: Paid with Tax Deferred, purchase date three years after the plan start, investment 400,000.
3. Press **Optimize**. Check that:
   - the planned row is still Paid with Tax Deferred, never Already owned;
   - if Optimize moved it, the same row shows the plan start date and a new Return (monthly $), and the note says so in a sentence;
   - Tax Deferred is lowered only by an annuity Optimize bought itself, shown as its own Already owned row;
   - switching to Spanish translates the note's new sentence.
4. Run the scenario. In the year table, the planned purchase is bought (in full, or in part only in weak markets).
