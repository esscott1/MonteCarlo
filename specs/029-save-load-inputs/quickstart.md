# Quickstart: checking saved inputs

Run from the worktree `C:\src\MonteCarlo-174-save-load-inputs`.

## Automated

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
cd tests/browser && npm ci && npx playwright install chromium && npm test
```

All pass. `tools/inputs-file` covers the format; `flows/saved-inputs.spec.js` covers both pages.

## By hand

`dotnet run --project MonteCarloSimulation.Web`, then http://localhost:5091 (nothing else on that port). For Plus, enter a code on `/access.html`.

1. Scenario Runner, no run yet: change several inputs on every tab, then Save inputs. Open the file in a text editor and compare it with [the contract](contracts/inputs-file.md).
2. Reload, Upload inputs, choose the file: every input is back, nothing runs, the note names the file.
3. Select Undo: the page's earlier inputs return. Upload again, edit one input: Undo goes.
4. Upload a photo, then a copy of the file with its second half deleted: each is refused, nothing changes.
5. Spending Optimizer: upload the runner's file. The shared inputs match, and the note names what wasn't used. Repeat the other way.
6. Save as Plus with annuities, life phases and money arriving. Return to Free, upload: the note names what was left, and Run works.
7. Spending Optimizer, Plus: tick the mix choice, find the optimal, then save. The file holds your mix, not the chosen one.
8. Switch to Spanish with a note showing, then load a file saved in English.
9. Repeat steps 1 to 3 in Firefox, and once with the keyboard only.
