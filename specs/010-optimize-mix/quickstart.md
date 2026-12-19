# Quickstart: checking #130

## Build and test

```bash
dotnet build MonteCarlo.sln -c Release
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
node tools/i18n/review-sheet.mjs
```

## Bit-identity

The scratch golden program (scratchpad `golden130`) prints the default household's result hash and step count at 500 and 167 markets, with and without purchases, plus a 90-95 range, a job and a 63/27/10 mix. Run it against an archive of the base commit, then against the worktree's Optimizer: every line must match.

## Run the page as Plus

```powershell
$env:Tiers__Plus__AccessCode = '<throwaway>'   # never written to a file
dotnet run -c Release --project MonteCarloSimulation.Web
```

Open http://localhost:5091/access.html, enter the code, then the Optimizer.

## Browser checklist

1. Asset Classes tab: **Let the Optimizer choose the mix**, unticked, with "✓ Plus" and the hint.
2. Unticked, Find optimal: 56 checks, the card as before (no mix lines).
3. Ticked: 123 checks; the card names the chosen mix and its blend, the spend at your own 60/30/10, and the fresh-market line with its footnote. The allocation fields show the chosen mix, the blended line follows, the note gives 60/30/10.
4. Find optimal again without editing: the request carries 60/30/10 (DevTools), same result.
5. Edit an allocation field: the note goes. Re-run ticked; untick: 60/30/10 returns, the note goes.
6. Run in Scenario runner: the runner's allocation is the chosen mix, its note names it and your own.
7. Español: the checkbox, hint, note, card lines and the runner's sentence are Spanish.
8. Free (Use the Free version on /access.html): the box is locked unticked with "✦ Plus"; a hand-made ticked request is a 403 keyed `optimizeMix`.

## Run time

Fastest of 12 alternated runs each, ticked and unticked, through the local web app as Plus, with purchases on and off (`considerAnnuities`). Ticked ≤ 4× unticked.
