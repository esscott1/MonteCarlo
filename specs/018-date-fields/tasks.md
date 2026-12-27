---

description: "Task list for #149: date fields you can type into or pick from a calendar"
---

# Tasks: Date fields you can type into or pick from a calendar, all behaving the same

**Input**: Design documents from `specs/018-date-fields/`. Read `plan.md`, `research.md` (R1-R9), `data-model.md`, `contracts/date-fields.md` and `quickstart.md` before starting.

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Wanted. The constitution requires tests that pin new behaviour, so each story's tests come before its code.

**Organization**: Grouped by user story.

**Working rules**:
- Work in `C:\src\MonteCarlo-149-date-fields`, never in `C:\src\MonteCarlo`.
- Files are CRLF; keep each file's BOM state (`app.js` has a BOM). New files get no BOM.
- Run Node tests from Git Bash.
- Commit per phase as `#149 <what changed>`, staging by path.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)

---

## Phase 1: Setup

- [X] T001 Baseline before any code change. From Git Bash in the worktree:
  - run `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs` and `dotnet test MonteCarlo.sln`;
  - record the pass counts in the scratchpad (`C:\Users\erics\AppData\Local\Temp\claude\s\886540339830\scratchpad\149-baseline.txt`).

  Both must pass before anything changes.

---

## Phase 2: Foundational (blocks every story)

**Purpose**: The shared script and its wiring, which every story uses.

- [X] T002 [P] Write `tools/date-fields/date-fields.test.mjs`. Load `MonteCarloSimulation.Web/wwwroot/date-fields.js` in a `vm` context with `{ window: {} }`, like `tools/run-sort/run-sort.test.mjs`. Pin:
  - `isPlausible`:
    - true for `1900-01-01`, `2200-12-31` and `2030-01-15`;
    - false for `1899-12-31`, `2201-01-01`, `0002-01-15`, `0020-01-15`, `196900-07-07`, `2030-02-30`, `''`, `null` and `undefined`.
  - `addYears`: `2024-02-29` + 1 → `2025-02-28`.
  - `addMonths`: `2025-08-31` + 6 → `2026-02-28`.
  - `addDays`: `2030-01-01` − 1 → `2029-12-31`.
  - `today(new Date(2026, 11, 27))` → `2026-12-27`.
  - `range(kind, facts, today)` for every kind in `KINDS`, with the bounds in `research.md` R5. Use `today` `2026-12-27`, birthdate `1969-07-07`, plan start `2027-01-01` and horizon 30. Planned and owned `annuityStartDate` both.
  - The fallback to `EARLIEST` `1900-01-01` / `LATEST` `2200-12-31` for each bound whose fact is missing or implausible (birthdate `0002-07-07`, no plan start, horizon 0).
  - `retirementDate`'s minimum is the later of `2026-01-01` and birthdate + 1 day.
  - Every bound returned is plausible.
  - `inRange` at both edges.
  - `FIRST_TAX_YEAR === 2026`.

  The test fails until T003.
- [X] T003 Create `MonteCarloSimulation.Web/wwwroot/date-fields.js`: `window.DateFields`, with no DOM and no text. Members per `contracts/date-fields.md`:
  - `FIRST_TAX_YEAR`, `EARLIEST`, `LATEST`, `KINDS`;
  - `isPlausible`;
  - `addDays`/`addMonths`/`addYears`, moved from `app.js` with their comments (`DateOnly` clamping);
  - `today`, `range`, `inRange`.

  Header comment: what it is, that `tools/date-fields/date-fields.test.mjs` pins it, and that `PagesTests` keeps `FIRST_TAX_YEAR` equal to Core's `FederalTaxBrackets.Year`. Make T002 pass.
- [X] T004 Load it on both pages: `<script src="date-fields.js"></script>` right before `inputs.js` in `MonteCarloSimulation.Web/wwwroot/index.html` and `MonteCarloSimulation.Web/wwwroot/optimal.html`. Don't add it to the i18n test's `SCRIPTS`: it calls no `t()`.
- [X] T005 In `MonteCarloSimulation.Web/wwwroot/inputs.js`, add the Inputs members from `contracts/date-fields.md`.
  - `setDate(input, value)`: no write when `document.activeElement === input`; returns whether it wrote.
  - `initDateFields(form, { facts, rules })`, using event delegation on `form` for `input`, `change`, `focusout` and `invalid`, plus `i18n:change`. For every `input[type="date"]`:
    - **Bounds**: `min`/`max` from `DateFields.range(kind, facts, DateFields.today())`. `kind` is the name without its trailing digits. Facts are the form's `birthdate`, `retirementDate` and `years`, plus `options.facts?.(input)`.
    - **Custom validity**: the first of
      - `t('inputs.date.incomplete')` when `validity.badInput`;
      - `t('inputs.date.range', { min, max })` with `formatAsOf` dates when the value is outside the bounds;
      - `options.rules?.[kind]?.(input)`;
      - `''`.
    - **Message line**: a `<span class="date-message" id=…>` with `aria-live="polite"`, inserted after the input once and named in its `aria-describedby`. It follows `data-model.md`'s transitions: never changed while the input has focus; shown on `focusout` or `invalid` when the message isn't empty; hidden when it is; on a recompute caused by another field, shown when newly invalid and hidden when valid.
    - **Never** writes a value.
  - `refreshDateFields(form)`: the same recompute, on demand.
  - Export all three.
- [X] T006 [P] Add `inputs.date.range` ("Enter a date from {min} to {max}.") and `inputs.date.incomplete` ("Enter a complete date.") to `MonteCarloSimulation.Web/wwwroot/i18n/en.json`, with Spanish in `MonteCarloSimulation.Web/wwwroot/i18n/es.json`.
- [X] T007 [P] In `MonteCarloSimulation.Web/wwwroot/styles.css`:
  - one rule giving every `.tabs-tile input[type="date"]` the same width, in `em`, fitting a full date and the calendar icon (research R8);
  - a `.date-message` style matching the existing small hints (the `.annuity-cola-rule` hint's look), hidden with `[hidden]`.

  Add no new hard-coded colours; use the tokens.
- [X] T008 Call `Inputs.initDateFields(form, …)`:
  - in `MonteCarloSimulation.Web/wwwroot/app.js`, with `facts` for annuity rows: `owned` is `paidWith(row) === 'owned'`, `purchaseDate` is the row's purchase date;
  - in `MonteCarloSimulation.Web/wwwroot/optimal.js`, with no facts.

  Call `Inputs.refreshDateFields(form)` after `addAnnuityRow` and after page fills (`applySimulatorHandoff`, `applyScenarioRequest`).

  In `app.js`:
  - replace the local `addYears`, `addMonths`, `addDays` and `isIsoDate` with `DateFields`' functions. Keep short local aliases if many call sites use them, e.g. `const { addYears, addMonths, addDays } = DateFields;`;
  - stop writing the annuity fields' `min`/`max` in `updateAnnuityRow` and `addAnnuityRow` (the shared code sets them);
  - keep `earliestDiaStart` as `DateFields.addYears(DateFields.today(), 2)` for the new row's default value.
- [X] T009 Fold the Employment tab's messages into the shared validity in `MonteCarloSimulation.Web/wwwroot/inputs.js`:
  - `checkEmployment` no longer calls `setCustomValidity`. `initEmployment` registers the job dates' messages as rules (`employmentStartDate`, `employmentEndDate`), the same texts and order as today.
  - Pay changes trigger `refreshDateFields(form)`.
  - `initDateFields` must merge rules registered by `initEmployment` and the page's own options; order the calls so it works on both pages.
  - `setEmployment` refreshes too.

**Checkpoint**: Both pages load with no console errors; every date field has `min`/`max`; `node --test tools/date-fields/date-fields.test.mjs` passes. Commit `#149 Shared date fields: plausible check, ranges and messages`.

---

## Phase 3: User Story 1 - Type a planned annuity's purchase date (P1) 🎯 MVP

**Goal**: The purchase date keeps what's typed. Its default fills only on a Paid with change or when left empty.

**Independent test**: quickstart step 2.

- [X] T010 [US1] Add a `PagesTests` case in `MonteCarloSimulation.Web.Tests/PagesTests.cs` that `app.js`'s `updateAnnuityRow` no longer fills the purchase date. Its body has no `purchase.value =` assignment, and the purchase default goes through `Inputs.setDate`. It fails until T011. (Written after T011 in practice; its assertions fail on the old `updateAnnuityRow` by construction.)
- [X] T011 [US1] In `MonteCarloSimulation.Web/wwwroot/app.js`:
  - remove `if (fromBalance && !purchase.value && isIsoDate(retire)) purchase.value = retire;` from `updateAnnuityRow`;
  - in the rows' `change` handler, when `annuityPaidWith*` changes to a balance and the purchase date is empty, `Inputs.setDate(purchase, plan start)` when the plan start is plausible, then `updateAnnuityRow`;
  - add a rows `focusout` handler: an empty `annuityPurchaseDate` gets the plan start the same way, then `updateAnnuityRow(row)` and `refreshAnnuityRate()`.

  Check that the hand-off's and shared links' annuity fill (`addHandoffAnnuities`, `applyScenarioRequest`), which sets Paid with and the purchase date, still ends with their purchase date. Update the comment above `updateAnnuityRow`.
- [X] T012 [US1] In `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `purchaseDateOf` and `planEnd` read dates through `DateFields.isPlausible`, so a half-typed purchase year never sets the DIA start's bounds;
  - the DIA start's move inside its bounds in `updateAnnuityRow` uses the shared range (`DateFields.range('annuityStartDate', …)`) and writes through `Inputs.setDate`.
- [X] T013 [US1] By hand (quickstart step 2), in Chrome with the scratchpad CDP driver: type `01152030` and nine other dates containing zeros into Purchase date. Each one stays (SC-001). Clearing and leaving restores the plan start; a calendar pick stays. Record the results for the PR.

**Checkpoint**: The bug is fixed. Commit `#149 The annuity purchase date keeps what's typed`.

---

## Phase 4: User Story 2 - Every date field types and picks the same way (P2)

**Goal**: Followers and lookups act only on plausible dates and never write into a focused field. No script opens the calendar; one width.

**Independent test**: quickstart steps 3 and 5.

- [X] T014 [P] [US2] Add `PagesTests` cases in `MonteCarloSimulation.Web.Tests/PagesTests.cs`:
  - `date-fields.js` loads before `inputs.js` on `index.html` and `optimal.html`;
  - every `type="date"` input's `name` in both pages' HTML (the annuity row template included) is in `date-fields.js`'s `KINDS` list, read from the served script;
  - `app.js` and `optimal.js` both call `Inputs.initDateFields`;
  - `showPicker` appears in no served page script;
  - `styles.css` has a `.tabs-tile input[type="date"]` rule with a `width`;
  - `date-fields.js`'s `FIRST_TAX_YEAR` equals `FederalTaxBrackets.Year`.
- [X] T015 [US2] Social Security start in `MonteCarloSimulation.Web/wwwroot/app.js`'s `initSocialSecurityDefault`:
  - it follows only a plausible birthdate, writing through `Inputs.setDate`;
  - on `focusout` with an empty value, it goes back to the 62nd birthday (when the birthdate is plausible) and follows again (`chosenByUser = false`);
  - the hand-off's, Optimize Social Security's and Gordon's `input` event still marks it chosen.
- [X] T016 [US2] Job start in `MonteCarloSimulation.Web/wwwroot/inputs.js`'s `initEmployment`:
  - `follow` copies only a plausible plan start, through `setDate`;
  - on `focusout` with an empty start, it's set back to the plan start, `data-chosen` is removed, and it follows again;
  - `lastArrivalYear` uses `DateFields.isPlausible`.
- [X] T017 [US2] In `MonteCarloSimulation.Web/wwwroot/app.js`, make the remaining followers read dates through `DateFields.isPlausible`:
  - `updateColaRule` (birthdate and start);
  - `annuityRateKey` (no SPIA rate lookup for a half-typed age);
  - `ageOnJanuaryFirst` and `updateWithdrawalChanges`' first calendar year;
  - `updateEarningsTestNote` (all three dates);
  - any other `isIsoDate` left (grep for it, and for `/^\d{4}-\d{2}-\d{2}$/` in `inputs.js`, `app.js` and `optimal.js`).
- [X] T018 [US2] By hand (quickstart steps 3 and 5), on both pages:
  - type a birthdate and a plan start digit by digit and watch Social Security start, job start and the network tab (SC-003);
  - check that a click selects a date part and the icon or Alt+Down opens the calendar;
  - check that all date fields measure the same computed width (SC-005).

  In Chrome, Edge and Firefox. (Done in headless Chrome only: Edge and Firefox weren't available. Check them by hand.)

**Checkpoint**: Commit `#149 Every date field follows only plausible dates`.

---

## Phase 5: User Story 3 - Dates stay within sensible ranges (P3)

**Goal**: Each field's range, its message on leaving, Spanish, and ranges that follow other inputs. Gordon stays inside the ranges.

**Independent test**: quickstart step 4.

- [X] T019 [P] [US3] In `tools/gordon/gordon-script.test.mjs`, add cases. They fail until T020.
  - A birthdate answer more than 100 years ago, or an age over 100, is asked again (`retry`).
  - A job end after the plan end (plan start + the page's horizon from `page.get()`) is asked again.
  - The example household and the existing conversations still pass.
- [X] T020 [US3] In `MonteCarloSimulation.Web/wwwroot/gordon-script.js`:
  - the birthdate step accepts dates from 100 years before today to today, and ages 18-100;
  - the job end step refuses a date after the plan end (plan start + horizon, from `page.get()`; check `page.get()` returns the horizon and add it if not, in `MonteCarloSimulation.Web/wwwroot/gordon.js`).

  Reword `gordon.retry.birth`/`gordon.retry.jobEnd` in `en.json`/`es.json` only if their text no longer fits.
- [X] T021 [US3] Check by hand that the ranges follow other inputs:
  - change the birthdate, plan start and horizon, and check each dependent field's `min`/`max` and message update (US3 scenario 7);
  - check that a date pushed out of range by another input shows its message without being rewritten (the DIA start's move inside its bounds aside).

  Fix anything in `inputs.js`/`app.js` that doesn't refresh: horizon changes, rows added, page fills.
- [X] T022 [US3] By hand (quickstart step 4), in all 11 fields:
  - a 5-digit year stops at four (SC-004);
  - out of range then Tab shows the message, and fixing it then Tab removes it (SC-006);
  - Run or Find optimal opens the tab on it;
  - Spanish messages.

  Also check a Free visitor's locked annuity fields stay locked.

**Checkpoint**: Commit `#149 Date ranges, messages and Gordon's date steps`.

---

## Phase 6: Polish

- [X] T023 [P] Regenerate the review sheet: `node tools/i18n/review-sheet.mjs` (updates `docs/i18n-review.csv`).
- [X] T024 [P] Update `CLAUDE.md`:
  - the shared-inputs paragraph: `date-fields.js` and `DateFields`, `Inputs.initDateFields`/`setDate`/`refreshDateFields`, the plausible-date rule, the ranges, messages on leaving a field, one width;
  - the Annuity paragraph: the purchase date's default only on a Paid with change or when left empty;
  - the `PagesTests` and Node test lists;
  - Gordon's tightened steps.
- [X] T025 Run quickstart's automated section from Git Bash:
  - `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs` and `dotnet test MonteCarlo.sln`;
  - compare with the T001 baseline (only new tests added, none lost).
- [X] T026 Run quickstart step 6 by hand: the Optimizer's Run in Scenario runner, a shared link, Gordon's example, Optimize and Optimize Social Security still fill and run. Then stop the app by its process id.
- [X] T027 Commit `#149 CLAUDE.md, review sheet` and push `feature/149-date-fields`.

---

## Dependencies & Execution Order

- **Setup (T001)** → **Foundational (T002-T009)** → the stories.
- **US1 (T010-T013)** needs T003, T005 and T008.
- **US2 (T014-T018)** needs the foundational phase. It touches `app.js` like US1, so run it after US1.
- **US3 (T019-T022)** needs the foundational phase. T019-T020 (Gordon) are independent of US1/US2.
- **Polish (T023-T027)** comes last.

### Within phases

- T002 before T003 (test first).
- T005 before T008 and T009.
- T006 and T007 run alongside T005.
- T010 before T011; T014 before T015-T017; T019 before T020.

### Parallel opportunities

- T002 ∥ T006 ∥ T007 (separate files).
- T014 ∥ T019 (PagesTests vs. the Gordon test).
- T023 ∥ T024.

## Implementation Strategy

### MVP

- Phases 1-3 fix the reported bug, with the foundation every later story uses.
- Stop after T013 to check the bug in a browser.

### Incremental delivery

- US2 makes every field consistent.
- US3 adds the ranges' messages and Gordon's limits.
- Each phase is a commit, and the tests pass after each.
