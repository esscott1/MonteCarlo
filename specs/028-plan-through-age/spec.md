# Feature Specification: "Plan through age" in place of "Horizon (years)"

**Issue**: #166 (https://github.com/esscott1/MonteCarlo/issues/166)

**Feature Branch**: `feature/166-plan-through-age`

**Created**: 2026-12-31

**Status**: Draft

**Input**: Issue #166, filed by the owner, and the owner's answers of 2026-12-31 (below).

- **The problem.** "Horizon (years)" asks how many years the money must last. People think in ages ("plan to 95"), and the count goes stale: when the start date moves or the birthdate is corrected, the same 40 years ends at a different age without anyone noticing. Since #165 the default start date moves every month, so this now happens by itself.
- **What changes.** Both pages ask for "Plan through age" instead, 95 by default, and work out the years. A line under it says when the plan ends, at what age, and after how many years.
- **What stays.** The simulation still counts years, and so does everything the pages send and receive.

## Clarifications

### Session 2026-12-31

- Q: What age should the field start at? → A: 95. The example household's default plan goes from 40 years to 38, so its default results move a little.
- Q: What should happen when a shared link made earlier runs past age 110? → A: Nothing special. The owner has not released the app, so no links from earlier builds need care.
- Q: Should Gordon's arithmetic follow the new rule, so his plans always end at the 95 he names? → A: No. Gordon isn't used until the owner's later work on him (#122).
- Q: Is the Spanish right? → A: Yes: "Planificar hasta los (edad)", and "Su plan termina el {date}, cuando tenga {age} años: {years} años en total."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Say the age, not the years (Priority: P1)

Someone opens the Scenario Runner or the Spending Optimizer. Demographics asks "Plan through age" and holds 95. Under it they read "Your plan ends Jan 1, 2065, when you're 95: 38 years." They type 90, the line follows, and the run covers the years to 90.

**Why this priority**: This is the feature.

**Independent Test**: On each page, enter an age, read the line, run, and compare the years simulated with the rule.

**Acceptance Scenarios**:

1. **Given** a birthdate of 7/7/1969 and "Balances as of" 1/1/2027, **When** either page opens, **Then** the field holds 95 and the line reads "Your plan ends Jan 1, 2065, when you're 95: 38 years."
2. **Given** those dates, **When** the visitor enters 90 and runs, **Then** the plan covers 33 years.
3. **Given** a start date of 12/29/2026, **When** the age is 95, **Then** the plan is 38 years and ends 12/29/2064.

---

### User Story 2 - The age holds when a date changes (Priority: P1)

The visitor corrects the birthdate, moves the start date, or comes back in a later month. The age stays as they set it and the years are worked out again.

**Why this priority**: The silent drift is the problem the issue describes.

**Independent Test**: Enter an age, change each date, and check that the age stays while the line and the years sent follow.

**Acceptance Scenarios**:

1. **Given** a birthdate of 7/7/1969 and age 95, **When** the start date changes from 7/1/2027 to 8/1/2027 (57, then 58), **Then** the age stays 95 and the plan goes from 38 years to 37.
2. **Given** age 95, **When** the birthdate changes to 7/7/1959, **Then** the age stays 95 and the plan is ten years shorter.
3. **Given** a change of age, birthdate or start date, **When** the visitor looks at the money-arriving years, the life phases, the job or an annuity, **Then** their limits follow the plan's new end, as they did when the horizon changed.

---

### User Story 3 - A clear message when the age can't work (Priority: P2)

Someone enters an age they'll already have passed when the plan starts, or one that's too high. The field says what is allowed, and a run stops there.

**Why this priority**: The lowest allowed age depends on two other inputs, so the page has to name it.

**Independent Test**: On both pages, enter each kind of wrong age and read the message in English and Spanish.

**Acceptance Scenarios**:

1. **Given** someone who is 57 when the plan starts, **When** they enter 57 or less, **Then** the message reads "Plan through age must be later than your age when the plan starts."
2. **Given** the same person, **When** they enter 111 or 90.5, or empty the field, **Then** the message reads "Plan through age must be a whole number from 58 to 110."
3. **Given** a valid age, **When** a changed birthdate or start date makes the person that old or older at the start, **Then** the age isn't changed, the message shows, and a run stops on the field.

---

### User Story 4 - Plans from elsewhere keep their length (Priority: P2)

A shared link or an Optimizer hand-off still carries years. The page that opens it shows the matching age and runs the same number of years.

**Why this priority**: Sharing and the hand-off are existing features that must keep working.

**Independent Test**: Share a scenario, open the link, and compare the years sent; do the same with Run in Scenario Runner.

**Acceptance Scenarios**:

1. **Given** a link with a 7/7/1969 birthdate, a 1/1/2027 start and 40 years, **When** it is opened, **Then** the field shows 97 and the run covers 40 years.
2. **Given** an Optimizer result planned through 92, **When** the visitor chooses Run in Scenario Runner, **Then** the Scenario Runner shows 92 and runs the same years.

### Edge Cases

- **A birthday on the plan's start date** counts: someone turning 60 that day is 60.
- **Born February 29**: in other years the birthday falls on February 28, as in the app's other date arithmetic.
- **A birthdate or start date that is empty, half typed or out of range**: the line is hidden, the age is left alone, and a run stops on the date's own message. What depends on the plan's length behaves as it did with an empty horizon.
- **Someone 95 or older when the plan starts**: the default 95 can't work, so the message asks for a later age. The page doesn't pick one.
- **One year**: the line says "1 year", not "1 years".
- **A plan longer than 100 years on the Optimizer** (someone under 10 at the start): the highest age allowed there is the one that makes 100 years, and the message names it.
- **A link whose years end past 110**: it opens at that age and the field's message stops the run, like any other age out of range.
- **Gordon** sets a number of years. The field shows the age that gives those years, which for some start dates is 94 although he says 95. Accepted until #122.

## Requirements *(mandatory)*

### Functional Requirements

**The input**

- **FR-001**: On both pages, "Plan through age" MUST replace "Horizon (years)" in the same place on Demographics, for every tier, with a default of 95.
- **FR-002**: The tooltip, on both pages, MUST read: "The age your money must last to. The plan ends on the anniversary of its start date that falls while you're this age."
- **FR-003**: Under the field, both pages MUST show "Your plan ends {date}, when you're {age}: {years} years.", following every change however it is made. It MUST be hidden while the birthdate, the start date or the age isn't valid.

**The rule**

- **FR-004**: The plan's years MUST be the entered age less the person's age in whole years on the plan's start date. The plan ends on the start date's anniversary that many years later.
- **FR-005**: When the birthdate or the start date changes, the entered age MUST stay and the years MUST be worked out again.
- **FR-006**: Everything on the pages that depends on the plan's length MUST use the worked-out years: the last year money can arrive, life-phase years and dates, the job's and annuities' date ranges, and the requests sent.

**Validation**

- **FR-007**: The age MUST be a whole number from one more than the age at the plan's start up to 110. On the Optimizer the plan MUST also stay within 100 years.
- **FR-008**: The messages MUST read "Plan through age must be later than your age when the plan starts." for a whole number that isn't above that age, and "Plan through age must be a whole number from {low} to {high}." for anything else not allowed. A run MUST stop on the field and open its tab.
- **FR-009**: Server errors about the plan's years MUST be shown under the name "Plan through age". The server's checks and message texts MUST NOT change.

**Plans from elsewhere**

- **FR-010**: Shared links and the hand-off MUST keep their formats, carrying years. Opening one MUST set the field to the age on its start date plus its years, so an allowed plan runs exactly the years it carries.
- **FR-011**: Gordon's action that sets a number of years MUST keep working by setting the age that gives those years. His words and arithmetic MUST NOT change here.

**Unchanged and other text**

- **FR-012**: The simulation, the Optimizer's search, and the requests and responses MUST NOT change. The same years MUST give the same results.
- **FR-013**: Results that name years ("lasted all {years} years") MUST stay as they are.
- **FR-014**: Model Info's introduction to the Optimizer page's default inputs MUST say that its plan runs 40 years from 1/1/2027, since the page's default no longer does. Its figures MUST NOT change.
- **FR-015**: Every new or changed text MUST exist in English and Spanish, using the owner's approved Spanish, and the review sheet MUST be regenerated.

**Tests**

- **FR-016**: Tests MUST pin the rule, with start dates before, on and after the birthday in the same year, and a February 29 birthdate.
- **FR-017**: The browser tests' field inventories, coverage guard and layout baselines MUST cover the new field and its line.

### Key Entities

- **Plan through age**: the whole-number age a plan must last to. It is what the visitor sets; it isn't sent or stored in a link.
- **Plan years**: worked out from that age, the birthdate and the start date. It is what is sent, shared and simulated.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On both pages, for every start date tried across a year, the plan ends while the person is the age they entered.
- **SC-002**: Changing a birthdate or start date never changes the entered age.
- **SC-003**: "Horizon (years)" appears nowhere on the two pages, in either language.
- **SC-004**: A plan shared, or sent from the Optimizer, runs the same number of years as the one it came from.
- **SC-005**: For the same number of years and other inputs, seeded results are identical to those before this change.
- **SC-006**: Every new or changed text has its Spanish.

## Assumptions

- Married filing jointly is modeled as two people the same age, so one age serves.
- The balance chart's example, drawn before the first run, keeps its own 30 years: it isn't the visitor's plan.
- The message about the stop-work solver's years ("the plan's horizon") stays: no page shows it.
- #164 and #165, which the issue asked to come first, are merged. #167 also touches life phases and comes after this.
- The issue's tooltip said the plan ends "in the year you reach this age". That is wrong when the start date falls earlier in the year than the birthday (born 7/7/1969, start 1/1/2027: 95 in 2064, plan ends 1/1/2065), so FR-002 words it differently.
