# Implementation Plan: "Balances as of" date that defaults to the first of the month

**Branch**: `feature/165-balances-as-of` | **Date**: 2026-12-30 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/027-balances-as-of/spec.md`

## Summary

Relabel the plan's first date, fill it with the first day of the visitor's month (January 1, 2027 at the earliest), name the date above the balances, and call the job's end "Last day of work". All of it is page script, markup and wording; the only C# changes are the text of five validation messages.

- **The default** is a pure function in `date-fields.js`, `defaultPlanStart(date)`, put on the field by one shared function in `inputs.js` before anything that follows the plan start is set up. It writes the field's *default* value, so a date the browser restored stays ([research.md](research.md) R1, R2).
- **The Your Money line** is refreshed by the shared date behaviour (`Inputs.refreshDateFields`), which already runs after every edit, page fill and language switch (R3).
- **The wording** is one table, below: English, Spanish, C# message and the tests that pin it change together.
- **The browser tests** get a fixed page clock in their shared fixture; a new flow sets other dates (R5).

## Technical Context

**Language/Version**: C# / .NET 10 (messages only); plain HTML and JavaScript, no build step

**Primary Dependencies**: none added

**Storage**: N/A

**Testing**: xUnit (`MonteCarloSimulation.Web.Tests`), `node --test` (`tools/date-fields`, `tools/i18n`), Playwright (`tests/browser`)

**Target Platform**: the existing web app and current browsers

**Project Type**: web app

**Performance Goals**: no visible change; one date computed when a page loads

**Constraints**: same inputs give the same results; request, response, shared-link and hand-off formats unchanged; the page must not show 1/1/2027 and then jump (the scripts run before the first tab is used, and nothing waits for the network)

**Scale/Scope**: 2 pages, 3 scripts, 4 C# files, 2 translation files, up to 15 layout baselines

## Constitution Check

| Principle | Result |
|---|---|
| I. The goal decides | Pass. No model choice changes, so no Strategy Lab rerun. The lab's household keeps its own 1/1/2027 date. |
| II. One engine | Pass. Core isn't touched; the page only picks a default date. |
| III. Tested before it ships | Pass. The default is pinned by Node tests, its behaviour on the page by browser tests, the messages by Web tests. |
| IV. English and Spanish | Pass. Every changed key has its Spanish below; the review sheet is regenerated. |
| V. Paid features in one place | Pass. Every tier gets the same thing; no lock changes. |

Checked again after the design: no change.

## Wording

Keys keep their names. **HTML** means the English is in the page; the rest is in `en.json`. Spanish goes in `es.json`. "Saldos al" and "Último día de trabajo" are the owner's; the other Spanish sentences are drafts the owner can correct on the Translations page.

| Key | English | Spanish |
|---|---|---|
| `form.retireOn` (HTML, both) | Balances as of | Saldos al |
| `form.retireOnHint` (new, HTML, both) | Your plan starts on this date. Enter your account balances as they are on it. | Su plan empieza en esta fecha. Ingrese los saldos de sus cuentas tal como están en ella. |
| `runner.retireOnTitle` (HTML, runner) | Your plan starts on this date: spending (and any job's pay) begins here. Enter your account balances as they are on it; dollar amounts are in today's dollars. | Su plan empieza en esta fecha: el gasto (y el salario de un empleo) comienza aquí. Ingrese los saldos de sus cuentas tal como están en ella; los montos en dólares son en dólares de hoy. |
| `inputs.balancesAsOf` (new) | Balances as of {date} | Saldos al {date} |
| `form.employment.endDate` (HTML, both) | Last day of work | Último día de trabajo |
| `form.employment.startDateTitle` (HTML, both) | ... It follows the day your plan starts until you change it. | ... Sigue el día en que empieza su plan hasta que la cambie. |
| `runner.yearsTitle` (HTML, runner) | How many years the money must last, counted from the day your plan starts. | Cuántos años debe durar el dinero, contados desde el día en que empieza su plan. |
| `runner.annuity.purchaseDateTitle` (HTML, runner) | The day it's bought: on or after the day your plan starts, before the plan ends. | El día en que se compra: el día en que empieza su plan o después, antes de que termine el plan. |
| `optimal.annuity.intro` (HTML, Optimizer) | "on your plan start date" becomes "on the day your plan starts" | "en la fecha de inicio de su plan" becomes "el día en que empieza su plan" |
| `optimal.annuity.noteSpia` (new, HTML, Optimizer; R6) | Single Premium Immediate Annuity: payments start on the day your plan starts. | Anualidad inmediata de prima única (SPIA): los pagos comienzan el día en que empieza su plan. |
| `optimal.intro` (HTML and `en.json`) | "...; balances are as of your plan start date." becomes "...; enter balances as they are on your Balances as of date." | "...; ingrese los saldos tal como están en la fecha de «Saldos al»." |
| `runner.optimized.annuity` | "on the plan start date" becomes "on the day your plan starts" | "en la fecha de inicio del plan" becomes "el día en que empieza su plan" |
| `field.retirementDate` | Balances as of | Saldos al |
| `field.employment.endDate` | Last day of work | Último día de trabajo |
| `server.retirementDate` + `RunRequest.cs`, `OptimalRequest.cs` | The Balances as of date must be after your birthdate, no earlier than {year}, and before age 100. | La fecha de «Saldos al» debe ser posterior a su fecha de nacimiento, no antes de {year} y antes de los 100 años. |
| `server.` and `inputs.employmentEndRequired` + `EmploymentRequest.cs` | Enter your last day of work. | Ingrese su último día de trabajo. |
| `server.` and `inputs.employmentEndAfterStart` + `EmploymentRequest.cs` | Your last day of work must be after the job's start date. | Su último día de trabajo debe ser posterior a la fecha de inicio del empleo. |
| `server.` and `inputs.employmentEndAfterPlanStart` + `EmploymentRequest.cs` | Your last day of work must be after the Balances as of date. | Su último día de trabajo debe ser posterior a la fecha de «Saldos al». |
| `server.annuityPurchaseDate` + `AnnuityRequest.cs` | The purchase date must be on or after the day your plan starts and before the plan ends. | La fecha de compra debe ser igual o posterior al día en que empieza su plan y anterior al final del plan. |
| `info.optimal.intro` | "The Optimal page's default inputs and asset mix" becomes "The Spending Optimizer's default inputs and asset mix, with a plan starting 1/1/2027" | the same change, with "Optimizador de gasto" and "un plan que empieza el 1/1/2027" |

Not changed: every `gordon.*` key (#122), and "after the plan starts", "before the plan ends" and similar phrases, which name no field.

## Project Structure

### Documentation (this feature)

```text
specs/027-balances-as-of/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
└── checklists/requirements.md
```

No `contracts/`: no request, response or link format changes. The changed message texts are in the table above.

### Source Code

```text
MonteCarloSimulation.Web/
├── RunRequest.cs, OptimalRequest.cs        # the date's range message
├── EmploymentRequest.cs, AnnuityRequest.cs # the job's and the purchase date's messages
└── wwwroot/
    ├── date-fields.js    # FIRST_PLAN_START, defaultPlanStart()
    ├── inputs.js         # initPlanStart(); the Your Money line in refreshDateFields()
    ├── app.js, optimal.js # call initPlanStart first
    ├── index.html, optimal.html, styles.css
    └── i18n/en.json, es.json
MonteCarloSimulation.Web.Tests/             # PagesTests, RunEndpointTests, any other test pinning a changed message
tools/date-fields/date-fields.test.mjs
tests/browser/
├── support/fixtures.js   # the fixed page clock
├── flows/plan-start.spec.js # new
├── fields/*.js           # comments, and employment label if named
└── baselines/layout/     # demographics, money and employment, reviewed
docs/i18n-review.csv, README.md, CLAUDE.md
```

**Structure Decision**: the existing layout. Date rules without a page stay in `date-fields.js`; what both pages share stays in `inputs.js`.

## Risks

- **#163 (stop-work solver)** is being built on another branch and also touches `EmploymentRequest`'s checks and employment messages. Whichever merges second merges `master` and reruns the tests.
- **Restored pages differ by browser.** The design relies on the standard rule that changing a field's default doesn't change an edited field. The browser test covers Chromium; quickstart covers Firefox by hand.
