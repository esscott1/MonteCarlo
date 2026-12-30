# Feature Specification: Reword the site as the Financial Freedom Planner

**Issue**: #164 (https://github.com/esscott1/MonteCarlo/issues/164)

**Feature Branch**: `feature/164-financial-freedom-planner`

**Created**: 2026-12-29

**Status**: Draft

**Input**: The owner's confirmed summary of 2026-12-29 (in the session that took #164 through gate 0 and gate 1).

- **The problem.** The site presents itself as a retirement-only calculator ("Retirement Portfolio Explorer", "withdrawal", "survival"). It is becoming a planner for a person's whole financial life, so someone still working should see at once that it is for them.
- **What the owner chose.** Wording only. Names, the home page message, labels and messages change. No calculation, input, request field, URL, file name, feature id, CSS class or i18n key name changes.
- **Spanish.** The owner approved these terms: Financial Freedom Planner → "Planificador de Libertad Financiera"; Spending Optimizer → "Optimizador de gasto"; Monthly Spending → "Gasto mensual"; Confidence → "Confianza"; Life Phases → "Etapas de la vida".
- **Home page question.** The splash paragraph asks "how much can I spend each month, and for how long?" because #163 (the stop-work date solver) has not merged. It changes to the "how long I truly need to work" version when #163 merges.

## Clarifications

### Session 2026-12-29

- Q: Which home page question should the splash use, given #163 is not yet merged? → A: "how much can I spend each month, and for how long?" (the owner's choice).
- Q: Are the suggested Spanish terms approved? → A: Yes, all five.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The site presents itself as a whole-life planner (Priority: P1)

A visitor lands on the home page and sees the Financial Freedom Planner name and a message that the planner answers how much they can spend and how long their money lasts, whether or not they are retired. Someone still working understands at once that the site is for them.

**Why this priority**: This is the first thing every visitor sees, and it is the reason for the change.

**Independent Test**: Open the home page in English and in Spanish. The page title and heading show the new product name, the new heading and paragraph appear, and the two tile descriptions use the new wording. No old product name appears.

**Acceptance Scenarios**:

1. **Given** a visitor opens the home page in English, **When** the page loads, **Then** the heading reads "Financial Freedom Planner" and the introduction begins "See where you really stand." and asks how much they can spend each month, and for how long.
2. **Given** a visitor switches the page to Spanish, **When** the page redraws, **Then** the product name reads "Planificador de Libertad Financiera" and the new introduction appears in Spanish.
3. **Given** the Scenario Runner or the Spending Optimizer is opened from the home page, **When** its page title is read, **Then** the Scenario Runner keeps its name and the Optimizer page reads "Spending Optimizer".

---

### User Story 2 - Spending is named as spending (Priority: P1)

Wherever the site means the amount a person plans to spend each month, it says "spending", not "withdrawal". Wherever it describes money actually leaving an account, the year tables and their notes still say "withdrawal", because that is what happens to the account.

**Why this priority**: The input a person fills in first is the amount they will spend. Calling it a withdrawal suggests a retirement-only tool.

**Independent Test**: Open the Scenario Runner. The main amount field reads "Monthly Spending", a run's summary and More detail use "planned spending" where they describe the plan, and the year table still reads "Withdrawal". Run the same inputs before and after the change: the figures are identical.

**Acceptance Scenarios**:

1. **Given** the Scenario Runner, **When** the page loads, **Then** the amount field is labeled "Monthly Spending", and its validation message reads "Spending must be non-negative." when the amount is negative.
2. **Given** a finished run, **When** the visitor reads the year table, **Then** the Withdrawal column, "Total withdrawals", "Tax Deferred withdrawal" and "Withdrawal order" still read as before.
3. **Given** a finished run that falls short, **When** the visitor reads the shortfall sentence and the plain-words summary, **Then** the plan is described as "planned spending", not "planned withdrawal" or "desired withdrawal amount".

---

### User Story 3 - Survival is named as confidence (Priority: P2)

The share of simulated markets in which the money lasts is called "confidence" everywhere a visitor reads it, on the Spending Optimizer and the Scenario Runner, in messages and in the plain-words summary. The Spending Optimizer's survival range is the confidence range.

**Why this priority**: "Survival" reads as a medical or game term to many people. "Confidence" says what the figure means for a plan.

**Independent Test**: Open the Spending Optimizer and run it. The range fields read "Minimum confidence" and "Maximum confidence", the result reads "at 82.5% confidence", and the explanation under the result says what confidence means. The page's invalid-range messages use "confidence".

**Acceptance Scenarios**:

1. **Given** the Spending Optimizer, **When** the visitor enters a minimum above the maximum, **Then** the message reads "The minimum confidence must be below the maximum."
2. **Given** a finished Scenario Runner run, **When** the summary is read, **Then** the rate line reads "Confidence: {rate}" and a failed run reads "In {failed} of {total} simulated markets the money did not last {years} years."
3. **Given** a run in which every market lasts, **When** the summary is read, **Then** it reads "The money lasted in every simulated market!"
4. **Given** the Optimizer's result, **When** the visitor reads the explanation, **Then** it says "Confidence" means the share of simulated markets in which the money lasts to the end of the plan.

---

### User Story 4 - Graduated Withdrawals become Life Phases (Priority: P2)

The rows that change the spending over the years are called "Life Phases" on both pages, and each row is "Phase 1" to "Phase 5". The rows work exactly as they do now.

**Why this priority**: "Graduated withdrawal" describes a calculation. A life phase describes what the person is going through.

**Independent Test**: Open the Life Phases tab on the Scenario Runner and on the Spending Optimizer. The tab reads "Life Phases", "Add a phase" adds a row titled "Phase 1", and a sixth phase is refused with "At most 5 life phases.". Enter the same phases before and after the change: the results are identical.

**Acceptance Scenarios**:

1. **Given** either page on a Plus tier, **When** the visitor opens the tab, **Then** the tab reads "Life Phases" and its heading reads "Life phases".
2. **Given** a Free visitor, **When** the visitor reads the lock message, **Then** it reads "Life Phases is a Plus feature."
3. **Given** two phases in the same year, **When** the form is checked, **Then** it reads "Each year can start only one life phase."

---

### User Story 5 - The rest of the site reads as a planner (Priority: P3)

The few remaining "retirement" phrases that describe the person's plan, not a retirement date or retirement accounts, are reworded. The README, the issue templates and the project's guidance name the new product.

**Why this priority**: These are the last places a visitor or contributor would still see the old framing.

**Independent Test**: Read the Spending Optimizer's introduction and its Social Security note, and the plain-words "tip" sentences in the summary, in both languages. The README's title and purpose match the new name.

**Acceptance Scenarios**:

1. **Given** the Spending Optimizer's introduction, **When** it is read, **Then** the balances are described as "as of your plan start date".
2. **Given** the Social Security note on the Spending Optimizer, **When** it is read, **Then** the benefit is described as "collected in total over your plan".
3. **Given** a summary tip for a range the run falls below, **When** it is read, **Then** the suggestion to change the plan reads "or working longer".
4. **Given** the words "full retirement age" and "outside retirement accounts", **When** they appear, **Then** they are unchanged, because they name Social Security's term and a kind of account.

---

### Edge Cases

- A sentence that names the Monthly Withdrawal but sits in a shared string (for example, a plain-words tip) changes for every reader of that string, including Gordon, the scripted guide, which uses the same sentences. That is intended.
- The year table's Withdrawal column and "Tax Deferred withdrawal" keep their words even though the amount above them is now called spending.
- A message that carries a spend "surviving" markets now says the money "lasts in" that share of markets, or names the confidence, in both English and Spanish.
- Each Spanish string whose English changes is updated in the same change, so no page shows English words in a Spanish page or the reverse.
- Shared links, the hand-off from the Optimizer to the Scenario Runner and the Gordon conversation's internal names still work, because no field name, link format or feature id changes.
- The Model Info page keeps its own wording, which follows the published Strategy Lab data, so "retirement" can still appear there.
- If a reworded label is wider than its field, the layout baselines change; a change to them is reviewed before it is accepted.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The product name MUST read "Financial Freedom Planner" in the page title and the home page heading on every page that shows it, in English and Spanish, and in the README title.
- **FR-002**: The Spending Optimizer page MUST read "Spending Optimizer" in its title and heading, and user-facing references to "the Optimal page" MUST read "the Spending Optimizer". "The Optimizer" MUST remain as the short form.
- **FR-003**: The Scenario Runner MUST keep its name.
- **FR-004**: The home page MUST show the heading "See where you really stand." and the introduction paragraph from the owner's summary, with the question "how much can I spend each month, and for how long?" until #163 merges.
- **FR-005**: The two home page tile descriptions MUST follow the rules for spending, confidence and life phases below.
- **FR-006**: The amount a person plans to spend each month MUST be labeled "Monthly Spending" on the Scenario Runner's main form, the field MUST read "Monthly spending" where the form names it in its own text, and its non-negative message MUST read "Spending must be non-negative.".
- **FR-007**: Where a sentence describes the planned amount (the desired or planned withdrawal), it MUST say "planned spending". Sentences naming the Monthly Withdrawal in the hand-off, the optimized result, the teaser and the Social Security optimizer intro MUST say "Monthly Spending" or "the spending".
- **FR-008**: The year tables, their notes, the trace and the money summary MUST keep their existing withdrawal wording, including "Withdrawal", "Total withdrawals", "Tax Deferred withdrawal" and "Withdrawal order".
- **FR-009**: The term "survival" MUST be replaced by "confidence" in every visitor-facing label, message and sentence on the Spending Optimizer and the Scenario Runner, in English and Spanish, including the range labels, the range messages, the card's "at {max}% confidence", the optimize-mix hint, the basis explanation and the summary's rate line.
- **FR-010**: Each sentence that says a spend "survives" simulated markets MUST say the money "lasts in" that share of markets, or name the confidence, in English and Spanish.
- **FR-011**: The summary's failure sentence MUST read "In {failed} of {total} simulated markets the money did not last {years} years.", and the all-survived sentence MUST read "The money lasted in every simulated market!".
- **FR-012**: "Graduated Withdrawals" MUST read "Life Phases" on both pages' tabs, "Life phases" as each tab's heading, "Add a phase" on the add button, and "Phase {n}" for each row title, in English and Spanish.
- **FR-013**: Life phase messages MUST read as in the owner's summary: "At most {max} life phases.", "Each year can start only one life phase.", "Life Phases is a Plus feature." and "Life phase {n}" for each row's field label. The rows' behaviour MUST NOT change.
- **FR-014**: The Spending Optimizer's introduction MUST describe balances as "as of your plan start date", its Social Security note MUST say the benefit is "collected in total over your plan", and the summary's two "lower" tips MUST end "or working longer".
- **FR-015**: "Full retirement age" and "outside retirement accounts" MUST keep their wording.
- **FR-016**: The gordon.* keys, the gordon-script.js engine, the Model Info wording (info.* and lab.* keys), internal names, CSS classes, i18n key names, file names, URLs, request fields and feature ids MUST NOT change. The shared story sentences that Gordon reads MUST change with the rest, as intended.
- **FR-017**: Every English string changed under these rules MUST have its Spanish counterpart changed in the same change in the Spanish translation file, and the review sheet MUST be regenerated, so the i18n test passes.
- **FR-018**: The README title and purpose paragraph, the issue templates' configuration and feature-request form, and the project's guidance (CLAUDE.md) where it names the pages and labels MUST use the new names.
- **FR-019**: No calculation, input, default, request or response figure MUST change. Seeded engine runs and the Optimal page's default result MUST be identical before and after the change.
- **FR-020**: Any existing test that pins a renamed string MUST be updated to the new string, and no test MUST be removed or weakened to pass.
- **FR-021**: Browser layout baselines MUST be rewritten only when a changed label moves or resizes an input, label or tab, and each change to them MUST be reviewed before it is accepted.

### Key Entities

None. This change alters wording only.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A search of every visitor-facing page in English and Spanish, excluding Model Info and the two unchanged phrases, finds none of "Retirement Portfolio Explorer", "Monte Carlo Portfolio Optimizer", "Graduated Withdrawals" or "survival" (case-insensitive).
- **SC-002**: The year tables' withdrawal wording is unchanged: a search of the year table's labels finds the same wording as before the change.
- **SC-003**: For the defaults and for a set of at least three seeded scenarios, every figure the Scenario Runner and the Spending Optimizer report is identical before and after the change, including the Optimal page's default result.
- **SC-004**: The full test suite (.NET tests, Node tests and browser tests) passes after the change, with only the renamed strings updated in the tests.
- **SC-005**: The i18n test passes: every English string changed has its Spanish counterpart, and the review sheet is up to date.
- **SC-006**: The home page's heading and introduction are present in English and Spanish, and their text matches the owner's wording exactly (checked by the browser test that reads the page's text).

## Assumptions

- The owner's Spanish terms are final for this change; the owner may correct them later on the Translations page.
- #163 (the stop-work date solver) has not merged, so the home page question uses the "for how long?" wording. Changing it to the "how long I truly need to work" wording is a later wording change once #163 merges.
- "Balances as of" and "Plan through age" are separate issues and are not changed here.
- Gordon's own keys stay as they are until #122. The shared story sentences that Gordon reads change for him as well, as the owner intended.
- Model Info keeps its wording; its text follows the published Strategy Lab data.
- A name change to a page title does not change its file name or URL (`splash.html`, `index.html`, `optimal.html`, `model-info.html`).
- Where a label's new length moves a layout, the browser baselines are updated and reviewed, as the project's test rules require.
