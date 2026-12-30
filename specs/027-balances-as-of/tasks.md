# Tasks: "Balances as of" date that defaults to the first of the month

**Input**: Design documents from `specs/027-balances-as-of/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md)

**Tests**: the spec asks for them (FR-018, FR-019). `W/` is `MonteCarloSimulation.Web/wwwroot/`. "The table" is plan.md's Wording table; copy its text exactly. Keep each file's CRLF line endings and BOM state.

## Phase 1: Setup

- [x] T001 On the untouched branch, run `dotnet test MonteCarlo.sln -c Release`, the Node tests (Git Bash) and `npm test` in `tests/browser/`; note the results as the starting point.

## Phase 2: Foundational

- [x] T002 Fix the page clock for `context`, `freePage` and `plusPage` in `tests/browser/support/fixtures.js` with `context.clock.setFixedTime` at noon on January 15, 2027, Denver time (research R5). Run `npm test`: everything still passes with no baseline changed.

**Checkpoint**: the browser suite no longer depends on the day.

## Phase 3: User Story 1 - Start from current balances (P1)

**Goal**: the relabeled date, its hint and its default on both pages.

**Independent test**: with the page's clock at 3/15/2027, each page shows "Balances as of", 3/1/2027 and the hint, and a run starts on 3/1/2027.

- [x] T003 [P] [US1] In `tools/date-fields/date-fields.test.mjs`, test `defaultPlanStart` for every row of data-model.md's "Default by date" table, and that an implausible year gives `2027-01-01`.
- [x] T004 [P] [US1] Create `tests/browser/flows/plan-start.spec.js`, for both pages: at 12/30/2026, 3/15/2027, 3/31/2027, 4/1/2027 and 12/20/2031 the field holds the table's default with no date message; the hint shows and is the field's description; a run (Optimize on the Optimizer) without touching a date sends that `retirementDate`; an earlier date such as 2/10/2027 on 3/15/2027 is accepted; an emptied date stays empty.
- [x] T005 [US1] Add `FIRST_PLAN_START` and `defaultPlanStart` to `W/date-fields.js` (R1).
- [x] T006 [US1] Add `initPlanStart(form)` to `W/inputs.js`, setting the field's `defaultValue` (R2), and call it in `W/app.js` and `W/optimal.js` before `Inputs.initMoneyArrivals`.
- [x] T007 [US1] In `W/index.html` and `W/optimal.html`, change the label and add the hint in one grid cell with `aria-describedby` (R4), change the runner's tooltip, and add any small style it needs to `W/styles.css`. The HTML's date stays `2027-01-01`.
- [x] T008 [US1] Change `field.retirementDate` and `server.retirementDate` in `W/i18n/en.json` with the messages in `MonteCarloSimulation.Web/RunRequest.cs` and `MonteCarloSimulation.Web/OptimalRequest.cs`; add the Spanish of T007 and T008 to `W/i18n/es.json`.
- [x] T009 [US1] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, pin the new label and hint on both pages, and that both pages' `retirementDate` and `employmentStartDate` hold `FIRST_PLAN_START`; in `MonteCarloSimulation.Web.Tests/`, assert the new range message from `/api/run` and `/api/optimal`.

**Checkpoint**: both pages start on the first of the month.

## Phase 4: User Story 2 - What follows the plan start (P1)

**Goal**: following dates and limits match the default from the first moment.

**Independent test**: open at 3/15/2027 and check each one, then change the date and check again.

- [x] T010 [US2] In `tests/browser/flows/plan-start.spec.js`, at 3/15/2027: the job starts 3/1/2027 on both pages; an added annuity's purchase date is 3/1/2027 (Plus, runner); an added life phase's date is January 1 of 2027 plus its years; money arriving in year 40 of a 40-year plan is accepted (it isn't with a January 1 start); a job start the visitor chose stays when the date changes. Fix the call order in `W/app.js` or `W/optimal.js` if any fails.

## Phase 5: User Story 3 - A plan from elsewhere keeps its date (P1)

**Goal**: links, hand-offs and restored pages win over the default.

**Independent test**: open a 1/1/2027 link at 3/15/2027 and compare every input.

- [x] T011 [US3] In `tests/browser/flows/plan-start.spec.js`, at 3/15/2027: a shared link with a 1/1/2027 plan opens with that date and the link's other inputs; so does a version 1 link from `tools/scenario-link/scenario-link.test.mjs`; Run in Scenario Runner carries the Optimizer's date; a typed date, 1/1/2027 included, survives leaving the page and going Back. Fix `initPlanStart` in `W/inputs.js` if any fails.

**Checkpoint**: the default is complete and safe to ship.

## Phase 6: User Story 4 - The balances say their day (P2)

**Goal**: the line above the balances.

**Independent test**: change the date, open Your Money, read the line in both languages.

- [x] T012 [US4] Add the hidden line first in `#panel-money` in `W/index.html` and `W/optimal.html`, `inputs.balancesAsOf` in `W/i18n/en.json` and `W/i18n/es.json`, and its update in `refreshDateFields` in `W/inputs.js` (R3).
- [x] T013 [US4] In `tests/browser/flows/plan-start.spec.js`, on both pages: the line shows the default, follows a typed date, a shared link and the hand-off, changes language, and is hidden while the date is empty or out of range. On the runner, it follows Gordon's `setRetirementDate` (`window.Gordon.page.apply`).

## Phase 7: User Story 5 - "Last day of work" (P2)

**Goal**: the job's end in plain words.

**Independent test**: read the three messages on both pages.

- [x] T014 [US5] Change `form.employment.endDate` in `W/index.html` and `W/optimal.html`; `field.employment.endDate` and the `server.` and `inputs.` `employmentEnd*` keys in `W/i18n/en.json`; the messages in `MonteCarloSimulation.Web/EmploymentRequest.cs`; and their Spanish in `W/i18n/es.json`.
- [x] T015 [US5] Update the three pinned messages in `MonteCarloSimulation.Web.Tests/RunEndpointTests.cs`, pin the new label in `MonteCarloSimulation.Web.Tests/PagesTests.cs`, and test the page's three messages in `tests/browser/flows/plan-start.spec.js`.

## Phase 8: Remaining wording and wrap-up

- [x] T016 Change every other row of the table: `W/index.html`, `W/optimal.html` (with the new key `optimal.annuity.noteSpia`, R6), `W/i18n/en.json`, `W/i18n/es.json`, `MonteCarloSimulation.Web/AnnuityRequest.cs`, and the two assertions in `MonteCarloSimulation.Web.Tests/RunEndpointTests.cs`.
- [x] T017 In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, assert that neither page's HTML nor `en.json` outside `gordon.*` says "plan start date" (SC-007) or "as you expect" (SC-002).
- [x] T018 Run `node tools/i18n/review-sheet.mjs` to regenerate `docs/i18n-review.csv`, then the Node tests.
- [x] T019 Run `npm run test:update` in `tests/browser/` and review the diff of `tests/browser/baselines/layout/`: only the demographics, money, employment and tile baselines may move, and only by the new lines and labels. Correct the comments in `tests/browser/fields/runner.js` and `tests/browser/fields/optimizer.js` about the default date.
- [x] T020 [P] Update `README.md` and `CLAUDE.md`: the field's name, its default, the Your Money line, "Last day of work", and the browser suite's fixed clock.
- [ ] T021 Merge `origin/master` if it moved (#163 touches the same employment messages), then run every test of T001 and compare; confirm no file under `MonteCarloSimulation.Core/`, `MonteCarloSimulation.Optimizer/` or `MonteCarloSimulation.StrategyLab/` changed, nor `W/scenario-link.js` or a `gordon*` file (FR-016, FR-017).
- [ ] T022 Follow [quickstart.md](quickstart.md) by hand, Firefox included.

## Dependencies

- T002 comes before T006: without it the default would break the suite from February 2027 on.
- US1 (T003 to T009) comes before US2, US3 and US4. US5 is independent.
- T016 to T019 follow every story; T021 and T022 are last.

## Parallel work

- T003 and T004 can be written together, before T005. T020 can be written beside T016 to T019.
- `W/i18n/*.json`, the two HTML pages and `plan-start.spec.js` are shared by several stories, so the stories are best done in order.

## Strategy

The smallest useful release is US1 to US3: the new default, with everything that follows it, and links safe. US4 and US5 add clarity. All five go in one pull request.

## Coverage

| Requirement | Tasks |
|---|---|
| FR-001, FR-002, FR-003, FR-008 | T007, T008, T009 |
| FR-004, FR-006, SC-001 | T003, T004, T005, T006, T009 |
| FR-005, SC-003 | T006, T011 |
| FR-007 | T004 (the range itself isn't touched) |
| FR-009 | T006, T010 |
| FR-010 | T012, T013 |
| FR-011, FR-012 | T014, T015 |
| FR-013, FR-014, FR-020, SC-002, SC-007 | T016, T017 |
| FR-015, SC-006 | T008, T012, T014, T016, T018 |
| FR-016, FR-017, SC-004 | T021 (with the existing engine, link and Gordon tests) |
| FR-018, SC-005 | T002, T003, T004 |
| FR-019 | T019 |
