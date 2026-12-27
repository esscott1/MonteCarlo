# Tasks: Graduated withdrawals by date or year (Plus)

**Input**: Design documents from `specs/020-graduated-withdrawal-dates/` (spec.md, plan.md, research.md, quickstart.md)

**Tests**: Included: the constitution's "Tested before it ships", and the page tests that pin the date fields.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

None: no new project, dependency or configuration.

## Phase 2: Foundational (blocks both stories)

- [X] T001 [P] In `tools/date-fields/date-fields.test.mjs`, add `graduatedDate` to the expected `KINDS` and test its range (research R5). Plan start 2026-07-01 with a 30-year horizon gives 2027-01-01 to 2056-01-01. Plan start 2027-01-01 with 30 years gives 2028-01-01 to 2056-01-01 (the plan ends on January 1, so its last model year is 2056). Unknown facts give `EARLIEST`/`LATEST`.
- [X] T002 In `MonteCarloSimulation.Web/wwwroot/date-fields.js`, add `'graduatedDate'` to `KINDS` and its `range` case: the earliest date is January 1 of (the plan start's year + 1); the latest is January 1 of the plan end's year, or the year before when the plan end is January 1. T001 passes.

## Phase 3: User Story 1 - Choose a change by its date (P1)

**Goal**: Each change has a date field, and a date picked there becomes January 1 of its year and sets the year count.

**Independent Test**: quickstart steps 2, 4, 5 and 7.

- [X] T003 [US1] In `MonteCarloSimulation.Web/wwwroot/index.html`'s `#graduated-row-template`, add `<label><span data-i18n="runner.graduated.date">Starts on</span> <input type="date" name="graduatedDate" data-i18n-title="runner.graduated.dateTitle" title="…" required data-requires="graduated-withdrawals"></label>` before the years field.
- [X] T004 [US1] In `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `withdrawalChangeInput` finds `Date`.
  - A date field's `input` with a plausible date sets its row's years field to the date's year − the plan start's year, unless the years field has focus.
  - Its `focusout` moves a date that isn't January 1 to January 1 of its year.
  - The `.graduated-when` line under a valid row shows only the age then (`runner.graduated.age`, "At age {age}", from `ageOnJanuaryFirst`), since the date field now shows the date; nothing without a birthdate.
  - Update the section's header comment.
- [X] T005 [US1] In `app.js`, `addWithdrawalChangeRow` fills the date from its year (`${startYear + year}-01-01`, when the plan start is plausible), so a new row, `setWithdrawalChanges` (the Optimize hand-off, shared links) and a cleared row all show both fields. Call `Inputs.refreshDateFields(form, { quiet: true })` after adding a row, and `Inputs.refreshDateFields(form)` after removing one. `readWithdrawalChanges` is unchanged.
- [X] T006 [P] [US1] English and Spanish for `runner.graduated.date`, `runner.graduated.dateTitle` and `runner.graduated.age` (removing `runner.graduated.when`/`whenAge`, no longer used) in `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`. If the existing `runner.graduated.intro` or `yearTitle` text mentions only the year count, mention the date too.
- [X] T007 [P] [US1] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`:
  - The `KINDS` count 7 → 8 and `index.html`'s date-input count 7 → 8.
  - Pin the row template's `type="date"` field named `graduatedDate` with `data-requires="graduated-withdrawals"`, before the years field.
- [X] T008 [US1] Run `dotnet test MonteCarloSimulation.Web.Tests` and the Node tests; commit `#153 Graduated Withdrawals: a date for each change`.

## Phase 4: User Story 2 - Date and years stay in step (P1)

**Goal**: The years field drives the date too, and a moved plan start keeps each date.

**Independent Test**: quickstart steps 3 and 6.

- [X] T009 [US2] In `app.js`, a years field's `input` with a whole number sets its row's date to `${startYear + N}-01-01` through `Inputs.setDate`, which leaves a focused field alone.
- [X] T010 [US2] In `app.js`, a Plan start date `input`/`change` (plausible dates only) keeps each row's date and rewrites its years field from the new start year (the years field's own checks then run, as today). Horizon changes keep refreshing the checks and ranges as today.
- [X] T011 [US2] Run the tests; commit `#153 Graduated Withdrawals: date and years kept in step` (done with T008 as one commit: both stories share the same few functions).

## Phase 5: Polish

- [X] T012 Run `node tools/i18n/review-sheet.mjs`; check `docs/i18n-review.csv` changed only for this feature's keys.
- [X] T013 Update `CLAUDE.md`:
  - The Graduated Withdrawals paragraph: the date field, January 1 only, the sync, and that the request still sends the year.
  - The date fields: "all 11" → 12, listing the change's date and `graduatedDate`'s range.
- [X] T014 Run `dotnet test MonteCarlo.sln -c Release` and from Git Bash `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`; all pass. Commit `#153 CLAUDE.md, review sheet`; push.
- [X] T015 The quickstart in a browser (steps 1-10), if a browser is available in the session; otherwise leave it to the owner's gate 4 check and say so. (No browser in this session: left to the owner.)

## Dependencies

- T001 → T002 → US1 (T003-T008) → US2 (T009-T011) → Polish.
- T006 and T007 can run beside T004-T005.
- US2 builds on US1's field and fill, in the same file.

## Implementation Strategy

US1 alone is usable (pick a date, the year follows). US2 completes the two-way sync. Each ends with green tests and a commit.
