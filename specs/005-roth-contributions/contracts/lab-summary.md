# Contract: the Strategy Lab's `contributions` set and Model Info

## Command line

```
dotnet run -c Release --project MonteCarloSimulation.StrategyLab -- --set contributions [--quick] [--scenarios 1000] [--paths 200] [--seed 2026] [--publish]
```

- **Runs:** every household of the main set, each with a job added (`ScenarioGenerator.WithJob`), × 16 combinations: W1/W2 × C0/C1/C3/C4 × R0/R1. The baseline is W2+C1+R0. Results go to `output/seed…-n…-p…-contributions-<fingerprint>/`.
- **Resumes** like the other sets.
- **`--publish`** with this set sets only `contributions` in `MonteCarloSimulation.Web/wwwroot/model-info/strategy-lab.json`, leaving the rest of the file as published. The main set's `--publish` keeps an existing `contributions` section.

## `strategy-lab.json` (new nullable section)

```json
"contributions": {
  "scenariosCompared": 1000,
  "meanSpendDiff": 0.0,
  "meanCi": [0.0, 0.0],
  "shareLowered": 0.0,
  "shareRaised": 0.0,
  "lossThreshold": 0.005,
  "lossShareLimit": 0.05,
  "passesBar": true
}
```

- **The pick:** each household's change is `(best 82.5% spend of the 8 pairs with R1) / (best of the 8 with R0) − 1`.
- **`shareLowered`:** the share of households whose change is below −0.5%.
- **`passesBar`:** true when `shareLowered ≤ lossShareLimit`.

## Model Info

- **The section:** "Roth contributions while working". It shows the mean change and its interval, the share of households lowered and raised, and the rule the app uses. The text comes from `info.contributions.*` keys in English and Spanish.
- **Without the section:** when `contributions` is missing, nothing about it is shown.
