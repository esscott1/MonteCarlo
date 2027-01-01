# Tasks: Your age beside the Social Security start date

**Input**: Design documents from `specs/031-social-security-age/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [quickstart.md](quickstart.md)

**Tests**: the constitution asks for them (III). `W/` is `MonteCarloSimulation.Web/wwwroot/`. Keep each file's CRLF line endings and BOM state.

## Phase 1: Setup

- [x] T001 Merge `origin/master` if it moved, install the browser tests' packages in `tests/browser/`, and run the Node and browser tests on the untouched code as the starting point.

## Phase 2: Foundational

- [x] T002 [P] In `tools/date-fields/date-fields.test.mjs`, test `ageOn` on every row of research.md's R1 table, and null for an implausible date or one on or before the birthdate.
- [x] T003 Add `ageOn` to `W/date-fields.js` and its exports (R1).

**Checkpoint**: the rule is pinned.

## Phase 3: User Story 1 - See how old I'll be (P1)

**Goal**: the age beside the date, in both languages.

**Independent test**: enter a birthdate and several start dates, and read the age.

- [x] T004 [P] [US1] Create `tests/browser/flows/social-security-age.spec.js`, as a Free visitor: "Age 62" on the default dates; the month wordings for 8/7/2033, 11/6/2033 and 11/7/2033; the Spanish after a language switch; the age as the field's accessible description, with its accessible name unchanged; still shown when married filing jointly and with a Social Security amount of 0; hidden for an empty start date, a half-typed one, one out of range, and an out-of-range birthdate; level with the date in the desktop window; at 320 px wide, the age inside the tile and no sideways scrolling of the page beyond what it had without the age.
- [x] T005 [P] [US1] Add plan.md's three keys to `W/i18n/en.json` and `W/i18n/es.json`.
- [x] T006 [US1] In `W/index.html`, wrap the start date's label and add `#ss-age` and `aria-describedby`; style `.date-with-age` in `W/styles.css`, the age's text centred on the input's height (R3).
- [x] T007 [US1] In `W/inputs.js`, write the age in `refreshDateFields`, after the dates' checks (R2).

**Checkpoint**: the feature works for typed dates.

## Phase 4: User Story 2 - Right however the dates got there (P1)

**Goal**: the age always matches the two dates on the page.

**Independent test**: change the dates each way in FR-003 and check the age after each.

- [x] T008 [US2] In `tests/browser/flows/social-security-age.spec.js`, check the age after: a birthdate change with a chosen start date, and with the default one; leaving an emptied start date; Optimize, Optimize Social Security and the Spending Optimizer's hand-off (as a Plus visitor); a shared link; an uploaded file and its Undo; and Gordon's birthdate and start date actions. In each, compare it with the age worked out from the two fields' values, and make sure the start date or birthdate really changed.
- [x] T009 [US2] In the same file, check that the request, the saved file and the shared link hold no age: their fields are the ones they had before (FR-008).

**Checkpoint**: both stories pass.

## Phase 5: Polish

- [x] T010 In `tests/browser/`, run `npm run test:update` and review the diff: only the start date label's width may change, in the three `baselines/layout/runner-*-income.json` files. Discard any other baseline change and find its cause.
- [x] T011 [P] Run `node tools/i18n/review-sheet.mjs` to regenerate `docs/i18n-review.csv`.
- [x] T012 [P] Describe the age in `CLAUDE.md`'s date fields paragraph.
- [x] T013 Run every suite in [quickstart.md](quickstart.md), look at the browser tests' screenshots (they drive the by-hand steps), and review the whole diff.

## Dependencies & Execution Order

- T001, then T002 and T003, then US1, then US2, then Polish.
- T006 comes before T007, and T005 before T007 is checked. T008 and T009 share a file, so they run in order.
- **In parallel**: T004 with T005; T011 with T012.

## Implementation Strategy

US1 alone is usable, but both stories ship together: an age that can go stale is worse than none.
