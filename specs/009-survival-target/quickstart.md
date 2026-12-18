# Quickstart: checking the survival range

## Tests

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs    # from Git Bash
```

The range's own tests: `OptimizerTests` (fractions, spends off the same break-evens, step counts, 90-95 end to end), `OptimalEndpointTests` (validation, the 80-85 stream bit-identical, 90-95 streamed), `TierAccessTests` (Free 403 and teaser), `PagesTests` (the fields), `tools/run-story/run-story.test.mjs` (the comparison sentence).

## In a browser

1. Start the app with a throwaway Plus code in the environment (never in a file): `Tiers__Plus__AccessCode=<code> dotnet run --project MonteCarloSimulation.Web`, open `http://localhost:5091/access.html` and enter the code.
2. Optimizer, defaults: Survival range shows 80 and 85; the intro and the Simulated markets hint say 80–85%; Find optimal gives today's card ("between … at 85% survival and … at 80%"), headings "Spend/mo @ 85%", "@ 82.5%", "@ 80%".
3. Enter 90 and 95: the intro and hint say 90–95% at once. Find optimal: the card's spend is lower, "between … at 95% survival and … at 90%", the headings read 95 / 92.5 / 90, the card is green unless the verified survival is outside 90–95% (then the note names 90–95%). The progress line counts the same steps as the 80-85 run.
4. Edit the fields to 70 and 75 without running: the intro follows; the card and table still say 90–95.
5. Enter 95 and 90, or 100, or leave one empty: Find optimal is blocked and the field says why. Switch to Español: the message and every text above are Spanish.
6. Run in Scenario runner from the 90–95 result: the note says the spend survived 92.5% of the Optimizer's markets and this run will be close to, not exactly, 92.5%; the summary compares the survival with "the 90–95% range you chose on the Optimizer". Run again: the comparison is with the 80–85% range the app aims for.
7. As a Free visitor (Use the Free version on the access page): the two fields show 80 and 85, locked, with the Plus badge; the teaser is today's.
