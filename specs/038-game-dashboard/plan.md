# Implementation Plan: Play the game - dashboard fixes (two speedometers with fixed scales, balance arrow, shorter spend wording) and overhead life-phase signs

**Branch**: `feature/197-game-dashboard` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/038-game-dashboard/spec.md`

## Summary

Play the game's dashboard gets a second speedometer in today's dollars beside the one in future dollars, each on a scale that is set once per trip (twice and four times the plan's starting monthly spend) and labelled at both ends; a green up or red down arrow beside the balance; a shorter line between the minus and plus buttons; and the life phase and event sign hung over the road on a gantry instead of standing at the roadside. Today's dollars are a year's future dollars divided by that year's inflation factor, which only the engine knows, so the engine reports the plan's factors once with each result and the page divides. Nothing about a run changes.

## Technical Context

**Language/Version**: JavaScript (plain, no build step) for the page; C# on .NET 10 for the one reported list

**Primary Dependencies**: none new. `game-trip.js`, `drive.js`, `play.js`, `play.html`, `styles.css`, `i18n.js`; Core's `MonteCarloEngine` and `SimulationRunOutput`

**Storage**: none

**Testing**: xUnit (`MonteCarloSimulation.Core.Tests`, `MonteCarloSimulation.Web.Tests`), `node --test` (`tools/game-trip`, `tools/i18n`), Playwright (`tests/browser/flows/play-*.spec.js`)

**Target Platform**: the web app's game page, in current browsers, desktop and phone widths

**Project Type**: web application (ASP.NET Core minimal API serving static pages)

**Performance Goals**: no run measurably slower; `/api/run`'s response grows by one list of one number per model year (at most about 110 numbers)

**Constraints**: every run, search and result figure is what it is today (SC-005); the Scenario runner's Game tab is unchanged; English and Spanish; light and dark

**Scale/Scope**: one page's dashboard; about twelve files changed, one property added in Core, nothing in the Optimizer or the Strategy Lab

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | How |
|---|---|---|
| I. The goal decides | Pass | No model choice changes, so no Strategy Lab rerun: the engine only reports a figure it already uses. |
| II. One engine | Pass | The page never works out inflation. The engine reports each model year's factor (`SimulationRunOutput.InflationFactors`), and the page only divides a shown amount by it. |
| III. Tested before it ships | Pass | A Core test for the reported factors and unchanged runs; Node tests for the trip's new figures, the scales and the K label; browser tests in `tests/browser/flows/` for both speedometers, the arrow and the wording; `PagesTests` for the new ids. |
| IV. English and Spanish | Pass | New and changed keys in `en.json` and `es.json`, the review sheet regenerated. |
| V. Paid features in one place | Pass | No feature check changes. The dashboard is the same for the preview; the minus and plus buttons stay as they are (`game`). |

Re-checked after Phase 1: unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/038-game-dashboard/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/dashboard.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── SimulationRunOutput.cs        InflationFactors, one per model year
└── MonteCarloEngine.cs           sets it from the timeline the run already builds
MonteCarloSimulation.Core.Tests/  the factors; a seeded run otherwise unchanged
MonteCarloSimulation.Web/wwwroot/
├── game-trip.js                  each year's inflation, today's-dollars amounts and balance direction; the trip's
│                                 starting monthly spend; dials(trip) and maxLabel(value)
├── play.html                     the second speedometer, the scales' end labels, each dial's caption, the arrow
├── drive.js                      draws both dials on their fixed scales, the arrow, and the overhead gantry
├── play.js                       the shorter line between minus and plus
├── styles.css                    the dashboard's layout at both widths; --play-up and --play-down
└── i18n/en.json, es.json         the new and changed text
MonteCarloSimulation.Web.Tests/PagesTests.cs   the new ids
tools/game-trip/game-trip.test.mjs             the trip's new figures, dials, maxLabel
tests/browser/flows/play-drive.spec.js, play-decisions.spec.js, play-preview.spec.js
docs/i18n-review.csv, CLAUDE.md
```

**Structure Decision**: the existing layout. The arithmetic goes in `game-trip.js` (no DOM or text, tested with `node --test`), the drawing in `drive.js`, the markup in `play.html`.

## Design

### The inflation factors (Core)

`SimulationRunOutput.InflationFactors` is an `IReadOnlyList<double>`: the `InflationFactor` of each `RetirementYear` of the plan's timeline, in model-year order, so it covers a carried-on run's later years too. `MonteCarloEngine.Run` fills it from the timeline it already builds. It depends only on the plan's dates, never on a market or a decision made on the road (decisions change neither the plan start nor its length), so the result the road opened with serves every replay. It is not tax detail: every tier's `/api/run` response carries it, and `FreeRunView` needs no change. No run, draw or figure changes.

### The trip (`game-trip.js`)

`tripOf` adds, from `view.output.inflationFactors` (by the year's place, `calendarYear` less the first year's) and `view.parameters.withdrawal`:

- on each year: `inflation` (1 when the result has no list, so a result built by hand still draws), `monthlySpentToday` and `monthlyDesiredToday` (the future figures ÷ `inflation`), and `balanceDirection`: `'up'`, `'down'` or null, comparing the year's balance with the year before's, both rounded to whole dollars; null in the first year;
- on the trip: `startMonthly`, the plan's withdrawal ÷ 12.

`GameTrip.dials(trip)` gives `{ today: { max }, future: { max } }`: twice and four times `startMonthly`; when `startMonthly` is 0, 1.25 times the trip's largest `monthlyDesiredToday` and `monthlyDesired` (at least 1). `GameTrip.maxLabel(value)` writes a maximum: thousands with K, one decimal unless whole ("16K", "13.2K"), whole dollars under 1,000. The Scenario runner's Game tab reads none of these.

### The dashboard (`play.html`, `drive.js`)

The dashboard's row is the balance gauge, the year, then the two speedometers, today's dollars left of future dollars. Each speedometer is the dial there is today plus a caption saying which dollars it is in and two labels inside the dial, "0" under its left end and the maximum under its right end. The future dial keeps its ids (`road-spend`, `road-needle`, `road-desired-mark`, `road-spent-text`, `road-desired-text`, `road-short`); the new one is `road-spend-today` with `road-today-needle`, `road-today-mark`, `road-today-spent-text` and `road-today-desired-text`. The minus and plus buttons, whose amount is in today's dollars, move under the today's-dollars dial.

`drive.js` keeps the two scales (`GameTrip.dials`) from the moment a trip is set with a restart (a new plan, another market, Start over, Drive again) and leaves them alone when a replay swaps the trip, so they never move with a decision, including in the starting-spend-0 case. Each needle and mark is at `amount ÷ max` of the half circle, held between its two ends. Each dial carries `data-spent`, `data-desired` and `data-max`, which the tests read.

The arrow is a `span#road-charge-arrow` beside the balance: "▲" or "▼", `data-direction` `up` or `down`, hidden when the year has no direction, with its meaning as `aria-label` (`role="img"`). Its colours are two new tokens, `--play-up` and `--play-down`, in each of the theme blocks with the other `--play-*` tokens, chosen to read on the dashboard's dark surface in both modes.

Below the phone breakpoint the dashboard wraps: the balance gauge and year on one row, the two speedometers side by side under them.

### The overhead sign (`drive.js`)

`lifeSign` keeps its lines, its `data-sign` attributes and its years-ahead line; only what holds the board changes. Today it is a tall board on a post, stood at the left roadside (`stand(..., { side: -1, lateral: 1.5 })`). It becomes a gantry, drawn in the sign's own units so it scales with distance like every other sign: a post whose foot is at the left roadside, an arm from the post's top across the road, and the board hung from the arm, centred on the road's middle line. The group is stood on the road's centre (`lateral: 0`), with the post drawn at the left edge's distance from the centre at that depth (the road's half-width in the sign's units, from `geometry`) and tall enough that the board's lower edge clears the car's view of the road: as the car reaches it, the board leaves through the top of the scene. The scene already clips what it draws to the windshield, so nothing reaches the mirror or the dashboard; the gantry is added to the scene before the roadside signs of the same year so those draw over its post. The group carries `data-overhead="true"` and each board line its `data-sign` as today, and the board's width is held to the road's width at its depth, shrinking the text's size for a long name.

### The wording (`play.js`, `en.json`, `es.json`)

`play.spend.desired` becomes "{amount} a month, in today's dollars" and loses its `{year}`. New keys: the two captions, the today's-dollars "of … desired" line, and the arrow's two labels.

## Complexity Tracking

No violations to justify.
