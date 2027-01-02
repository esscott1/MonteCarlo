# Quickstart: checking the dashboard fixes

In the worktree `C:\src\MonteCarlo-197-game-dashboard`.

## Automated

```bash
dotnet test MonteCarlo.sln --filter "Category!=Slow"
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs      # from Git Bash
cd tests/browser && npm test
```

## By hand

1. `dotnet run --project MonteCarloSimulation.Web`, open http://localhost:5091/access.html and enter a Plus code, then open Play the game and upload a saved inputs file (or answer Thomas) with a monthly spend of $8,000.
2. On the road, the lower right shows two speedometers. The left one says today's dollars, reads "0" to "16K", and its needle points straight up. The right one says future dollars and reads "0" to "32K".
3. Drive a few years without deciding: the today's-dollars needle stays put (unless an event starts or a year falls short); the future-dollars needle creeps right.
4. Press minus: both needles' planned-spend marks move left from next year, never right. Press plus: right, never left. The end labels don't change.
5. Between minus and plus the text is "$8,000 a month, in today's dollars" (then the changed amount), with no year.
6. Beside the balance, a green ▲ in a year the balance rose and a red ▼ in one it fell; none in the first year.
7. Switch to Spanish and to dark mode: the captions, the text and the arrow's colours still read.
8. Narrow the window to a phone's width: the balance gauge and both speedometers are whole, with nothing overlapping.
9. As a Free visitor (no code), the preview shows the same two speedometers and the arrow, with no minus and plus.
10. A life phase's or an event's green sign hangs over the road from a post on the left; the car drives under it, and the mile markers and returns signs are still at the roadside.
11. Open the Scenario runner's Game tab: its one speedometer and its gauge are as before.

## As measured

`/api/run` for the default plan (Release, a Plus visitor, 99 runs, 40 requests a round, five rounds each, alternated with `master`, on a machine that was not idle):

| | Fastest | Range of the rounds' fastest | Response |
|---|---|---|---|
| `master` | 231.2 ms | 231 to 295 ms | 7.25 million characters |
| This branch | 239.4 ms | 239 to 300 ms | 7.24 million characters |

The two are within the rounds' own spread. Runs aren't seeded, so a response's size varies by more from one request to the next than the new list adds (one number per model year, 38 for the default plan).
