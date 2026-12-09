# Quickstart: checking Roth contributions in working years

Run everything in the worktree `C:\src\MonteCarlo-120-roth-contributions`.

## 1. Tests

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs     # from Git Bash
```

**Expected:** all pass, including:
- the new component and cash-flow tests;
- lean = full with a job;
- the lab's harness tests.

## 2. Bit-identity without a job

Save seeded engine runs and the Optimal default result before the Core change, then compare them after (the same method as #118's baseline compare). **Expected:** identical, number for number (SC-001).

## 3. The Strategy Lab

```bash
dotnet run -c Release --project MonteCarloSimulation.StrategyLab -- --set contributions --quick
dotnet run -c Release --project MonteCarloSimulation.StrategyLab -- --set contributions --publish
```

**Expected:**
- the comparison prints the mean change with its 95% interval, and the shares of households lowered past 0.5% and raised;
- `--publish` changes only `contributions` in `wwwroot/model-info/strategy-lab.json` (`git diff` shows nothing else);
- if `passesBar` is false, stop and report to the owner (research R7).

## 4. The Scenario runner

`dotnet run --project MonteCarloSimulation.Web`, then open http://localhost:5091.

1. **Defaults plus a job.** Employment: $12,000 a month, from the plan start for 4 years. Run, then expand a run.
   - **Expected:** each working year's net breakdown says what went to Roth (up to the inflated $8,600 a person at 50+), the Roth balance rises by it, and the amount saved to Brokerage falls by it. Years after the job show no contribution.
2. **A job that only covers spending.** Set the monthly withdrawal close to the job's after-tax pay and run.
   - **Expected:** the Brokerage withdrawal carries the contribution footnote, and the net still adds up.
3. **Married filing jointly.**
   - **Expected:** about twice the contribution, never more than the wages.
4. **No job.**
   - **Expected:** no contribution anywhere, and results as before.
5. **Español.**
   - **Expected:** the new text is in Spanish.

## 5. The Optimizer and Model Info

- **Find optimal** with the same job. **Expected:** it completes about as fast as before (SC-005), and the spend reflects the contributions.
- **Model Info.** **Expected:** a "Roth contributions while working" section with the lab's numbers and the rule the app uses.
