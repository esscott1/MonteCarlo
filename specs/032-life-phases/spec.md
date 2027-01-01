# Feature Specification: Life Phases - named phases for every tier, and dated spending changes (Plus)

**Issue**: #167 (https://github.com/esscott1/MonteCarlo/issues/167)

**Feature Branch**: `feature/167-life-phases`

**Created**: 2026-12-31

**Status**: Approved by the owner 2026-12-31

**Input**: The owner's confirmed summary of 2026-12-31, as simplified by the owner the same day. Where this differs from the issue's text, this spec rules.
- **Need.** Single dated events (a mortgage paid off, Medicare replacing private health insurance) change one bill for good. Today's Life Phases tab offers up to five unnamed changes, for Plus only, entered differently on the two pages. A person can't see their life in it.
- **Phases are names.** Working years, Go-go years, Slow-go years (from 75) and Later-life care (from 85) show where a person is in their life. They never change spending. Every tier, both pages.
- **Events change spending.** Mortgage paid off, Medicare starts, and Other: each a date and a dollar amount the visitor enters, with a box saying whether the amount is in today's or future dollars. Plus, both pages.
- **Saved inputs.** Save inputs and Upload inputs (#174) carry the phase ages and the events on both pages.
- A plan with no events gives exactly today's results.

## Clarifications

### Session 2026-12-31

- Q: How should the model treat a mortgage payment before it's paid off, when Monthly Spending includes it and rises with inflation? → A: No special treatment (the owner's review below replaces the first answer, which held it flat before payoff).
- Q: What should happen to inputs files and shared links made before this feature that contain the old changes? → A: Don't worry about older ones; the app has no outside users yet. Their old changes are not converted.
- Q: Which phase applies while someone is still working past the age a later phase begins? → A: Age wins: Slow-go years and Later-life care start at their ages even if the person is still working.

### Owner's review 2026-12-31

- Phases are only names and must not imply spending changes. The phase amounts and percents in the issue's section 2 are dropped.
- Monthly Spending includes the mortgage, and the mortgage isn't separate or special. From the payoff date the person no longer pays principal and interest, so they enter that as a change, for example -500 in future dollars. Property tax and insurance continue.
- Every spending change has a box telling the app whether its amount is in today's dollars or future dollars.
- The app estimates Medicare's cost, so the visitor enters only the health insurance premium they stop paying. The estimate is the standard Part B premium, a typical drug plan and a typical supplement. The surcharge for higher incomes stays out of it, because the app already adds it in each simulated year.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Add the events that change one bill (Priority: P1)

A Plus visitor to the Scenario Runner adds an event from a menu: a mortgage paid off, Medicare starting, or one of their own. They enter its date, the dollars it changes, and whether those are today's or future dollars. Spending changes by that amount from the date to the end of the plan.

**Why this priority**: Events are the only thing on the tab that changes the plan.

**Independent Test**: Add one event of each kind, run, and check the planned spending of each event's first year and the years before and after.

**Acceptance Scenarios**:

1. **Given** a Monthly Spending of 9,000, **When** the visitor adds Mortgage paid off on 5/1/2036 with a monthly change of -500, **Then** In future dollars is already ticked, and exactly 500 a month comes off that year's spending from 5/1/2036 to the end of the plan.
2. **Given** that event, **When** the plan runs, **Then** spending before 5/1/2036 is the same as without the event, and the 500 never rises with inflation.
3. **Given** a visitor under 65 on the Balances as of date, **When** they add Medicare starts, **Then** its date is the first day of their 65th-birthday month and can't be edited, and Expected Medicare costs is pre-filled with the app's estimate (Part B, a typical drug plan and a typical supplement, doubled when married filing jointly). The estimate's total shows as a link, and hovering over it shows the three amounts.
4. **Given** a premium that ends of 1,400 and expected Medicare costs of 432, **When** the visitor reads the event, **Then** it shows a net change of -968 a month, which is what the plan uses; **Given** a premium of 100 instead, **Then** it shows +332.
5. **Given** an Other event of +500 a month from a date, **When** In future dollars is unticked, **Then** the 500 is today's dollars and rises with inflation like spending; **When** it is ticked, **Then** exactly 500 a month is added from the date and never rises.
6. **Given** an event dated inside a year, **When** the plan runs, **Then** that year has the change for only the days left in it.
7. **Given** no event, **When** the visitor runs or optimizes, **Then** the result is exactly what it was before this feature for the same markets.

---

### User Story 2 - Find the most I can spend, given those events (Priority: P1)

A Plus visitor adds the same events on the Spending Optimizer and presses Find optimal. The Optimizer finds the most they can spend at the start, with every event at exactly the dollars entered.

**Why this priority**: The app's goal is the spend that lasts, and a bill that ends raises it.

**Independent Test**: Optimize with two events, hand the result to the Scenario Runner, and check each year's planned spending and the confidence reached.

**Acceptance Scenarios**:

1. **Given** events on the Spending Optimizer, **When** it tries different starting spends, **Then** every event keeps its exact dollars.
2. **Given** the same inputs with and without a mortgage that ends, **When** both are optimized on the same markets, **Then** the starting spend with the event is the same or higher.
3. **Given** a result, **When** the visitor presses Run in Scenario Runner, **Then** the events and the phase ages arrive as entered.
4. **Given** events on the Scenario Runner, **When** the visitor presses Optimize, **Then** only the Monthly Spending changes; every event keeps its dollars.

---

### User Story 3 - See the phases of my life (Priority: P2)

Any visitor to either page opens Life Phases and sees the named phases of their own life, each with its dates and ages.

**Why this priority**: It lets people place their plan in their life and is free to every visitor, but it changes no result.

**Independent Test**: Enter different birthdates, jobs and plan lengths, and check which phases show, with which dates and ages.

**Acceptance Scenarios**:

1. **Given** a visitor born 7/7/1969, balances as of 3/15/2027, a last day of work of 6/30/2031 and a plan through age 95, **When** they open the tab, **Then** it shows Working years to 6/30/2031, Go-go years from 1/1/2032, Slow-go years from 1/1/2045 (age 75) and Later-life care from 1/1/2055 (age 85).
2. **Given** no job entered, **When** they open the tab, **Then** there is no Working years phase and Go-go years starts on the Balances as of date.
3. **Given** a person aged 78 on the Balances as of date, **When** they open the tab, **Then** only Slow-go years and Later-life care show.
4. **Given** any phases, **When** the visitor changes the age a phase starts, **Then** its dates change and no result does.
5. **Given** a Free visitor, **When** they open the tab, **Then** the phases are open to them, and the Events section carries the Plus badge and is locked.

---

### User Story 4 - Save and upload a plan with its phases and events (Priority: P2)

A visitor saves their inputs on either page and later uploads the file. The phase ages and every event come back as they were.

**Why this priority**: Saving is how visitors keep a plan; an input that isn't in the file is lost without warning.

**Independent Test**: On each page, edit both ages and add every kind of event, save, reload, upload, and compare all inputs.

**Acceptance Scenarios**:

1. **Given** edited ages and one event of each kind, **When** the visitor saves, clears the page and uploads the file, **Then** every value is back, each event's In future dollars box included.
2. **Given** a file saved on one page, **When** it is uploaded on the other, **Then** the ages and events are filled there too.
3. **Given** a file with events, **When** a Free visitor uploads it, **Then** the ages are filled, the events are left out, and the page names them among what it couldn't fill.
4. **Given** an upload, **When** the visitor presses Undo, **Then** the ages and events from before the upload are back.
5. **Given** a file saved before this feature with changes in it, **When** a visitor uploads it, **Then** everything else is filled, the old changes are left out, and the page's note says so.

---

### User Story 5 - Read the events in the results, and share them (Priority: P3)

The results list each event, and Share scenario carries them.

**Why this priority**: It explains and passes on what stories 1 and 2 produce.

**Independent Test**: Optimize and run with events, read both results, share the run and open the link.

**Acceptance Scenarios**:

1. **Given** a result with events on either page, **When** the visitor reads the Optimizer's card or the Scenario Runner's More detail, **Then** it lists each event: name, date, age then, monthly change, and whether it is in today's or future dollars.
2. **Given** a shared link to a run with events, **When** a Plus visitor opens it, **Then** it runs the same plan.

### Edge Cases

- **Working past a phase age.** The age wins. Someone who works until 77 goes from Working years to Slow-go years at 75, with no Go-go years. Someone who starts the plan at 78 and still works has no Working years phase.
- **A phase outside the plan** isn't shown. Its age is kept, and it comes back if the dates change again.
- **A birthday on January 1.** That January 1 is the first on which the person has that age.
- **Between the last day of work and the following January 1**, no new phase has started, and the rows say so by their dates.
- **Spending below zero.** When events take a year's spending below 0, that year spends 0, and the page says so.
- **An event before the plan starts or after it ends** is flagged, and the run doesn't start.
- **Dates change after events are added.** The Medicare date follows the birthdate. If the household is no longer under 65 on the Balances as of date, the event is flagged for removal.
- **Filing status changes.** Expected Medicare costs follows it while the visitor hasn't edited it.
- **A visitor loses Plus.** Their events are cleared and their phase ages stay.
- **Gordon.** His existing actions keep working.

## Requirements *(mandatory)*

### Functional Requirements

**Phases**

- **FR-001**: Both pages MUST show up to four named phases to every tier: Working years (from the Balances as of date to the last day of work, or until a later phase's age is reached), Go-go years (from the first January 1 after the last day of work, or the Balances as of date when there is no job), Slow-go years (from the first January 1 on which the person is 75) and Later-life care (from the first January 1 on which the person is 85, to the end of the plan).
- **FR-002**: Phases MUST be names only. They MUST NOT hold an amount or a percent, or change any result.
- **FR-003**: The ages 75 and 85 MUST be editable whole numbers, the second above the first, and an age the visitor enters must fall inside the plan; an age that breaks this is flagged, but doesn't stop a run, because phases change no result. An age outside the plan only because of the person's dates (75 for someone starting at 78) is not an error. The Go-go start MUST follow the last day of work and not be editable on this tab.
- **FR-004**: Slow-go years and Later-life care MUST start at their ages even while the person is still working.
- **FR-005**: Only phases that occur in the plan MUST be shown, each with its dates and the ages it covers, updated whenever the birthdate, Balances as of date, last day of work or plan-through age changes.

**Events**

- **FR-006**: Both pages MUST let a Plus visitor add, edit and remove up to 7 events from a menu of Mortgage paid off, Medicare starts and Other. Each applies from its date to the end of the plan, and its first calendar year is prorated by the days left in it.
- **FR-007**: Every event MUST have an **In future dollars** box, with a short explanation beside it. Unticked, the change is in today's dollars and rises with inflation like spending. Ticked, exactly the dollars entered are added to or taken off each month's spending from the event's date, and they never rise. Either way, spending before the event's date doesn't change.
- **FR-008**: Mortgage paid off MUST take a date and a monthly change, the same fields as Other with the name filled in, with the hint "Enter the principal and interest you'll stop paying, as a minus amount. Property tax and insurance continue." In future dollars is ticked by default. Nothing else about it is special.
- **FR-009**: Medicare starts MUST be offered once, only when the household is under 65 on the Balances as of date, with its date set to the first day of the 65th-birthday month and not editable. It MUST take Premium that ends, with the hint "Enter it only if your Monthly Spending includes it", and Expected Medicare costs, show the net change (costs less premium, which can be an increase) and apply it. One In future dollars box covers both amounts, unticked by default.
- **FR-010**: Expected Medicare costs MUST be pre-filled with an estimate for the tax tables' year: the standard Part B premium, a typical Part D drug plan and a typical supplement plan, rounded to whole dollars and doubled when married filing jointly. As soon as the event is added, the estimate's total MUST show as a link beside the field, which stays editable. Hovering over the link, focusing it or tapping it MUST show the three amounts and how they add up. Those details MUST say that it is an estimate, that supplement prices vary by state, age and plan, and that the app adds Medicare's surcharge for higher incomes by itself, so it must not be included. The three figures MUST be kept with the Medicare surcharge figures, each with its source, so all are updated together.
- **FR-011**: Other MUST take a name, a date and a monthly change (plus or minus). In future dollars is unticked by default.
- **FR-012**: The app MUST treat every event the same way in the plan, whatever its kind: a dated monthly change, in today's or future dollars.
- **FR-013**: The page MUST state that Medicare costs in today's dollars are inflated at the app's general rate and have often risen faster.

**The model**

- **FR-014**: A year's planned spending MUST be the Monthly Spending plus every event in force, and never below 0.
- **FR-015**: When the Spending Optimizer or the Scenario Runner's Optimize tries a starting spend, every event MUST keep its exact dollars. This replaces today's scaling of changes by the Scenario Runner's Optimize.
- **FR-016**: With no event, every result MUST be identical to today's, including repeatable test runs, the Optimizer's default result and the Strategy Lab's measurements.
- **FR-017**: Everything else that runs the plan (Optimize Social Security and the stop-work date solver) MUST use the same events.

**Access and limits**

- **FR-018**: Phases MUST need no paid feature. Events MUST need the feature that covers today's changes (`graduated-withdrawals`), so tier settings don't change. The server MUST refuse a Free visitor's request with an event, naming it, and MUST check every rule on events that the page checks.
- **FR-019**: The Plus badge MUST move from the tab to the Events section.

**Saved inputs**

- **FR-020**: Save inputs MUST write, on each page, both phase ages and every event with all its fields. Upload inputs MUST bring them back on either page, and Undo MUST restore what was there before.
- **FR-021**: The file MUST get a new version. Files of the earlier version MUST still open, but any old changes in them are left out, with a note that says so.
- **FR-022**: For a visitor without Plus, an upload MUST fill the ages, leave out the events and name them in its note.

**Results, hand-off and links**

- **FR-023**: The Optimizer's card and the Scenario Runner's More detail MUST list each event (name, date, age then, monthly change, today's or future dollars); with no event both stay as today. The year tables get no new column.
- **FR-024**: Run in Scenario Runner and shared links MUST carry the phase ages and the events as entered. Older links still open, with any old changes left out.

**Wording**

- **FR-025**: Every new text MUST be in English and Spanish. Starting Spanish: Working years "Años de trabajo"; Go-go years "Años activos"; Slow-go years "Años tranquilos"; Later-life care "Cuidados en la vejez"; Events "Eventos".

### Key Entities

- **Life phase**: a named part of the plan with a start, an end and the ages it covers. It carries no money.
- **Event**: a dated, lasting change in monthly spending: its kind, name, date, monthly change, and whether it is in today's or future dollars. Medicare also has the premium that ends and the expected costs.
- **Saved inputs file**: a visitor's own copy of their inputs, now with phase ages and events, in a new version.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With no event, 100% of the repeatable comparison runs give results identical to those before the feature, whatever the phase ages.
- **SC-002**: For the mortgage and Medicare examples in story 1, every year's planned spending matches a hand calculation to the cent, including the events' first years.
- **SC-003**: Both ages and every event input come back unchanged after a save and an upload, on both pages.
- **SC-004**: A plan handed from the Spending Optimizer to the Scenario Runner has the same starting spend, to the nearest whole dollar a month, and the same events.
- **SC-005**: A search with events takes no more than 1.25 times as long as the same search without them, when both reach the same decisions about annuities.
- **SC-006**: Every new text appears in both languages, and no text on the tab is left in the other language after switching.

## Assumptions

- #163 (stop-work solver), #164 (wording), #165 (Balances as of), #166 (Plan through age) and #174 (saved inputs) have shipped; this feature builds on them.
- Someone who expects to spend less, or more, in a later phase adds an Other event for it.
- A plan may have several Mortgage paid off events (a second home) but only one Medicare event.
- Married couples are two people of the same age, as elsewhere in the app, so one Medicare event covers both.
- The Medicare surcharge for higher incomes stays a separate cost the model adds on its own.
- The app has no outside users yet, so old changes in earlier files, links and hand-offs are not converted. This replaces section 7 of the issue.
- Out of scope: a timeline graphic (wanted later; the rows are laid out so one can sit above them), Gordon's text and new actions (#122), a health-care cost model, and an end date for an event (a cost that stops is entered as a reduction).
- #180 (age beside the Social Security start) is being built at the same time on the same page; the two don't depend on each other.
