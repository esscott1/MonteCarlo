# Quickstart: validating the stop-work solver

Shapes and messages are in [contracts/stop-work-api.md](contracts/stop-work-api.md).

## Tests

```bash
dotnet test MonteCarlo.sln
node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"
cd tests/browser && npm test
```

The solver tests check its answers against every number of years run through Optimize, so they are the slow ones.

## By hand

1. `dotnet run --project MonteCarloSimulation.Web`
2. Open http://localhost:5091/access.html and enter the Plus code.
3. On the Scenario runner, enter a job ($10,000 a month from the plan start) and run once.
4. In the browser's console, post the request the page would send, with the two extra fields:

```js
const ask = async (path, extra) => {
  const request = { /* the body of the last /api/run request, from the Network panel */ };
  const started = performance.now();
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...request, ...extra }) });
  console.log(response.status, ((performance.now() - started) / 1000).toFixed(1) + ' s', await response.json());
};
await ask('/api/run/stop-work', { monthlySpend: 12000 });
```

Expect:

| Ask | Outcome |
|---|---|
| `monthlySpend: 3000` | `stopNow`, 0 years |
| `monthlySpend: 12000` | `years`, 1 or more (the default household affords about $9,100 without working) |
| `monthlySpend: 100000` | `notReachable`, with `best` |
| `monthlySpend: 12000` and no job pay | `noJob` |
| `survivalTarget: 90` | never fewer years than at 82.5 |
| `/api/run/stop-work/one-more-year` with the answered `workYears` | `compared` |
| without the Plus code | 403 |

5. **Agreement with Optimize (FR-009).** Set the job's end date to the answer's `lastDayWorked` and press Optimize: it shows at least the asked spend. Set it a year earlier: it shows less.

## Timing (SC-004)

With the default household and a $10,000 a month job, time several round spends between the `stopNow` amount and the largest spend any year allows. None takes over 10 s, and at least 9 in 10 are within 5 s. Time the follow-ups too (another target, one more year, a not-reachable spend): none over 10 s.

After the merge, time a few on the live site too. It isn't part of SC-004, but the live site probably has fewer cores; report what it takes.
