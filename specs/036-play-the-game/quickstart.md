# Quickstart: checking Play the game

## Once

```bash
dotnet build MonteCarlo.sln
cd tests/browser && npm ci && npx playwright install chromium
```

Run the app: `dotnet run --project MonteCarloSimulation.Web`, open http://localhost:5091. To see the full game, enter a Plus code on `/access.html` (local runs are tiered too).

## The tests

```bash
dotnet test MonteCarlo.sln --filter "Category!=Slow"
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs      # from Git Bash
cd tests/browser && npm test
```

| Pull request | New tests that must pass |
|---|---|
| A | `tools/plan-request`, `tools/trip-player`, `tools/game-trip` (the split); `PagesTests` (the tile, `play.html`, the `--play-*` pairs); `flows/play-drive.spec.js`, `flows/play-preview.spec.js`; the Game tab's `flows/game.spec.js` and `later-years.spec.js` unchanged |
| B | `tools/thomas-script` (its guard included); `RunCheckTests`; `flows/play-thomas.spec.js` |
| C | `ReplayTests`, `ReturnToWorkTests`, the copy tests of `ParametersCopy` and `Scenario.Copy`; `GameDriveTests`; `tools/drive-decisions`; `flows/play-decisions.spec.js` |

## By hand

**A. Drive a saved plan** (stories 1 and 2)

1. On the Scenario runner, Save inputs. On the splash page choose "Play the game", then Upload saved inputs: the road appears without a question.
2. Play. Each year: a mile marker (year, age, spent), then a returns sign; the mirror shows the year before; the gauges move.
3. Choose "Worst case" with a high monthly spend in the plan: rough road and smoke in the short years; the wall only if nothing comes in at the end.
4. At the ending: Save the plan, and Open in the Scenario runner (it opens, fills and runs).
5. Compare a year's spent figure and balance with the same run's year table on the Scenario runner's Game tab for the same file: not possible across two separate random runs, so this is what `play-drive.spec.js` checks against the `/api/run` answer the page itself received.
6. Use "Use the Free version" on `/access.html`, reload: three years of the 50th percentile, blank returns signs, the signpost. Enter the code in the tab the signpost opens: the game unlocks with the plan kept.
7. Switch to Spanish and dark, and turn on reduced motion in the browser's settings: Previous year and Next year replace the motion.

**B. Thomas** (story 3)

1. Choose "Go inside". Answer the eleven essentials; give a birthdate in the future once and see Thomas explain and ask again.
2. At "$1,000,000 arrives 10 years in", choose "Change it" and say none.
3. Confirm the rest, read the summary, Save, and open the file in the Scenario runner: every answer is in its field and Money arriving is empty.
4. As a Free visitor: Thomas states the locked defaults without asking.

**C. Decisions** (stories 4 to 7)

1. Drive the 10th percentile of a plan that falls short. Note the year the road turns rough. Start over, press − three times in the first years: the rough road starts later; the years before the first press read the same.
2. With a job in the plan: take the off-ramp early; later take the on-ramp; stay past the planned last day on another trip.
3. Turn for Social Security at 62, 67 and 70 on three trips of the same market; compare the recharge line and the endings.
4. Pull into the annuity station at 70, buy with Tax Deferred money, drive on: the income is in the recharge line, and the decision is in the ending's list with the comparison against the plan as set up.
5. Save at the ending and open the file in the Scenario runner: the new last day of work, Social Security start, the annuity as a planned purchase and the spend change as a Life Phases event are there; a return to work is named as left out.

## Measurements to record in the pull requests

- A: time from choosing a file to the first frame of the road (local, Release). **Measured (January 2027):** the browser suite's Release app as a Plus visitor, the version 3 example file (an annuity priced from the rates, 99 runs), 12 uploads in Chromium: 0.32 s fastest, 0.34 s median of the last seven, 0.84 to 0.87 s for the first five.
- B (SC-002, a first run through Thomas in under 5 minutes). **Measured (January 2027):** a Plus visitor with no job is asked 19 questions (10 essentials, 9 defaults to keep or change), each answered by one key or one field. The browser suite's keyboard-only run, which accepts every answer as offered and reaches the road, takes 2.4 s (the Release app, Chromium), so the page and its per-answer checks add no wait; at 15 seconds a question a person takes under 5 minutes. No person has been timed.
- C: `/api/game/drive` for the default plan with four decisions, fastest of 20; and the engine's own run time before and after (`EngineFingerprint` unchanged, seeded engine runs bit-identical). **Measured (January 2027):** the Release app as a Plus visitor, the Scenario runner's default plan (38 model years), one of its 99 runs' markets: `/api/game/drive` with four decisions (three spend changes and a $200,000 annuity) 3.9 ms fastest of 20, 2.6 ms with none, its answer 76 KB. `/api/run` for the same plan, 40 requests each, `master` and this branch alternated twice: fastest 185.9 ms on `master`, 185.4 ms here (uncompressed, read in full), so the engine's time is unchanged; `ReplayTests` requires a run replayed on its own returns to be the identical run, the Strategy Lab's published-data test passes, and a run with no `ReturnToWork` is bit-identical (`ReturnToWorkTests`). Steps C1 to C5 above are covered by `play-decisions.spec.js`; no person has walked them by hand.
