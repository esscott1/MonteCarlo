# Tasks: "Plan through age" in place of "Horizon (years)"

**Input**: Design documents from `specs/028-plan-through-age/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md)

**Tests**: the spec asks for them (FR-016, FR-017). `W/` is `MonteCarloSimulation.Web/wwwroot/`. "The table" is plan.md's Wording table; copy its text exactly. Keep each file's CRLF line endings and BOM state.

## Phase 1: Setup

- [x] T001 Merge `origin/master` if it moved. Run every suite on the untouched commit and note the results as the starting point.

## Phase 2: Foundational

- [x] T002 [P] In `tools/date-fields/date-fields.test.mjs`, test the rule on every row of data-model.md's example table, its inverse, the allowed ages with and without a 100-year limit, and null for implausible dates or a start on or before the birthdate.
- [x] T003 Add `wholeAge`, `yearsToAge`, `ageAfterYears` and `planAgeRange` to `W/date-fields.js` (R2).
- [x] T004 Add `planYears` and `setPlanYears` to `W/inputs.js` (R3).

**Checkpoint**: the rule is pinned.

## Phase 3: User Story 1 - Say the age, not the years (P1)

**Goal**: the new field and its line on both pages, and the right years sent.

**Independent test**: on each page, enter an age, read the line, run, and check the years sent.

- [x] T005 [P] [US1] Create `tests/browser/flows/plan-through-age.spec.js`, for both pages: the default 95 and its line; 90 sends 33 years; a 12/29/2026 start gives 38 years; the line in Spanish; "1 year" for a one-year plan; the line describes the field.
- [x] T006 [US1] In `W/index.html` and `W/optimal.html`, replace the `years` input with `planThroughAge` (`min="1" max="110" step="1" value="95" required`), its label, tooltip and line in one cell; rename `.plan-start` to `.field-with-hint` there and in `W/styles.css` (R5).
- [x] T007 [US1] In `W/inputs.js`, write the line in `refreshDateFields` (R4) and move `lastArrivalYear` and `dateFacts` to `planYears`; in `W/app.js` and `W/optimal.js`, do the same for `runRequest`, `readRequest` and `annuityStartRange` (R3).
- [x] T008 [US1] Add the table's new keys to `W/i18n/en.json` and `W/i18n/es.json`, change `field.years`, and remove `runner.horizon` and `runner.yearsTitle`.

**Checkpoint**: both pages plan to an age.

## Phase 4: User Story 2 - The age holds when a date changes (P1)

**Goal**: dates move the years, never the age, and every limit follows.

**Independent test**: change each date and check the age, the line and each dependent limit.

- [x] T009 [US2] Move the listeners on `years` to `planThroughAge` in `W/inputs.js`, `W/app.js` and `W/optimal.js`, and add `birthdate` to the money-arriving check (R3).
- [x] T010 [US2] In `tests/browser/flows/plan-through-age.spec.js`, on both pages: 7/1/2027 to 8/1/2027 keeps 95 and goes from 38 years to 37; a birthdate ten years earlier takes ten years off; after a changed age, and after a changed birthdate, the last money-arriving year, a life phase's latest date and the job's latest date follow (the annuity purchase date too, on the runner).

## Phase 5: User Story 3 - A clear message (P2)

**Goal**: the two messages, shown like the date fields' own.

**Independent test**: enter each kind of wrong age and read the message.

- [x] T011 [US3] In `W/inputs.js`, take the message display out of `refreshDateFields`' loop into one function, and use it for the age with its rule and its `min` and `max`; include the field in the focusout and invalid handling (R4). Give the Optimizer its 100-year limit.
- [x] T012 [US3] In `tests/browser/flows/plan-through-age.spec.js`, on both pages: 57, 111, 90.5 and empty give their messages, in English and Spanish; a birthdate that makes the person too old shows the message without changing the age; a run stops there and opens Demographics; an out-of-range birthdate shows only its own message and hides the line; on the Optimizer, someone 5 at the start is allowed up to 105.

## Phase 6: User Story 4 - Plans from elsewhere (P2)

**Goal**: links, the hand-off and Gordon keep their years.

**Independent test**: share, open and compare the years sent.

- [x] T013 [US4] Use `setPlanYears` in `applySimulatorHandoff` and `applyScenarioRequest` in `W/app.js`, after both dates; in `W/gordon.js`, make `setHorizon` set the age that gives his years and `get()` read `planYears`.
- [x] T014 [US4] In `tests/browser/flows/plan-through-age.spec.js`: a 40-year link opens at 97 and sends 40 years; the Optimizer's age 92 arrives as 92 with the same years; Gordon's `setHorizon` of 30 years gives 87 and sends 30. Run the existing link and Gordon Node tests unchanged.

## Phase 7: Remaining wording and wrap-up

- [x] T015 Change `info.optimal.intro` in `W/i18n/en.json` and `W/i18n/es.json` (the table).
- [x] T016 In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, update the two Demographics lists, and assert on both pages: the field, its default, its tooltip and its line; no `name="years"`, no `elements['years']` in the scripts, and no "Horizon" in the page text.
- [x] T017 Replace the `years` entries in `tests/browser/fields/runner.js` and `tests/browser/fields/optimizer.js`, and the read of the old field in `tests/browser/flows/plan-start.spec.js`.
- [x] T018 Run `node tools/i18n/review-sheet.mjs`, then the Node tests.
- [x] T019 Run `npm run test:update` in `tests/browser/` and review the diff of `tests/browser/baselines/layout/`: only Demographics, whose field is renamed and gains a line, and the tiles' heights may move.
- [x] T020 [P] Update `README.md` and `CLAUDE.md`: the field, the rule, `planYears` and `setPlanYears`, and that the Optimizer figures recorded there were measured on 40-year defaults.
- [x] T021 Merge `origin/master` if it moved, run every suite and compare with T001; confirm no file under `MonteCarloSimulation.Core/`, `MonteCarloSimulation.Optimizer/` or `MonteCarloSimulation.StrategyLab/` changed, no `.cs` file of the web app, nor `W/scenario-link.js` or `W/gordon-script.js` (FR-009 to FR-012).
- [x] T022 Follow [quickstart.md](quickstart.md). Steps 1 to 7 were checked by the browser tests and screenshots, step 8 in the translation files.

## Dependencies

- T002 to T004 come first. US1 comes before the other stories, which are best done in order: they share `inputs.js` and one test file.
- T006 to T009 and T013 leave the page working only together, so they go in one commit.
- T015 to T019 follow every story; T021 and T022 are last.

## Parallel work

- T002 and T005 can be written beside the code. T020 can be written beside T016 to T019.
- The test suites that don't depend on each other run side by side in T001 and T021.

## Strategy

US1 and US2 are the feature; US3 and US4 make it safe. All four go in one pull request.

## Coverage

| Requirement | Tasks |
|---|---|
| FR-001, FR-002, SC-003 | T006, T008, T016 |
| FR-003 | T005, T007, T008 |
| FR-004, FR-016, SC-001 | T002, T003, T005 |
| FR-005, SC-002 | T009, T010 |
| FR-006 | T004, T007, T009, T010 |
| FR-007, FR-008 | T003, T011, T012 |
| FR-009 | T008, T021 |
| FR-010, SC-004 | T013, T014 |
| FR-011 | T013, T014, T021 |
| FR-012, FR-013, SC-005 | T021 (with the existing engine and results tests) |
| FR-014 | T015 |
| FR-015, SC-006 | T008, T015, T018 |
| FR-017 | T017, T019 |
