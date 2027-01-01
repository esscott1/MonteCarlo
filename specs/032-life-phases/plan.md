# Implementation Plan: Life Phases

**Branch**: `feature/167-life-phases` | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/032-life-phases/spec.md`

## Summary

Two separate things share one tab.

- **Phases** are four labels worked out in the browser from dates the page already has, plus two editable ages. They never reach the server or the engine ([research.md](research.md) R1).
- **Events** replace today's withdrawal changes in Core, the Optimizer, the web requests and both pages. An event is a date, a signed monthly change and a future-dollars flag. The engine lays all events onto each year as one dollar figure, adds it to the year's spending and floors the sum at 0 (R2).

The old mechanism goes completely: rows that replace the spending, rows that build on each other, the scaling factor and the offsets switch. Both pages get the same events section from one shared script.

## Technical Context

**Language/Version**: C# / .NET 10; plain HTML and JavaScript, no build step

**Primary Dependencies**: none added

**Storage**: none on the server; the saved inputs file gets version 2

**Testing**: xUnit, `node --test`, Playwright

**Target Platform**: the existing web app and current browsers

**Project Type**: web app over an engine library

**Performance Goals**: a search with events takes at most 1.25 times one without (SC-005)

**Constraints**: without events, results are bit-identical and the Optimizer's stream is byte-identical; the yearly loop stays allocation-free

**Scale/Scope**: Core, Optimizer, Web, Strategy Lab's copy, both pages, two languages

## Constitution Check

| Principle | Result |
|---|---|
| I. The goal decides | Pass. No rule for choosing an order, conversion line or funding changes. The lab's households have no events, so no rerun; its fingerprints are checked instead. |
| II. One engine | Pass. Events are priced only in Core. The browser works out phase labels, the Medicare date and the net change as display; the server derives the date and the net again. |
| III. Tested before it ships | Pass. Core, Optimizer, Web, Node and browser tests, listed in [tasks.md](tasks.md). |
| IV. English and Spanish | Pass. Wording below; the review sheet is regenerated. |
| V. Paid features in one place | Pass. Events keep `graduated-withdrawals`; the server refuses them without it. Phases have no check because they affect nothing. |

Checked again after the design: no change.

## Wording

HTML text stays in the pages; the rest is in `en.json`. The Spanish is a draft for the owner to correct.

| English | Spanish |
|---|---|
| Phases are names for the parts of your life. They don't change your spending. | Las etapas son nombres para las partes de su vida. No cambian sus gastos. |
| Working years / Go-go years / Slow-go years / Later-life care | Años de trabajo / Años activos / Años tranquilos / Cuidados en la vejez |
| Ages {from} to {to} | De los {from} a los {to} años |
| Starts at age | Empieza a la edad de |
| Events | Eventos |
| Each event changes your monthly spending from its date to the end of the plan. | Cada evento cambia sus gastos mensuales desde su fecha hasta el final del plan. |
| Add an event | Agregar un evento |
| Mortgage paid off / Medicare starts / Other | Hipoteca pagada / Empieza Medicare / Otro |
| Monthly change | Cambio mensual |
| In future dollars | En dólares futuros |
| Ticked: exactly these dollars from that date, never raised. Unticked: today's dollars, raised with inflation. | Marcado: exactamente estos dólares desde esa fecha, sin aumentos. Sin marcar: dólares de hoy, que aumentan con la inflación. |
| Enter the principal and interest you'll stop paying, as a minus amount. Property tax and insurance continue. | Ingrese el capital y los intereses que dejará de pagar, como cantidad negativa. El impuesto a la propiedad y el seguro continúan. |
| Premium that ends | Prima que termina |
| Enter it only if your Monthly Spending includes it. | Ingrésela solo si sus gastos mensuales la incluyen. |
| Expected Medicare costs | Costos esperados de Medicare |
| Our estimate: {total} a month (the total is the link) | Nuestra estimación: {total} al mes |
| Per person: Part B {partB}, a drug plan {partD}, a supplement {supplement}. Supplement prices vary by state, age and plan. (in the link's details, with "For two people: {total}." when married) | Por persona: Parte B {partB}, un plan de medicamentos {partD}, un suplemento {supplement}. Los precios de los suplementos varían según el estado, la edad y el plan. |
| The app adds Medicare's surcharge for higher incomes by itself. Don't include it here. | La aplicación agrega por sí misma el recargo de Medicare por ingresos altos. No lo incluya aquí. |
| Medicare costs rise here at the app's general inflation rate. They have often risen faster. | Aquí los costos de Medicare aumentan con la inflación general de la aplicación. A menudo han aumentado más rápido. |
| Net change: {amount} a month | Cambio neto: {amount} al mes |
| Your events take spending below $0 in {year}. The plan spends $0 in any such year. | Sus eventos llevan los gastos por debajo de $0 en {year}. El plan gasta $0 en esos años. |

## Project Structure

### Documentation (this feature)

```text
specs/032-life-phases/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── checklists/requirements.md
└── contracts/   # requests.md, inputs-file-v2.md, shared-link-v5.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
  SpendingEvent.cs            new, replaces WithdrawalChange.cs
  MedicareCosts.cs            new: the estimate's three figures with sources
  SimulationParameters.cs, RetirementTimeline.cs, RunSimulator.cs, MonteCarloEngine.cs, FederalTaxBrackets.cs (a pointer comment)
MonteCarloSimulation.Optimizer/
  WithdrawalOffsets.cs        deleted
  PathSimulator.cs, ParametersCopy.cs, StopWorkModels.cs, OptimizationModels.cs
MonteCarloSimulation.StrategyLab/Scenario.cs
MonteCarloSimulation.Web/
  SpendingEventRequest.cs     new, replaces WithdrawalChangeRequest.cs
  RunRequest.cs, OptimalRequest.cs, FreeTier.cs, StopWorkEndpoint.cs, Program.cs
  wwwroot/life-phases.js      new: dates and arithmetic, no DOM or text
  wwwroot/spending-events.js  new: the tab on both pages
  wwwroot/graduated-plan.js   deleted
  wwwroot/index.html, optimal.html, app.js, optimal.js, inputs.js, date-fields.js, inputs-file.js,
          saved-inputs.js, scenario-link.js, styles.css, i18n/en.json, i18n/es.json
tools/life-phases/            new Node tests; tools/graduated-plan/ deleted
tests/browser/                inventories, layout baselines, flows/life-phases.spec.js
```

**Structure Decision**: the existing projects. The tab's code is shared because both pages now have the same inputs; today each page has its own copy.

## Complexity Tracking

No violations.
