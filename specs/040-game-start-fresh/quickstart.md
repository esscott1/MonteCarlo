# Quickstart: checking start fresh and the launch buttons

## Automated

Take a turn first (`CLAUDE.md`, "One build or test run at a time"). From the repo root, in Git Bash:

```bash
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs
dotnet test MonteCarlo.sln
cd tests/browser && npm test
```

## By hand

`dotnet run --project MonteCarloSimulation.Web`, then http://localhost:5091, with a Plus code entered on `/access.html`.

1. **Start fresh at the desk.** Play the game, Go inside, answer two questions, press Start a new plan. Decline: the same question is there. Confirm: the bank. Reload: still the bank, and Thomas starts from his first question.
2. **Start fresh on the road.** Drive a few years, change the spend, press Start a new plan and confirm. Reload: the bank.
3. **From the Scenario runner.** Change the monthly spending, don't press Run, press Play the game. A new tab is on the road with that spending; the first tab is unchanged.
4. **From the Optimizer with a result.** Find optimal, then Play the game. The road, with the recommended spend and the annuities bought; Thomas asks nothing.
5. **From the Optimizer, out of date.** Change a balance, press Play the game. Thomas asks the Social Security start and the spend, and nothing else.
6. **An invalid input.** Clear the birthdate, press Play the game. Its message shows and no tab opens.
7. **Blocked.** Block pop-ups for the site and press the button. The page says so.
8. **Firefox and Safari.** Repeat step 3; the automated tests cover only Chromium.
9. **Free, and Spanish.** Without a code, steps 3 and 5 give the game's preview. Repeat step 1 in Spanish.
