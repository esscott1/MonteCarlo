# Implementation Plan: Graduated withdrawals by date or year (Plus)

**Branch**: `feature/153-graduated-withdrawal-dates` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/020-graduated-withdrawal-dates/spec.md` (restarted 2026-12-27 as January 1 only)

## Summary

Each row on the Scenario runner's Graduated Withdrawals tab gets a date field beside its years field. The date is always January 1 of the plan start's calendar year + the year count. The two fields follow each other on the page, and the request still sends the year count. That keeps the change page-only: nothing in Core, the API, the Optimizer, shared links or the Strategy Lab changes.

## Technical Context

**Language/Version**: Vanilla JavaScript in `MonteCarloSimulation.Web/wwwroot` (no build step); C# .NET 10 for the page tests only

**Primary Dependencies**: The shared date behaviour (`date-fields.js`, `Inputs.initDateFields`/`setDate`/`refreshDateFields`, spec 018)

**Storage**: N/A

**Testing**: `MonteCarloSimulation.Web.Tests` (`PagesTests`), `tools/date-fields/date-fields.test.mjs`, `tools/i18n/i18n.test.mjs` (`node --test` from Git Bash)

**Target Platform**: The web app's Scenario runner, desktop and phone browsers

**Project Type**: Web app (static pages + minimal API)

**Performance Goals**: N/A (a few fields)

**Constraints**: The request, the server's checks and every result stay exactly as they are (spec FR-007, SC-002, SC-003)

**Scale/Scope**: One tab, up to 5 rows; about 4 source files plus tests and strings

## Constitution Check

| Principle | Check |
|---|---|
| I. The goal decides | No model choice changes. Pass. |
| II. One engine | No financial math is added to the page: the date is a label for the whole-year count the engine already takes. Pass. |
| III. Tested before it ships | Date-fields Node tests for the new range kind, `PagesTests` for the template, the full suite before the PR is ready. Pass. |
| IV. English and Spanish | The new label and title in `en.json`/`es.json`, review sheet regenerated. Pass. |
| V. Paid features in one place | The new field has `data-requires="graduated-withdrawals"`; no tier logic added. Pass. |

Re-checked after design: unchanged.

## Design

See [research.md](research.md) for the decisions.

- **Template** (`index.html`, `#graduated-row-template`): a date field `<input type="date" name="graduatedDate" required data-requires="graduated-withdrawals">` (label `runner.graduated.date`, "Starts on", title `runner.graduated.dateTitle`) before the years field. The years field stays `type="number" min="1" step="1"`, with the same name and the same checks.
- **Range** (`date-fields.js`): a new kind `graduatedDate` in `KINDS`. Its earliest date is January 1 of (the plan start's year + 1). Its latest is January 1 of the plan's last model year (`MoneyArrival.LastYear`: the plan end's year, or the year before when the plan ends on January 1). Unknown facts give `EARLIEST`/`LATEST`, as for the other kinds. `Inputs.initDateFields` picks it up by name like the others, so the field gets its `min`/`max`, its range message and its width.
- **Sync** (`app.js`):
  - Typing a whole year count (the years field's `input`) sets the date to `${startYear + N}-01-01` through `Inputs.setDate`, which leaves a focused field alone.
  - A plausible date (the date field's `input`) sets the years field to its year − the start year, unless the years field has focus.
  - Leaving the date field (`focusout`) moves it to January 1 of its year.
  - A Plan start date change keeps each date and rewrites each years field.
  - A horizon change refreshes the ranges, as today.
- **Age line**: the line under a row shows only the age on its January 1 (`runner.graduated.age`), since the date field now shows the date.
- **Fill**: `addWithdrawalChangeRow` and `setWithdrawalChanges` fill the date from the year, so a new row, the Optimize hand-off and a shared link all show both. `readWithdrawalChanges` keeps sending `{ year, amount }`.
- **Checks**: the years field keeps today's range and same-year checks (`updateWithdrawalChanges`), which are the server's. The date field adds only the shared range message. A same-year repeat is still flagged on the years field, so the two never disagree.
- **Docs**: CLAUDE.md's Graduated Withdrawals paragraph and the date-fields list (12, with `graduatedDate`'s range).

## Project Structure

### Documentation (this feature)

```text
specs/020-graduated-withdrawal-dates/
├── spec.md
├── plan.md          # this file
├── research.md
├── quickstart.md
├── checklists/requirements.md
└── tasks.md         # /speckit-tasks
```

No `data-model.md` or `contracts/`: no entity, request, response or link format changes (spec FR-007).

### Source Code (repository root)

```text
MonteCarloSimulation.Web/wwwroot/
├── index.html               # the row template's date field
├── app.js                   # sync, fill
├── date-fields.js           # the graduatedDate kind and its range
└── i18n/en.json, es.json    # the new label and title
MonteCarloSimulation.Web.Tests/PagesTests.cs     # date-field counts, the template
tools/date-fields/date-fields.test.mjs           # KINDS and the new range
docs/i18n-review.csv                             # regenerated
CLAUDE.md
```

**Structure Decision**: Existing web project only.

## Complexity Tracking

None.
