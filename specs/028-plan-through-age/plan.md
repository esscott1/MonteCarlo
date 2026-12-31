# Implementation Plan: "Plan through age" in place of "Horizon (years)"

**Branch**: `feature/166-plan-through-age` | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/028-plan-through-age/spec.md`

## Summary

The visitor sets an age; the pages work out the years wherever they used to read them. All of it is page script, markup and wording. No C# in the app changes.

- **The input** `years` becomes `planThroughAge` on both pages, 95 by default. Nothing else on the page holds the years ([research.md](research.md) R1).
- **The rule** is a few pure functions in `date-fields.js`: the age on a date, the years to an age, the age after some years, and the ages allowed (R2).
- **One reader**, `Inputs.planYears(form)`, replaces every read of the old field; **one writer**, `Inputs.setPlanYears(form, years)`, is for links, the hand-off and Gordon (R3).
- **The message and the line** use the shared date behaviour (`Inputs.refreshDateFields`), which already runs after every edit, page fill and language switch (R4).

## Technical Context

**Language/Version**: plain HTML and JavaScript, no build step; C# / .NET 10 for tests only

**Primary Dependencies**: none added

**Storage**: N/A

**Testing**: `node --test` (`tools/date-fields`, `tools/i18n`), xUnit (`MonteCarloSimulation.Web.Tests`), Playwright (`tests/browser`)

**Target Platform**: the existing web app and current browsers

**Project Type**: web app

**Performance Goals**: no visible change; a 38-year default runs slightly less than the 40-year one

**Constraints**: requests, responses, the link format and the hand-off unchanged; the same years give the same results

**Scale/Scope**: 2 pages, 5 scripts, 2 translation files, a few layout baselines

## Constitution Check

| Principle | Result |
|---|---|
| I. The goal decides | Pass. No model choice changes, so no Strategy Lab rerun. The lab's page-default household keeps its 40 years, and Model Info says so. |
| II. One engine | Pass. Core isn't touched. The page only turns an age into the years it already sent. |
| III. Tested before it ships | Pass. The rule is pinned by Node tests, its behaviour by browser tests, the markup by Web tests. |
| IV. English and Spanish | Pass. Every changed key has its Spanish below; the review sheet is regenerated. |
| V. Paid features in one place | Pass. Every tier gets the same field; no lock changes. |

Checked again after the design: no change.

## Wording

**HTML** means the English is in the page; the rest is in `en.json`. Spanish goes in `es.json`. The label and the line are the owner's; the other Spanish sentences are drafts.

| Key | English | Spanish |
|---|---|---|
| `form.planThrough` (new, HTML, both; replaces `runner.horizon`) | Plan through age | Planificar hasta los (edad) |
| `form.planThroughTitle` (new, HTML, both; replaces `runner.yearsTitle`) | The age your money must last to. The plan ends on the anniversary of its start date that falls while you're this age. | La edad hasta la que debe durar su dinero. El plan termina en el aniversario de su fecha de inicio que cae mientras tenga esta edad. |
| `inputs.planEnds` (new) | Your plan ends {date}, when you're {age}: {years} years. | Su plan termina el {date}, cuando tenga {age} años: {years} años en total. |
| `inputs.planEndsOne` (new) | Your plan ends {date}, when you're {age}: 1 year. | Su plan termina el {date}, cuando tenga {age} años: 1 año en total. |
| `inputs.planAgePast` (new) | Plan through age must be later than your age when the plan starts. | La edad hasta la que planifica debe ser mayor que la que tenga cuando empiece el plan. |
| `inputs.planAgeRange` (new) | Plan through age must be a whole number from {low} to {high}. | La edad hasta la que planifica debe ser un número entero de {low} a {high}. |
| `field.years` | Plan through age | Planificar hasta los (edad) |
| `info.optimal.intro` | "with a plan starting 1/1/2027" becomes "with a 40-year plan starting 1/1/2027" | "con un plan que empieza el 1/1/2027" becomes "con un plan de 40 años que empieza el 1/1/2027" |

Not changed: `server.years*`, `server.stopWorkYears`, every `gordon.*` and `story.*` key, and results that name years.

## Project Structure

### Documentation (this feature)

```text
specs/028-plan-through-age/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
└── checklists/requirements.md
```

No `contracts/`: no request, response or link format changes.

### Source Code

```text
MonteCarloSimulation.Web/wwwroot/
├── date-fields.js   # wholeAge, yearsToAge, ageAfterYears, planAgeRange
├── inputs.js        # planYears, setPlanYears; the age's message and line in refreshDateFields
├── app.js           # request, annuity ranges, listeners, hand-off and link fills
├── optimal.js       # request, listeners
├── gordon.js        # setHorizon and the years he reads; no wording
├── index.html, optimal.html, styles.css
└── i18n/en.json, es.json
MonteCarloSimulation.Web.Tests/PagesTests.cs
tools/date-fields/date-fields.test.mjs
tests/browser/
├── flows/plan-through-age.spec.js   # new
├── flows/plan-start.spec.js         # reads the old field in one test
├── fields/runner.js, fields/optimizer.js
└── baselines/layout/                # demographics and tiles, reviewed
docs/i18n-review.csv, README.md, CLAUDE.md
```

**Structure Decision**: the existing layout. Rules without a page stay in `date-fields.js`; what both pages share stays in `inputs.js`.

## Risks

- **A missed reader of the old field** would send no years or lose a limit. The old name is removed outright, a Web test asserts neither page nor script reads it, and the browser tests check the years sent and each limit.
- **The birthdate now moves the plan's end.** Everything that listened to the horizon must listen to the birthdate too. Only the money-arriving check didn't.
- **Default results move**, by the owner's choice of 95. Figures in `CLAUDE.md` measured on the Optimizer's old 40-year defaults are marked as such, not remeasured.
