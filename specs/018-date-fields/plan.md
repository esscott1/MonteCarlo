# Implementation Plan: Date fields you can type into or pick from a calendar, all behaving the same

**Branch**: `feature/149-date-fields` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md) | **Issue**: #149

**Input**: Feature specification from `specs/018-date-fields/spec.md`

## Summary

A planned annuity's purchase date can't be typed:
- Chrome empties a date field for a moment while a digit is typed.
- The row's change handler sees it empty.
- `updateAnnuityRow` then puts the plan start back.

The fix removes that self-filling. The same pass gives all 11 date fields one shared behaviour:
- `date-fields.js` (new, no DOM): the plausible-date check, the date arithmetic and every field's range.
- `inputs.js`: wires those into the pages. Ranges go on `min`/`max`; messages in the page's language show when the visitor leaves a field or a run stops; no writes go into a focused field.

Everything that follows a date then acts only on a plausible one (year 1900-2200):
- the job start following the plan start;
- the Social Security start following the birthdate;
- the annuity rows' bounds;
- the SPIA rate lookup;
- the age line;
- the earnings-test note.

Also:
- One CSS width for every date field.
- Gordon's date steps stay inside the new ranges.

No Core, server or result change.

## Technical Context

**Language/Version**: Vanilla JavaScript (ES2020, no build step) in `MonteCarloSimulation.Web/wwwroot`. C# / .NET 10 only for the page tests.

**Primary Dependencies**: None new. The browser's own `<input type="date">`.

**Storage**: N/A.

**Testing**:
- `node --test` with `vm`-loaded scripts (as `run-sort.test.mjs`);
- `PagesTests` in `MonteCarloSimulation.Web.Tests`;
- `gordon-script.test.mjs`;
- the i18n test;
- real typing by hand in Chrome, Edge and Firefox (no browser in the automated tests until #145).

**Target Platform**: Current desktop Chrome, Edge, Firefox and Safari. Phones keep their own pickers.

**Project Type**: Web application (static pages over an ASP.NET Core minimal API).

**Performance Goals**: A form event recomputes at most 7 date fields' bounds: no noticeable cost.

**Constraints**:
- Results bit-identical (no request changes).
- Page fills (hand-off, shared links, Gordon, Optimize) work as before.
- Free locks unchanged.

**Scale/Scope**: 2 pages, 11 date fields, about 5 scripts touched, 1 new script, 1 new Node test.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Status |
|---|---|
| I. The goal decides | Pass. No model choice touched. |
| II. One engine | Pass. No financial math. Date arithmetic for the page's fields moves into one shared script instead of living in `app.js` alone. |
| III. Tested before it ships | Pass. New Node test, `PagesTests` checks and Gordon cases; real typing checked in a browser by hand (quickstart). |
| IV. English and Spanish | Pass. The new messages (`inputs.date.*`) and any reworded Gordon retries go into `en.json`/`es.json`; the review sheet is regenerated. |
| V. Paid features in one place | Pass. No feature or lock changes; the annuity fields stay behind `annuity`. |
| Records | Pass. Nothing secret or priced. The throwaway Plus code lives only in the environment. |

Re-check after design: still passes. The page's ranges sit inside the server's rules (research R5), so the server is unchanged (FR-010).

## Project Structure

### Documentation (this feature)

```text
specs/018-date-fields/
├── spec.md
├── plan.md              # This file
├── research.md          # R1-R9: cause, decisions, alternatives
├── data-model.md        # The date field and its message states
├── quickstart.md        # Automated and by-hand checks
├── contracts/
│   └── date-fields.md   # window.DateFields and the Inputs additions
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Web/wwwroot/
├── date-fields.js        # NEW: DateFields (isPlausible, add*, today, range, inRange, KINDS, FIRST_TAX_YEAR)
├── inputs.js             # setDate, initDateFields, refreshDateFields; employment follow/default/rules; lastArrivalYear
├── app.js                # date helpers from DateFields; purchase default (R1); followers use isPlausible + setDate;
│                         #   SS start's leave-empty default; annuity facts for the ranges; initDateFields call
├── optimal.js            # initDateFields call
├── gordon-script.js      # birthdate within 100 years, job end not after the plan end
├── index.html, optimal.html  # <script src="date-fields.js"> before inputs.js
├── styles.css            # one date width; .date-message
└── i18n/en.json, es.json # inputs.date.range, inputs.date.incomplete (+ any Gordon retry rewording)
docs/i18n-review.csv      # regenerated
tools/date-fields/date-fields.test.mjs   # NEW
tools/gordon/gordon-script.test.mjs      # tightened steps
MonteCarloSimulation.Web.Tests/PagesTests.cs  # date-field checks
CLAUDE.md                 # the shared date behaviour, in the Web and shared-inputs paragraphs
```

**Structure Decision**:
- **`date-fields.js`** holds the logic a Node test can pin.
- **`inputs.js`** holds the DOM wiring both pages share.
- **`app.js`** and **`optimal.js`** only supply page-specific facts (an annuity row's) and call the shared code.

## Approach by requirement

- **FR-001 (purchase date):**
  - Delete the `!purchase.value` fill from `updateAnnuityRow`.
  - On a Paid with change to a balance, `Inputs.setDate(purchase, planStart)` when empty.
  - On the rows' `focusout` with an empty purchase date, the same.
- **FR-002:** `Inputs.setDate` for every follower and default (research R3).
- **FR-003:** every follower reads dates through `DateFields.isPlausible`. That covers:
  - `followBirthdate`, the employment `follow`;
  - `planEnd`, `purchaseDateOf`, `updateColaRule`;
  - `annuityRateKey`;
  - `ageOnJanuaryFirst` and `updateWithdrawalChanges`' first year;
  - `updateEarningsTestNote`, `lastArrivalYear`.
- **FR-004:** both pages call `Inputs.initDateFields`, which finds every date field (template rows too, by delegation). A page test fails if a date field's name isn't one of `DateFields.KINDS`.
- **FR-005:**
  - `DateFields.range` (research R5) sets `min`/`max` through `initDateFields`.
  - `updateAnnuityRow` stops writing the annuity fields' `min`/`max` itself.
  - It keeps moving a DIA start inside its bounds, through `setDate` and the same range.
- **FR-006:** `initDateFields`' message line and custom validity (research R6). `checkEmployment`'s messages become the job dates' rules.
- **FR-007:** nothing opens the calendar from script (research R7). A page test pins it.
- **FR-008:** one CSS width (research R8).
- **FR-009:** `en.json`/`es.json`, then the review sheet.
- **FR-010:** no server change. Gordon is tightened so it doesn't fill dates the page would flag.

## Risks

- **Followers re-enabled by leaving a field empty:**
  - The Social Security start and job start follow again once cleared and left.
  - Page fills that mark them chosen (the hand-off's `input` event, `setEmployment`) keep working.
  - A test or hand check covers both.
- **Job end and an owned DIA's latest date** are stricter than the server. A shared link with a job ending after the plan end now stops at Run with a message instead of running. That's the spec's choice (FR-005); see research R5.
- **Visitor's date vs. the server's:** the birthdate's latest date is the visitor's today; the server uses its own. At most a day's difference near midnight UTC, and only for a birthdate of today, which no plan can use.

## Complexity Tracking

No constitution violations.
