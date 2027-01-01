# Implementation Plan: Game tab

**Branch**: `feature/185-game-tab` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/033-game-tab/spec.md`

## Summary

Three layers, built in this order.

- **The returns.** Core keeps the stock, bond and cash returns it already draws and reports them on each year of a run. `/api/run` leaves them out for a visitor without the new `game` feature ([research.md](research.md) R1-R3).
- **The trip.** A script with no DOM and no text turns a finished run into a trip: its years, gauges, signs and ending. It picks runs with the results summary's own ranking (R5, R6).
- **The tab.** The chart tile gets Graph and Game tabs. A second script draws the trip as SVG and plays it, with the preview for visitors without the feature (R4, R7, R8).

The simulation's choices, draws and results don't change. One pull request (R9).

## Technical Context

**Language/Version**: C# / .NET 10; plain HTML, CSS and JavaScript, no build step

**Primary Dependencies**: none added; no image files

**Storage**: none

**Testing**: xUnit, `node --test`, Playwright

**Target Platform**: the existing web app and current browsers

**Project Type**: web app over an engine library

**Performance Goals**: a run no more than 5% slower; a Plus visitor's results no more than 20% larger as sent; a trip starts within a second (SC-006, SC-007)

**Constraints**: every existing result bit-identical; the Optimizer's stream and the lab's fingerprints unchanged; the yearly loop stays allocation-free; a Free visitor's response byte-identical to today's

**Scale/Scope**: Core (two files), Web (the response view, the feature list, config), the Scenario Runner page, two languages. The Optimizer, the Strategy Lab and the Spending Optimizer page are untouched.

## Constitution Check

| Principle | Result |
|---|---|
| I. The goal decides | Pass. No rule for choosing an order, conversion line or funding changes, so no lab rerun; its fingerprints are checked instead. |
| II. One engine | Pass. The returns are drawn once, in Core. The trip script only reads results and reuses `RunStory`'s ranking and shortfall and `LifePhases`' phases; it calculates nothing financial of its own. |
| III. Tested before it ships | Pass. Core, Web, Node and browser tests, listed in [tasks.md](tasks.md). |
| IV. English and Spanish | Pass. Wording below; the review sheet is regenerated. |
| V. Paid features in one place | Pass. One feature, `game`, checked through `FeatureAccess` and `Paywall.can`. The server withholds the only paid data (the returns). The preview's three-year limit is the page's, because those years' figures are already in every visitor's results (R4). |

Checked again after the design: no change.

## Wording

HTML text stays in the page; the rest is in `en.json`. The Spanish is a draft for the owner to correct. Phase and event names reuse the Life Phases tab's keys.

| English | Spanish |
|---|---|
| Graph / Game | Gráfica / Juego |
| Worst case / 10th percentile / 50th percentile / 90th percentile / Best case | Peor caso / Percentil 10 / Percentil 50 / Percentil 90 / Mejor caso |
| Market | Mercado |
| Play / Pause / Replay | Reproducir / Pausar / Repetir |
| Speed {times}× | Velocidad {times}× |
| Previous year / Next year | Año anterior / Año siguiente |
| Run your scenario to take the trip. | Ejecute su escenario para hacer el viaje. |
| One of your {runs} simulated markets, played a year at a time. | Uno de sus {runs} mercados simulados, un año a la vez. |
| Spent {amount} | Gastado {amount} |
| Stocks {stocks} · Bonds {bonds} · Cash {cash} | Acciones {stocks} · Bonos {bonds} · Efectivo {cash} |
| Charge | Carga |
| Balance {amount} | Saldo {amount} |
| Recharging: {sources} | Recargando: {sources} |
| Social Security / Annuity / Pay / Money arriving | Seguro Social / Anualidad / Sueldo / Dinero que llega |
| {spent} a month | {spent} al mes |
| Desired: {desired} a month | Deseado: {desired} al mes |
| You made it. {year}, age {age}: {amount} left. | Llegó. {year}, a los {age} años: quedan {amount}. |
| {year}, age {age}: the money fell {amount} ({percent}%) short of your plan. | {year}, a los {age} años: el dinero quedó {amount} ({percent}%) por debajo de su plan. |
| Social Security, any annuity and any pay still provide {amount} that year. | El Seguro Social, cualquier anualidad y cualquier sueldo aún aportan {amount} ese año. |
| No other income is coming in that year. | Ese año no entra ningún otro ingreso. |
| Most of your money couldn't be reached yet, before age 59½. | La mayor parte de su dinero aún no estaba disponible, antes de los 59½ años. |
| Try Plus for full game mode | Pruebe Plus para el modo de juego completo |
| {year}: spent {spent} a month of {desired} desired. Charge {percent}%. (the screen reader line, with the returns and signs added) | {year}: gastó {spent} al mes de {desired} deseados. Carga {percent}%. |

## Project Structure

### Documentation (this feature)

```text
specs/033-game-tab/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── checklists/requirements.md
└── contracts/   # run-results.md, game-tab.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
  AssetMix.cs                 DrawReturn also hands back the three class returns
  RunSimulator.cs             the reporting mode keeps them; Report sets them
  RunYearDetail.cs            StockReturn, BondReturn, CashReturn
MonteCarloSimulation.Web/
  Features.cs, appsettings.json   the `game` feature, in Plus and Pro
  FreeRunView.cs, Program.cs      the response view takes both features
  wwwroot/run-story.js        exposes its ranking
  wwwroot/game-trip.js        new: a run as a trip, no DOM or text
  wwwroot/game.js             new: the tab, the scene, the controls
  wwwroot/index.html, app.js, styles.css, i18n/en.json, i18n/es.json
MonteCarloSimulation.Core.Tests/, MonteCarloSimulation.Web.Tests/
tools/game-trip/              new Node tests; tools/run-story/, tools/i18n/
tests/browser/flows/game.spec.js   new; chart-toggle, tiers, language, theme, layout baselines as needed
README.md, CLAUDE.md
```

**Structure Decision**: the existing projects. Two new scripts follow the page's pattern of a tested, text-free module (`run-story.js`, `life-phases.js`) beside the one that draws.

## Complexity Tracking

No violations.
