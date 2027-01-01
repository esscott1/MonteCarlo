# Implementation Plan: Life Phases - an age beside every event's date, and a Later-life care event

**Branch**: `feature/189-later-life-care-event` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/035-later-life-care-event/spec.md`

## Summary

Two changes to the Life Phases tab, the same on the Scenario runner and the Spending Optimizer. Each event gets an age field beside its date: typing an age sets the date to that birthday, and changing the date shows the nearest whole age. The age is worked out on the page and never leaves it. And the "Event to add" dropdown gets a fourth kind, Later-life care (`care`), one per plan, defaulting to +1,000 a month in future dollars on the birthday at the tab's Later-life care age, which it follows until the visitor edits its date or age.

It is a page change. `MonteCarloSimulation.Core` and `MonteCarloSimulation.Optimizer` are not touched: a `care` event reaches the engine as the same `SpendingEvent(Date, Amount, FutureDollars)` an Other event does. The server's only change is in `SpendingEventRequest.Validate`: it accepts the kind `care` and refuses two of them. The saved-inputs file goes to version 3 and the shared link to version 6, each the version before plus the new kind; the older versions keep opening through the readers that exist, with no new code for them.

## Technical Context

**Language/Version**: JavaScript (plain, no build step) for the pages; C# on .NET 10 for the one server check

**Primary Dependencies**: none new. The pages' own `date-fields.js`, `life-phases.js`, `spending-events.js`, `inputs.js`, `inputs-file.js`, `scenario-link.js`, `game.js`, `i18n.js`

**Storage**: none. The saved-inputs file (version 3) and the shared link (version 6) are made and read in the browser

**Testing**: `node --test` (`tools/life-phases`, `tools/inputs-file`, `tools/scenario-link`, `tools/i18n`), xUnit (`MonteCarloSimulation.Web.Tests`), Playwright (`tests/browser`)

**Target Platform**: the web app's two pages, in current browsers

**Project Type**: web application (ASP.NET Core minimal API serving static pages)

**Performance Goals**: no run, search or page load measurably slower; the age is worked out from two dates per event on each refresh

**Constraints**: results for a plan whose events were entered by date are exactly what they are today (SC-004); the age is never sent, saved or shared (FR-004); English and Spanish

**Scale/Scope**: at most 7 events per plan; two pages; about ten files changed, none in Core or the Optimizer

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | How |
|---|---|---|
| I. The goal decides | Pass | No model choice changes. No Strategy Lab rerun is needed: nothing in Core changes. |
| II. One engine | Pass | No financial math is added anywhere. The age arithmetic is date arithmetic for an input, like the pages' other date fields. |
| III. Tested before it ships | Pass | Node tests for the age and default-date arithmetic and the file's and link's new versions; Web tests for the new kind and its one-per-plan rule; browser tests in `tests/browser/flows/life-phases.spec.js` and the field inventory for the new inputs. |
| IV. English and Spanish | Pass | New keys in `en.json` and `es.json`, the review sheet regenerated. |
| V. Paid features in one place | Pass | `care` is an event: `graduated-withdrawals` locks it on the page (`data-requires`) and `FreeTier.LockedSpendingEvents` already refuses any event without the feature. |

Re-checked after Phase 1: unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/035-later-life-care-event/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── requests.md          # the spendingEvents kind `care`
│   ├── inputs-file-v3.md    # the saved-inputs file, version 3
│   └── shared-link-v6.md    # the shared link, version 6
└── tasks.md                 # /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Web/
├── SpendingEventRequest.cs            # accept "care"; at most one
└── wwwroot/
    ├── index.html, optimal.html       # the dropdown's option, the care template, the age field in each template
    ├── life-phases.js                 # nearestAge, dateAtAge, careDate (no DOM, no text)
    ├── spending-events.js             # the age field, the care row and its following, read/fill/readForFile
    ├── inputs.js                      # the beyond-the-end message for an event's date
    ├── inputs-file.js                 # version 3
    ├── scenario-link.js               # version 6
    ├── game.js                        # the sign's name for `care`
    ├── styles.css                     # the age field's place beside the date
    └── i18n/en.json, es.json          # new keys

MonteCarloSimulation.Web.Tests/
├── SpendingEventsTests.cs             # the new kind, two refused
└── PagesTests.cs                      # both pages hold the same care template and option

tools/
├── life-phases/life-phases.test.mjs
├── inputs-file/inputs-file.test.mjs, version-3-runner.json, version-3-optimizer.json
└── scenario-link/scenario-link.test.mjs

tests/browser/
├── fields/events.js                   # the age field and the care row in the inventory
└── flows/life-phases.spec.js          # age and date in step, the care event, the message, save/share/hand-off

docs/i18n-review.csv                   # regenerated
CLAUDE.md                              # the Life Phases, saved inputs and shared links paragraphs
```

**Structure Decision**: the existing layout. The arithmetic goes in `life-phases.js` (no DOM or text, tested with `node --test`), the rows' behaviour in `spending-events.js`, and the message with the other date messages in `inputs.js`.

## Design

### The age field

- Each of the three entered kinds' templates (mortgage, other, care) gets `<input type="text" inputmode="numeric" name="eventAge" maxlength="3">` in a label beside the date, named by the row's place like the row's other inputs (`eventAge0`). Medicare starts has no date input, so its `.event-date` line gains the age as text.
- `life-phases.js`: `dateAtAge(birthdate, age)` is `DateFields.addYears` (February 29 to February 28); `nearestAge(birthdate, date)` is the completed years (`DateFields.wholeAge`), plus one when the date is nearer the next birthday than the last.
- `spending-events.js`: an `input` on the age with a whole number sets the row's date and refreshes the date fields, so the date's range and message apply as if it had been typed; `refreshEvents` writes each row's age from its date unless the age field has focus; an age field left empty or not a whole number goes back to the date's age. With no plausible birthdate the age is empty and disabled.
- The age is not in `read()`, `readForFile()` or the link, and both pages take their requests' events from `SpendingEvents.read()`, so it is never sent.

### The Later-life care event

- A fourth template, `event-care-template` (`data-kind="care"`), on both pages: date, age, Monthly change (value `1,000`), In future dollars (ticked), a hint, and the shared future-dollars hint. The dropdown gets `<option value="care">`, disabled and hidden while a care row exists, as Medicare's is.
- `life-phases.js` `careDate({ birthdate, planStart, laterLifeAge })`: the birthday at the age, or the plan start when that birthday is before it.
- The row carries `data-follows="true"` when added from the dropdown. While it does, `refreshEvents` sets its date to `careDate` of the current plan (unless its date or age has focus). An `input` on its date or age removes the mark for good.
- `KIND_NAMES` in `spending-events.js` and `game.js` gain `care` (`phases.kind.care`), so the row's title, the results' line and the Game tab's sign name it.

### The end of the plan

- `inputs.js` `dateMessage`: for an `eventDate` field whose value is after its range's latest date, the message is `inputs.eventBeyondPlan` in place of `inputs.date.range`. The range itself (`DateFields.range('eventDate', ...)`) is unchanged, so the field's validity already stops Run and opens the tab. A date before the plan start keeps `inputs.date.range`.

### The server

- `SpendingEventRequest.Validate`: the kind check accepts `care`; more than one `care` is an error on `spendingEvents` ("Later-life care can be added only once."), like Medicare's. `ToEvents` already maps every non-Medicare kind by `MonthlyChange`. The new message gets its `server.*` template in both languages.

### The file and the link

- `inputs-file.js`: `VERSION` 3. `EVENTS` gains `care: group({ kind, date, monthlyChange, futureDollars, followsAge: flag })`, and at most one is allowed. A version 2 file is a version 3 file without a care event, so `parse` reads it with the same shape; version 1 keeps its existing reader.
- `scenario-link.js`: `VERSION` `'6'`. `EVENT_KINDS` gains `care: 'c'`, with `EVENT_FIELDS.care` as mortgage's. A version 5 link decodes with the same code. The link holds the date, not whether it follows: an opened link's care event keeps its date.
- The hand-off (`simulatorHandoff`, version 4) already carries `spendingEvents` in the request's shape; `SpendingEvents.fill` gives a `care` event a row that doesn't follow.

## Complexity Tracking

No constitution violations.
