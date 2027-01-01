# Quickstart: checking the feature

## Run the tests

```bash
# From the worktree root, in Git Bash
dotnet test MonteCarlo.sln --filter "Category!=Slow"
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs
cd tests/browser && npm test
```

All three pass. The browser suite includes the tab's new checks in `flows/life-phases.spec.js`.

## By hand

```bash
dotnet run --project MonteCarloSimulation.Web
```

Open http://localhost:5091, enter a Plus code on `/access.html`, then open the Scenario runner's Life Phases tab. Birthdate July 7, 1969, plan through age 95.

1. **Age sets the date.** Add Mortgage paid off, type age 72: the date reads July 7, 2041.
2. **Date sets the age.** Change that date to March 1, 2041: the age reads 72. Change it to October 1, 2040: the age reads 71, since the 71st birthday is nearer.
3. **Later-life care.** Choose Later-life care and add it: +1,000, In future dollars ticked, age 85, date July 7, 2054. The dropdown no longer offers it.
4. **It follows.** Change the tab's Later-life care age to 88: the event reads 88 and July 7, 2057. Type age 86 on the event, then change the tab's age to 90: the event stays at 86.
5. **Beyond the end.** Type age 97 on an event: the message says the date is beyond the end of your plan, and Run opens this tab and doesn't run. Type 90: the message goes.
6. **Medicare.** Add Medicare starts: it shows age 65 as text, with no age field.
7. **Unchanged results.** Run with the mortgage event entered by date; the results' event line and year table read as they did before this feature.
8. **Save, share, hand off.** Save inputs and upload the file; Share scenario and open the link; on the Spending Optimizer add Later-life care, Find optimal, Run in Scenario runner. The care event is there each time.
9. **Spanish and Free.** Switch to Spanish: the new kind, age label and message are translated. As a Free visitor the dropdown and Add are locked.

The same steps 1-6 work on the Spending Optimizer's tab.
