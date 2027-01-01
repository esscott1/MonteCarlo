# Quickstart: checking Life Phases

From `C:\src\MonteCarlo-167-life-phases`.

## Automated

Run the groups side by side, in Git Bash:

- `dotnet test MonteCarlo.sln`
- `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"`
- in `tests/browser`: `npm test`

## By hand

`dotnet run --project MonteCarloSimulation.Web`, open http://localhost:5091, and unlock Plus on `/access.html`.

1. **Phases.** Scenario Runner, birthdate 7/7/1969, balances as of 3/15/2027, last day of work 6/30/2031, plan through 95. Life Phases shows 6/30/2031, 1/1/2032, 1/1/2045 and 1/1/2055. Change an age: only the dates change.
2. **Mortgage.** Add Mortgage paid off, 5/1/2036, -500. The box is ticked. Run: years before 2036 need the same as without it, 2036 needs 500 × 12 × 245/366 = 4,016.39 less, and 2037 on 6,000 less.
3. **Medicare.** Add it: 7/1/2034, costs 432. Enter a premium of 1,400: net -968. Switch to married: 864.
4. **Optimizer.** The same events; Run in Scenario Runner brings them across unchanged.
5. **Save and upload.** Save, reload, upload: everything is back. Undo works. Upload the file on the other page.
6. **Free.** Sign out of Plus: phases work, Events is locked with its badge.
7. **Spanish.** Switch language on both pages.
