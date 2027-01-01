# Quickstart: validating the faster checks

## Locally

```bash
dotnet build MonteCarlo.sln -c Release
dotnet test MonteCarlo.sln -c Release --no-build                                # everything, slow set included
dotnet test MonteCarloSimulation.Optimizer.Tests -c Release --no-build --filter "Category!=Slow"
node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"                   # from Git Bash
cd tests/browser && npm test
```

Expected: all pass. `git diff --stat origin/master` shows nothing under the Core, Optimizer, Web or StrategyLab projects.

**The fast set still protects the solver** (in a scratch copy, never committed): make `StopWorkSolver` answer one year more, then one year fewer. The fast set fails both times.

## On GitHub, before the pull request

`gh workflow run ci.yml --ref feature/177-faster-pr-to-live` runs the branch's own version of the PR check, with no pull request. It gives the times for SC-001 and SC-003 and shows the agent's status on the commit.

**Failures and the deploy** are rehearsed on four temporary branches, `test/177-engine`, `test/177-web`, `test/177-scripts` and `test/177-browser`. Each breaks one test in that group and has a rehearsal version of `deploy-azure.yml` that starts on a push to that branch, has its own concurrency group, prints a line instead of publishing, and contains no secret.

| Expect | On |
|---|---|
| The broken group fails and is named; `test` fails; the agent's status ends as a failure | all four |
| The publishing job doesn't run | all four |
| A nightly rehearsal fails and its summary names the broken test | `test/177-engine` |
| With the test fixed, two quick pushes run one after the other, and both reach the printed line | `test/177-scripts` |

The four branches are listed, then deleted, when the results are recorded.

## After the merge

- Time the first deploy (SC-002) and check both site addresses about a minute after it ends.
- Start `nightly.yml` by hand once and confirm it runs every .NET test.
