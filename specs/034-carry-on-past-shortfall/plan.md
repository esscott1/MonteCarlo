# Implementation Plan: Carry on past a run's first shortfall

**Branch**: `feature/187-carry-on-past-shortfall` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/034-carry-on-past-shortfall/spec.md`

## Summary

Three layers, built in this order.

- **The engine carries on.** Only the Scenario runner's run asks for it. A run's `Years` still end with its first short year, so every figure derived from them is calculated as today; the years after it go in a new list beside them ([research.md](research.md) R1-R4).
- **The year tables** show both lists as one table, with short years in orange (R5).
- **The Game tab** plays both lists, drives on through short years, ends at the finish, the end sign or the wall, and gains the 0.5× speed, the age on each marker, the progress bar, red negative returns and the recharge amounts (R6-R9).

The searches, the Strategy Lab and the Spending Optimizer's page don't change. One pull request.

## Technical Context

**Language/Version**: C# / .NET 10; plain HTML, CSS and JavaScript, no build step

**Primary Dependencies**: none added

**Storage**: none

**Testing**: xUnit, `node --test`, Playwright

**Target Platform**: the existing web app and current browsers

**Project Type**: web app over an engine library

**Performance Goals**: the searches no slower; a run in which many runs fall short no slower, and no larger as sent, than the same plan with every run lasting (SC-013); moving the progress bar redraws within a quarter of a second (SC-009)

**Constraints**: the lean search mode untouched; every seeded run identical to before through the year before its first short year, and whether and when it fell short identical; the Optimizer's stream and the lab's fingerprints unchanged; the yearly loop stays allocation-free

**Scale/Scope**: Core (the run loop, the run's result, the engine's entry point), Web (`/api/run`, the Free view's reference test), the Scenario Runner page's year tables and Game tab, two languages. The Optimizer, the Strategy Lab and the Spending Optimizer page are untouched.

## Constitution Check

| Principle | Result |
|---|---|
| I. The goal decides | Pass. No rule for choosing an order, conversion line or funding changes, and survival is judged exactly as today, so no lab rerun; its fingerprints and the Optimizer's default result are checked instead. |
| II. One engine | Pass. The later years are simulated in Core by the same year step. The pages only read them; the wall's year is read off the results, not calculated from rules. |
| III. Tested before it ships | Pass. Core, Web, Node and browser tests, listed in [tasks.md](tasks.md). |
| IV. English and Spanish | Pass. Wording below; the review sheet is regenerated. |
| V. Paid features in one place | Pass. No new feature. The later years are for every tier, under the existing tax-detail view; the Game tab stays behind `game`. |

Checked again after the design: no change.

## Wording

HTML text stays in the page; the rest is in `en.json`. The Spanish is a draft for the owner to correct.

| English | Spanish |
|---|---|
| Short of plan by {amount} ({percent}%) | Por debajo del plan en {amount} ({percent}%) |
| The chart and the averages count this run as $0 from {year} on. | La gráfica y los promedios cuentan esta ejecución como $0 desde {year}. |
| {year} ({age} yrs old) | {year} ({age} años) |
| Speed {times}× (with 0.5) | Velocidad {times}× |
| Trip progress | Progreso del viaje |
| {year}, age {age} (the bar's spoken value) | {year}, {age} años |
| Recharging: {sources}, each source as {name} ({amount}) | Recargando: {sources}, cada una {name} ({amount}) |
| You reached {year}, age {age}, with {amount} left. The money fell short of your plan in 1 year. | Llegó a {year}, a los {age} años, con {amount}. El dinero quedó por debajo de su plan en 1 año. |
| You reached {year}, age {age}, with {amount} left. The money fell short of your plan in {count} years. | Llegó a {year}, a los {age} años, con {amount}. El dinero quedó por debajo de su plan en {count} años. |
| {year}, age {age}: the money is gone and no other income is coming in. | {year}, a los {age} años: el dinero se acabó y no entra ningún otro ingreso. |
| {year}: spent {spent} a month of {desired} desired, short of the plan. (the screen reader line in a short year) | {year}: gastó {spent} al mes de {desired} deseados, por debajo del plan. |

The shortfall ending's texts from issue #185 (`game.ending.shortfall*`) go, with the fire.

## Project Structure

### Documentation (this feature)

```text
specs/034-carry-on-past-shortfall/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── checklists/requirements.md
└── contracts/   # run-results.md, game-tab.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
  RunSimulator.cs             the loop carries on when asked; a short year skips conversion and harvest
  Accounts.cs                 a floor at $0 for a year that carried on
  RunSummary.cs               LaterYears, ShortYears
  MonteCarloEngine.cs         the option to carry on, and the later years' own source of returns
  RunYearDetail.cs            AnnuityPaymentsEach (for the recharge amounts)
MonteCarloSimulation.Web/
  Program.cs                  /api/run asks the engine to carry on
  wwwroot/app.js              the year table: both lists, orange rows, the short line, the $0 note
  wwwroot/game-trip.js        both lists; short years; the three endings; age; recharge amounts
  wwwroot/game.js             drive on, the wall, speeds, the marker's age, the progress bar, red returns
  wwwroot/index.html, styles.css, i18n/en.json, i18n/es.json
MonteCarloSimulation.Core.Tests/, MonteCarloSimulation.Web.Tests/
tools/game-trip/, tools/run-story/, tools/i18n/
tests/browser/flows/   game.spec.js, a new later-years.spec.js, layout baselines as needed
README.md, CLAUDE.md
```

**Structure Decision**: the existing projects and scripts; no new ones.

## Complexity Tracking

No violations.
