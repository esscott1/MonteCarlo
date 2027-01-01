# Tasks: Life Phases - an age beside every event's date, and a Later-life care event

**Input**: Design documents from `/specs/035-later-life-care-event/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: included. The constitution (III) requires new behaviour to come with tests, and visible changes with browser tests kept in `tests/browser/`.

**Paths**: `W` = `MonteCarloSimulation.Web/wwwroot`. Work in the worktree `C:\src\MonteCarlo-189-later-life-care-event`. Nothing in `MonteCarloSimulation.Core` or `MonteCarloSimulation.Optimizer` changes.

## Phase 1: Setup

No setup: no new project, dependency or tool.

## Phase 2: Foundational (the arithmetic both stories use)

- [X] T001 Add `dateAtAge(birthdate, age)`, `nearestAge(birthdate, date)` and `careDate({ birthdate, planStart, laterLifeAge })` to `W/life-phases.js` (no DOM, no text): `dateAtAge` is `DateFields.addYears` (February 29 to February 28); `nearestAge` is `DateFields.wholeAge` plus one when the date is nearer the next birthday than the last, null when either date isn't plausible; `careDate` is the birthday at the age, or the plan start when that birthday is before it
- [X] T002 Test them in `tools/life-phases/life-phases.test.mjs`: an age gives its birthday; a date on, just before and just after a birthday, and near the halfway point; a February 29 birthdate; implausible dates give null; `careDate` inside the plan and before the plan start

**Checkpoint**: `node --test tools/life-phases/life-phases.test.mjs` passes.

## Phase 3: User Story 1 - Say when an event happens by my age (P1)

**Goal**: every event shows an age beside its date, and either sets the other.

**Independent Test**: birthdate July 7, 1969; add Mortgage paid off; age 72 gives July 7, 2041; March 1, 2041 gives age 72.

- [X] T003 [US1] In the mortgage and other templates of `W/index.html` and `W/optimal.html`, add the age field beside the date: a label (`phases.age`, "Age") with `<input type="text" inputmode="numeric" name="eventAge" maxlength="3" pattern="[0-9]{1,3}" autocomplete="off" data-requires="graduated-withdrawals">`; the two pages' templates stay identical
- [X] T004 [US1] In `W/spending-events.js`: on `input` in an age field holding a whole number, set the row's date to `LifePhases.dateAtAge` and call `Inputs.refreshDateFields(form)`; in `refreshEvents`, write each row's age from `LifePhases.nearestAge` unless the age field has focus; on `focusout` with an empty or non-whole age, put back the date's age; with no plausible birthdate the age is empty and disabled; Medicare's `.event-date` line already names its age ("the month you turn 65"), so it is unchanged. The age stays out of `read()` and `readForFile()`
- [X] T005 [P] [US1] Place the age beside the date in `W/styles.css` (the same on both pages, using the existing tokens). Done without a style change: an event's fields already sit in a wrapping row, so the age follows the date
- [X] T006 [P] [US1] Add `phases.age` (its English is the HTML's) to `W/i18n/es.json`
- [X] T007 [US1] Add the age field to the field inventory in `tests/browser/fields/events.js` (a valid sample and an invalid one), so the coverage guard passes
- [X] T008 [US1] Browser tests in `tests/browser/flows/life-phases.spec.js`, on both pages: an age sets the date; a date sets the nearest age; a birthdate change keeps the date and reworks the age; an empty birthdate empties and disables the age; Medicare shows its age as text with no age field; the request of a run (read from the page's own request) holds the date and no age

**Checkpoint**: an event can be placed by age alone, on both pages.

## Phase 4: User Story 2 - Plan for later-life care in one step (P1)

**Goal**: Later-life care in the dropdown, one per plan, with its defaults, following the tab's age.

**Independent Test**: on the default plan, add it: +1,000, In future dollars ticked, age 85, the 85th birthday; run, and the year table shows the extra spending from that date.

- [X] T009 [US2] `MonteCarloSimulation.Web/SpendingEventRequest.cs`: the kind check accepts `care` ("Must be mortgage, medicare, other or care."); more than one `care` sets `errors["spendingEvents"] = "Later-life care can be added only once."`; update the class comment
- [X] T010 [P] [US2] `MonteCarloSimulation.Web.Tests/SpendingEventsTests.cs`: a `care` event runs and gives exactly the result of an Other event with the same date, amount and flag; two are a 400 on `spendingEvents`; a Free visitor's is a 403 like any event; its date past the plan is a 400 as for the other kinds
- [X] T011 [US2] In `W/index.html` and `W/optimal.html`: add `<option value="care" data-i18n="phases.add.care">Later-life care</option>` to `#event-kind`, and `<template id="event-care-template">` (`data-kind="care"`): the title and Remove, the date and age, Monthly change with `value="1,000"`, a hint (`phases.careHint`), In future dollars ticked, and the shared future-dollars hint; identical on both pages
- [X] T012 [US2] In `W/spending-events.js`: `KIND_NAMES.care`; a row added from the dropdown gets `data-follows="true"`, and while it has it `refreshEvents` sets its date to `LifePhases.careDate` of the current plan unless its date or age has focus; an `input` on its date or age removes the mark; the `care` option is disabled and hidden while a care row exists (and the choice moves off it), as Medicare's is; `addRow('care', values)` from a request or link doesn't follow
- [X] T013 [P] [US2] `W/game.js`: `KIND_NAMES.care`, so the Game tab's sign names it
- [X] T014 [P] [US2] `W/i18n/en.json` and `W/i18n/es.json`: `phases.kind.care`, `phases.add.care`, `phases.careHint`, and the `server.*` templates for the two server messages of T009
- [X] T015 [P] [US2] `MonteCarloSimulation.Web.Tests/PagesTests.cs`: both pages hold the `care` option and an identical care template, beside the checks the other kinds have
- [X] T016 [US2] Browser tests in `tests/browser/flows/life-phases.spec.js` and the care row in `tests/browser/fields/events.js`: the defaults; the date follows the tab's age until the event's date or age is typed; one per plan, offered again after Remove; the Later-life care phase's line is the same with and without the event (FR-018); added when already past the tab's age, it is dated the plan start; the results list it by name; a Free visitor finds it locked; Spanish names it. In `tests/browser/flows/game.spec.js`, a care event's sign carries its name

**Checkpoint**: a later-life care cost is added with two actions and runs.

## Phase 5: User Story 3 - Be told when an event is past the end of my plan (P2)

**Goal**: an event past the plan's end says so, and nothing runs.

**Independent Test**: plan through age 95; age 97 on an event shows the message and Run stops on the tab.

- [X] T017 [US3] `W/inputs.js` `dateMessage`: for an `eventDate` field whose value is after `bounds.max`, return `t('inputs.eventBeyondPlan')`; before `bounds.min` it keeps `inputs.date.range`. Add `inputs.eventBeyondPlan` ("This date is beyond the end of your plan.") to `W/i18n/en.json` and `W/i18n/es.json`
- [X] T018 [US3] Browser tests in `tests/browser/flows/life-phases.spec.js`: an age past the end and a date past the end each show the message; Run and Optimize on the Scenario runner, and Find optimal on the Spending Optimizer, don't start and open the tab; a care event added when the plan ends before the tab's Later-life care age shows it; shortening the plan shows it on an event that was inside; bringing the event back clears it; a date before the plan start keeps today's message

## Phase 6: User Story 4 - Keep and share a plan with the new event (P2)

**Goal**: the care event survives the saved file, the shared link and the hand-off.

**Independent Test**: save and upload, share and open, hand off from the Optimizer: the event is there each time.

- [X] T019 [P] [US4] `W/inputs-file.js`: `VERSION` 3; `EVENTS.care = group({ kind: text, date: text, monthlyChange: text, futureDollars: flag, followsAge: flag })`; at most one `care`; a version 2 file reads with the same shape; update the header comment. `W/spending-events.js` `readForFile`/`fillFromFile` write and restore `followsAge`. `tools/inputs-file/`: `version-3-runner.json` and `version-3-optimizer.json` with a care event, and tests in `inputs-file.test.mjs` (round trip, two care events are `damaged`, a version 2 file still opens)
- [X] T020 [P] [US4] `W/scenario-link.js`: `VERSION` `'6'`; `EVENT_KINDS.care = 'c'`; `EVENT_FIELDS.care = [['monthlyChange', 'num']]`; `'5'` joins the accepted older versions; a link with two care events doesn't decode; update the header comment. `tools/scenario-link/scenario-link.test.mjs`: pin a version 6 link with a care event, and a version 5 link still decodes
- [X] T021 [US4] Browser tests: `tests/browser/flows/saved-inputs.spec.js` round-trips a care event, following and not; in `tests/browser/flows/life-phases.spec.js` (or the share and hand-off specs that exist), a shared link and the Optimizer's hand-off each bring the care event back with its date, amount and flag

## Phase 7: Polish

- [X] T022 Regenerate the review sheet: `node tools/i18n/review-sheet.mjs` (commits `docs/i18n-review.csv`)
- [X] T023 Update `CLAUDE.md`: the Life Phases paragraph (the age field, the `care` kind, its following, the beyond-the-end message), Saved inputs (version 3) and Shared links (version 6)
- [X] T024 Run everything from Git Bash: `dotnet test MonteCarlo.sln`, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`, and `npm test` in `tests/browser/`; if a layout baseline changes, `npm run test:update` and review its diff; then walk `quickstart.md`

## Dependencies

- T001-T002 first. US1 (T003-T008) before US2, which reuses the age field in its template.
- US3 (T017-T018) needs US1's age field for its age cases.
- US4 (T019-T021) needs US2's kind.
- [P] tasks touch different files from the tasks beside them.

## Implementation Strategy

US1 alone is the MVP: it answers the issue's main complaint. US2 adds the event, US3 the message, US4 the file and link. Commit after each story, staging by path.
