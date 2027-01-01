# Contract: the workflows

| | `tests.yml` | `ci.yml` | `deploy-azure.yml` | `nightly.yml` |
|---|---|---|---|---|
| Starts on | called by the other two | pull requests; `workflow_dispatch` | push to `master` touching the paths below | daily; `workflow_dispatch` |
| Runs | the fast set, four groups in parallel | `tests.yml` | `tests.yml`, then publish and deploy | the full .NET suite |
| Final result | success only if every group succeeded | the job `test` | the deploy job, or the failed group | the test step |
| Overlap | the caller's | a new push cancels the old run | one at a time, never cancelled; newest waits | none |
| Permissions | `contents: read` | `contents: read`; `statuses: write` for `start` and `test` | `contents: read` | `contents: read` |

## The groups in `tests.yml`

| Job | Runs |
|---|---|
| `dotnet-engine` | Core.Tests, StrategyLab.Tests, Optimizer.Tests, each without the slow set |
| `dotnet-web` | Web.Tests, without the slow set |
| `scripts` | `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"` |
| `browser` | the Playwright suite as today, with the `browser-test-results` artifact kept 14 days |

A group that finds no tests fails.

## The agent pipeline's status (unchanged)

On a `workflow_dispatch` run of `ci.yml`, the tested commit gets the status `CI / test (started by the agent workflow)`: `pending` at the start, then `success` or `failure` for all four groups together. It never stays pending, a cancelled run included. `agent-finish` keeps starting it with `gh workflow run ci.yml --ref <branch>`.

## Deploy paths

`MonteCarloSimulation.Web/**`, `MonteCarloSimulation.Core/**`, `MonteCarloSimulation.Optimizer/**`, `.github/workflows/deploy-azure.yml`, `.github/workflows/tests.yml`

## The slow set

A .NET test is in the slow set when it has `[Trait("Category", "Slow")]`. `dotnet test MonteCarlo.sln` runs everything; `--filter "Category!=Slow"` runs the fast set. A slow test names, in a comment, the fast test for the same behaviour.
