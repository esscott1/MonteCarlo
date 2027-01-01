# Implementation Plan: Your age beside the Social Security start date

**Branch**: `feature/180-social-security-age` | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/031-social-security-age/spec.md`

## Summary

Page script, markup, styles and wording only. No C# in the app changes.

- **The rule** is one pure function in `date-fields.js`: completed years and months between two dates ([research.md](research.md) R1).
- **The text** is written by the shared date behaviour, `Inputs.refreshDateFields`, which already runs after every edit, page fill and language switch (R2).
- **The place** is an element beside the field's label in `index.html`, which wraps under the date when there's no room (R3).

## Technical Context

**Language/Version**: plain HTML and JavaScript, no build step

**Primary Dependencies**: none added

**Storage**: N/A

**Testing**: `node --test` (`tools/date-fields`, `tools/i18n`), Playwright (`tests/browser`); the xUnit suites run unchanged

**Target Platform**: the existing web app and current browsers

**Project Type**: web app

**Performance Goals**: no visible change

**Constraints**: requests, saved files and the link format unchanged

**Scale/Scope**: 1 page, 2 scripts, 1 stylesheet, 2 translation files, 3 layout baselines

## Constitution Check

| Principle | Result |
|---|---|
| I. The goal decides | Pass. No model choice changes, so no Strategy Lab rerun. |
| II. One engine | Pass. Core isn't touched, and the age is only shown, never sent. |
| III. Tested before it ships | Pass. Node tests pin the rule, browser tests the behaviour and layout. |
| IV. English and Spanish | Pass. Both below; the review sheet is regenerated. |
| V. Paid features in one place | Pass. Every tier sees it; no lock changes. |

Checked again after the design: no change.

## Wording

All three keys are new, in `en.json` and `es.json`.

| Key | English | Spanish |
|---|---|---|
| `runner.ssAge` | Age {years} | {years} años |
| `runner.ssAgeMonth` | Age {years} and 1 month | {years} años y 1 mes |
| `runner.ssAgeMonths` | Age {years} and {months} months | {years} años y {months} meses |

## Project Structure

### Documentation (this feature)

```text
specs/031-social-security-age/
├── spec.md, plan.md, research.md, quickstart.md, tasks.md
└── checklists/requirements.md
```

No `data-model.md` (nothing is stored; the examples are in research R1) and no `contracts/` (no request, file or link changes).

### Source Code

```text
MonteCarloSimulation.Web/wwwroot/
├── date-fields.js        # ageOn
├── inputs.js             # the age, written in refreshDateFields
├── index.html, styles.css
└── i18n/en.json, es.json
tools/date-fields/date-fields.test.mjs
tests/browser/
├── flows/social-security-age.spec.js   # new
└── baselines/layout/runner-*-income.json
docs/i18n-review.csv, CLAUDE.md
```

**Structure Decision**: the existing layout. Date rules without a page stay in `date-fields.js`; what follows the date fields stays in `inputs.js`.

## Risks

- **A page fill that doesn't refresh the age** would leave a wrong one showing. Every fill already ends in `refreshDateFields` (R2), and the browser tests cover each one.
- **The date's label becomes narrower** so the age fits beside it. The three Other Income baselines change for that label only; the input itself and everything else must stay put.
