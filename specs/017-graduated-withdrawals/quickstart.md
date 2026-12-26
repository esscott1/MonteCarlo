# Quickstart: checking graduated withdrawals

## Before any code: baselines (for FR-006, SC-003)

From the worktree on the unchanged code:
- record a seeded engine run's output hash, the Optimal page's default `/api/optimal` result and the Strategy Lab's `EngineFingerprint` for the main set;
- time the Optimal default (Release, fastest of 5).

Keep them in the scratchpad. The same checks after the change must match exactly, and the timing must be within noise.

## Automated tests (Git Bash, from the worktree)

```bash
dotnet test MonteCarlo.sln
node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"
node tools/i18n/review-sheet.mjs   # then re-run the Node tests
```

Expected: every test passes, including the new ones:
- Core: amounts in force, BridgeNeed, bit-identical with none, lean equals full with rows, survival on fixed paths.
- Optimizer: a probe equals a run with the rows scaled; base 0; default unchanged.
- Web: 400 keys, Free 403 on the three endpoints, Plus echo, Optimize stream with rows, seven runner tabs.
- Node: v4 link.

## Browser check

Start the app with a throwaway Plus code in the environment only:
- PowerShell: `$env:Tiers__Plus__AccessCode = '<throwaway>'; dotnet run --project MonteCarloSimulation.Web`
- then enter the code on `/access.html`.

Check each of these:

1. **Plus, one row:** with Monthly Withdrawal $7,500, add $6,500 in year 15 and run. In a run's year table, years from 15 plan the lower amount (inflated). More detail lists the change. Survival is at least that of the same inputs without the row (run each a few times; the runs aren't seeded).
2. **Several rows:** $8,000 in year 5 and $6,500 in year 20, entered in reverse order. Each year uses the right amount.
3. **Validation:** a repeated year, year 0, a year past the horizon and an empty amount each stop the run and open the tab with a message. Shortening the horizon below a row's year flags it. At 5 rows Add hides.
4. **Optimize:** with rows, press Optimize. Every amount changes by the same factor (within $1) and the years stay. The note names the factor, and the run lands near 80-85%. With the starting amount 0, the note says only it was changed.
5. **Free:** in a fresh profile without a code, the tab shows the Plus badge and Add is disabled. Entering a code in another tab unlocks it in place. Going back to Free clears the rows.
6. **Shared link:** share with two rows and open in a new profile with Plus: same rows, same inputs. Without a code: the Plus offer, and continuing without a code runs without rows. A version 3 link from before still opens.
7. **Spanish and dark mode:** every new string translates, and the tab reads in both themes. Seven tabs wrap cleanly in the 40% tile and at phone width.
