# Feature Specification: Life Phases - four named phases for every tier, and dated events (Plus)

**Issue**: #167 (https://github.com/esscott1/MonteCarlo/issues/167)

**Feature Branch**: `feature/167-life-phases`

**Created**: 2026-12-31

**Status**: Draft

**Input**: The owner's confirmed summary of 2026-12-31.
- **Need.** Spending changes over a life, and single dated events (a mortgage paid off, Medicare replacing private health insurance) change one bill for good. Today's Life Phases tab offers up to five unnamed changes, for Plus only, entered differently on the two pages. A person can't see their life in it.
- **Phases, every tier, both pages.** Working years, Go-go years, Slow-go years (from 75) and Later-life care (from 85): amounts in dollars on the Scenario Runner, percents of the starting spend on the Spending Optimizer.
- **Events, Plus, both pages, always in dollars.** Mortgage paid off, Medicare starts, and Other, each from its date to the end of the plan.
- **Results** list the plan by phase and event. A plan with nothing changed gives exactly today's results.
- **Saved inputs.** Save inputs and Upload inputs (#174), which arrived after the issue was written, carry phases and events on both pages.

## Clarifications

### Session 2026-12-31

- Q: How should the model treat a mortgage payment before it's paid off, when Monthly Spending includes it and rises with inflation? → A: Hold it flat: the payment stays at its exact dollars from the plan's start while the rest of spending rises, and all of it leaves at payoff. An Other event with a minus amount and Fixed dollars works the same way.
- Q: What should happen to inputs files and shared links made before this feature that contain the old changes? → A: Don't worry about older ones; the app has no outside users yet. Their old changes are not converted.
- Q: Which phase applies while someone is still working past the age a later phase begins? → A: Age wins: Slow-go years and Later-life care start at their ages even if the person is still working.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See my life in the plan, and spend differently in each phase (Priority: P1)

Any visitor to the Scenario Runner opens Life Phases and sees the phases of their own life, each with its dates and the ages it covers, already filled with their Monthly Spending. They lower the Slow-go years and press Run. Spending in every simulated market follows the phases.

**Why this priority**: This is the feature's core, and it's free to every visitor.

**Independent Test**: As a Free visitor, edit one phase, run, and check each year's planned spending against the phases.

**Acceptance Scenarios**:

1. **Given** a visitor born 7/7/1969, balances as of 3/15/2027, a last day of work of 6/30/2031 and a plan through age 95, **When** they open the tab, **Then** it shows Working years to 6/30/2031, Go-go years from 1/1/2032, Slow-go years from 1/1/2045 (age 75) and Later-life care from 1/1/2055 (age 85).
2. **Given** a Monthly Spending of 9,000 and no phase edited, **When** they change it to 9,500, **Then** every phase shows 9,500 and 100%.
3. **Given** Slow-go edited to 7,650 with a Monthly Spending of 9,000, **When** they read the row, **Then** it shows 85%; **When** the Monthly Spending changes to 9,500, **Then** Slow-go stays at 7,650 and its percent follows.
4. **Given** no job entered, **When** they open the tab, **Then** there is no Working years phase and Go-go years starts on the Balances as of date.
5. **Given** a person aged 78 on the Balances as of date, **When** they open the tab, **Then** only Slow-go years and Later-life care show, and Slow-go is the first phase (the Monthly Spending).
6. **Given** no phase edited and no event, **When** they run or optimize, **Then** the result is exactly what it was before this feature for the same markets.

---

### User Story 2 - Find the most I can spend, given how my spending will change (Priority: P1)

Any visitor to the Spending Optimizer sees the same phases, each later one a percent of the starting spend, 100% by default. They set percents and press Find optimal. The Optimizer finds the most they can spend at the start with those percents, and each phase shows its monthly amount.

**Why this priority**: The app's goal is the spend that lasts; it has to respect how spending changes.

**Independent Test**: Optimize with Slow-go at 85%, hand the result to the Scenario Runner, and check the amounts and the confidence reached.

**Acceptance Scenarios**:

1. **Given** Slow-go at 85% and Later-life care at 90%, **When** the Optimizer finds a starting spend S, **Then** the plan is S, then 85% of S in Slow-go and 90% of S in Later-life care.
2. **Given** a result, **When** the visitor reads the tab and the card, **Then** each phase shows its monthly amount.
3. **Given** a Free visitor with edited percents, **When** they press Find optimal, **Then** the search uses them and the Free answer is shown in its usual form.

---

### User Story 3 - Add the events that change one bill (Priority: P2)

A Plus visitor adds events from a menu on either page: a mortgage paid off, Medicare starting, or one of their own. Each changes monthly spending from its date to the end of the plan, on top of the phase in force.

**Why this priority**: Events make the plan accurate, but phases already give value without them.

**Independent Test**: Add one event of each kind, run, and check the planned spending of each event's first year and the years after.

**Acceptance Scenarios**:

1. **Given** the plan in story 1, **When** the visitor adds Mortgage paid off on 5/1/2036 with a payment of 2,100, **Then** Fixed dollars is already ticked, and the payment leaves the plan's spending from 5/1/2036.
2. **Given** a visitor under 65 on the Balances as of date, **When** they add Medicare starts, **Then** its date is the first day of their 65th-birthday month (7/1/2034 in the example) and can't be edited, and Expected Medicare costs is pre-filled with the standard Part B premium (202.90 a month for 2026, doubled when married filing jointly).
3. **Given** a premium that ends of 1,400 and expected Medicare costs of 520, **When** the visitor reads the event, **Then** it shows a net change of -880 a month, which is what the plan uses.
4. **Given** the Other event, **When** the visitor adds it, **Then** they can give it a name, a date, a monthly amount (plus or minus) and Fixed dollars, unticked.
5. **Given** an event dated inside a year, **When** the plan runs, **Then** that year has the event for only the days left in it.
6. **Given** events on the Spending Optimizer, **When** it tries different starting spends, **Then** phases move with the spend and every event keeps its exact dollars.
7. **Given** a Free visitor, **When** they open the tab, **Then** phases are open to them, the Events section carries the Plus badge and is locked, and a request with an event is refused.

---

### User Story 4 - Save and upload a plan with its phases and events (Priority: P2)

A visitor saves their inputs on either page and later uploads the file. Every phase setting and event comes back as it was.

**Why this priority**: Saving is how visitors keep a plan; an input that isn't in the file is lost without warning.

**Independent Test**: On each page, edit every phase and add every kind of event, save, reload, upload, and compare all inputs.

**Acceptance Scenarios**:

1. **Given** edited phases, edited ages and one event of each kind, **When** the visitor saves, clears the page and uploads the file, **Then** every value is back, and phases that were following the Monthly Spending still follow it.
2. **Given** a file with events, **When** a Free visitor uploads it, **Then** the phases are filled, the events are left out, and the page names them among what it couldn't fill, as it does for other Plus inputs.
3. **Given** an upload, **When** the visitor presses Undo, **Then** the phases and events from before the upload are back.
4. **Given** a file saved before this feature with changes in it, **When** a visitor uploads it, **Then** everything else is filled, the old changes are left out, and the page's note says so.

---

### User Story 5 - Read the plan in the results, and take it along (Priority: P3)

The results say the whole plan: each phase with its ages and monthly amount, each event with its date and monthly change. Run in Scenario Runner and Share scenario carry it.

**Why this priority**: It explains and passes on what stories 1 to 3 produce.

**Independent Test**: Optimize with phases and events, press Run in Scenario Runner, share the run, open the link, and compare each step's plan.

**Acceptance Scenarios**:

1. **Given** a result on the Spending Optimizer with a phase changed or an event, **When** the card shows, **Then** it lists each phase (name, ages, monthly amount) and each event (name, date, monthly change).
2. **Given** a run with a phase changed or an event, **When** the visitor opens More detail, **Then** it lists the same.
3. **Given** that result, **When** the visitor presses Run in Scenario Runner, **Then** the phases arrive as dollar amounts, and the ages and events as entered.
4. **Given** a shared link to a run with phases and events, **When** a Plus visitor opens it, **Then** it runs the same plan.
5. **Given** phases and events on the Scenario Runner, **When** the visitor presses Optimize, **Then** the Monthly Spending and the phases are scaled by one factor and the events keep their dollars.

### Edge Cases

- **A phase outside the plan.** A phase that starts after the plan's last year, or that a later phase has already replaced by the plan's start, isn't shown. Its setting is kept, and comes back if the dates change again.
- **Working past a phase age.** The age wins. Someone who works until 77 goes from Working years to Slow-go years at 75, with no Go-go years; their pay carries on to the last day of work. Someone who starts the plan at 78 and still works has no Working years phase.
- **The job's start date is after the plan starts.** Working years still starts on the Balances as of date.
- **A birthday on January 1.** That January 1 is the first on which the person has that age.
- **Spending below zero.** When events take a year's spending below 0, that year spends 0, and the page says so.
- **An event before the plan starts or after it ends** is flagged, and the run doesn't start.
- **Dates change after events are added.** The Medicare date follows the birthdate. If the household is no longer under 65 on the Balances as of date, the event is flagged for removal.
- **Filing status changes.** Expected Medicare costs follows it while the visitor hasn't edited it.
- **A visitor loses Plus.** Their events are cleared and their phases stay.
- **A phase amount of 0** is allowed. With a Monthly Spending of 0, no percent is shown.
- **Gordon.** His existing actions keep working: changing the Monthly Spending moves the phases that follow it.

## Requirements *(mandatory)*

### Functional Requirements

**Phases**

- **FR-001**: Both pages MUST offer up to four phases, in this order, to every tier: Working years (from the Balances as of date to the last day of work, or until a later phase's age is reached), Go-go years (from the first January 1 after the last day of work, or the Balances as of date when there is no job), Slow-go years (from the first January 1 on which the person is 75) and Later-life care (from the first January 1 on which the person is 85, to the end of the plan). Each phase lasts until the next one starts.
- **FR-002**: The ages 75 and 85 MUST be editable whole numbers, the second above the first, and an age the visitor enters must fall inside the plan; an age that breaks this is flagged and stops the run. An age that falls outside the plan only because of the person's dates (75 for someone starting at 78) is not an error: its phase is handled by FR-003. The Go-go start MUST follow the last day of work and not be editable on this tab.
- **FR-003**: Only phases that occur in the plan MUST be shown, each with its start and end dates and the ages it covers, updated whenever the birthdate, Balances as of date, last day of work or plan-through age changes.
- **FR-004**: Slow-go years and Later-life care MUST start at their ages even while the person is still working. When work ends after Slow-go years has started, there is no Go-go years phase.
- **FR-005**: Spending between the last day of work and the following January 1 MUST stay at the amount of the phase then in force (normally Working years).
- **FR-006**: On the Scenario Runner, each phase MUST have a monthly amount in today's dollars with its percent of the Monthly Spending beside it. The first phase shown is the Monthly Spending. Later phases follow the Monthly Spending until edited, then keep their own amount.
- **FR-007**: On the Spending Optimizer, each phase after the first MUST be a percent of the starting spend, 100% by default, from 0 to 1,000. After a result, each phase MUST show its monthly amount.

**Events**

- **FR-008**: Both pages MUST let a Plus visitor add, edit and remove up to 7 events from a menu of Mortgage paid off, Medicare starts and Other. Each applies from its date to the end of the plan, and its first calendar year is prorated by the days left in it.
- **FR-009**: Mortgage paid off MUST take a date and the monthly payment that ends, with Fixed dollars ticked by default.
- **FR-010**: Medicare starts MUST be offered once, only when the household is under 65 on the Balances as of date, with its date set to the first day of the 65th-birthday month and not editable. It MUST take Premium that ends and Expected Medicare costs, show the net change (costs less premium) and apply it in today's dollars.
- **FR-011**: Expected Medicare costs MUST be pre-filled with the standard Part B premium for the tax tables' year, doubled when married filing jointly, and be editable, with the hint "Add what you expect to pay for a drug plan and a supplement." The premium MUST be kept with the Medicare surcharge figures so both are updated together.
- **FR-012**: Other MUST take a name, a date, a monthly amount (plus or minus) and Fixed dollars, unticked by default.
- **FR-013**: An event without Fixed dollars MUST be in today's dollars and rise with inflation like spending. A Fixed dollars amount MUST never rise.
- **FR-014**: A fixed-dollar bill that ends (a mortgage, or an Other event with a minus amount) is part of the spending entered. It MUST be held at its exact dollars from the start of the plan, while the rest of spending rises with inflation, and leave spending entirely on its date, so that no part of it remains afterwards.
- **FR-015**: The page MUST state that Medicare costs are inflated at the app's general rate and have often risen faster.

**The model**

- **FR-016**: A year's planned spending MUST be the phase's spending plus every event in force, and never below 0. Phases and events MUST work together in one plan.
- **FR-017**: When the Spending Optimizer tries a starting spend, phases MUST move with it by their percents, and events MUST keep their exact dollars.
- **FR-018**: The Scenario Runner's Optimize MUST scale the Monthly Spending and the phases by one factor and leave events at their exact dollars.
- **FR-019**: With no phase changed and no event, every result MUST be identical to today's, including repeatable test runs, the Optimizer's default result and the Strategy Lab's measurements.
- **FR-020**: Everything else that runs the plan (Optimize Social Security and the stop-work date solver) MUST use the same phases and events, with the Go-go start following each last day of work the solver tries.

**Access and limits**

- **FR-021**: Phases MUST need no paid feature. Events MUST need the feature that covers today's changes (`graduated-withdrawals`), so tier settings don't change. The server MUST refuse a Free visitor's request with an event, naming it, and accept one with only phases.
- **FR-022**: The Plus badge MUST move from the tab to the Events section.
- **FR-023**: A plan MUST hold at most 10 changes: 3 phase changes and 7 events. The server MUST check every rule the page checks.

**Saved inputs**

- **FR-024**: Save inputs MUST write, on each page, every phase's own amount or percent, which phases still follow the Monthly Spending, both ages, and every event with all its fields. Upload inputs MUST bring them all back, and Undo MUST restore what was there before.
- **FR-025**: The file MUST get a new version. Files of the earlier version MUST still open, but any old changes in them are left out, with a note that says so. They are not converted.
- **FR-026**: For a visitor without Plus, an upload MUST fill the phases, leave out the events and name them in its note.

**Results, hand-off and links**

- **FR-027**: The Optimizer's card and the Scenario Runner's More detail MUST list each phase (name, ages, monthly amount) and each event (name, date, monthly change) when a phase is changed or there is an event; otherwise both stay as today. The year tables get no new column.
- **FR-028**: Run in Scenario Runner MUST carry the phases as dollar amounts, and the ages and events as entered.
- **FR-029**: Shared links MUST carry phases, ages and events. Older links still open, with any old changes left out as in FR-025.

**Wording**

- **FR-030**: Every new text MUST be in English and Spanish. Starting Spanish: Working years "Años de trabajo"; Go-go years "Años activos"; Slow-go years "Años tranquilos"; Later-life care "Cuidados en la vejez"; Events "Eventos".

### Key Entities

- **Life phase**: a named part of the plan with a start, an end, the ages it covers, and its spending: an amount (Scenario Runner) or a percent of the starting spend (Spending Optimizer), either following the default or edited.
- **Event**: a dated, lasting change in monthly spending: its kind, name, date, monthly change and whether it is in fixed dollars. Medicare also has the premium that ends and the expected costs.
- **Saved inputs file**: a visitor's own copy of their inputs, now with phases and events, in a new version.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With nothing edited on the tab, 100% of the repeatable comparison runs give results identical to those before the feature.
- **SC-002**: For the worked example in stories 1 and 3, every year's planned spending matches a hand calculation to the cent, including the events' first years.
- **SC-003**: Every phase and event input on both pages comes back unchanged after a save and an upload.
- **SC-004**: A Free visitor can change a phase and get a result on both pages without meeting a paid feature.
- **SC-005**: A plan handed from the Spending Optimizer to the Scenario Runner has the same spending in every phase, to the nearest whole dollar a month, and the same events.
- **SC-006**: A search with phases and events takes no more than 1.25 times as long as the same search without them, when both reach the same decisions about annuities.
- **SC-007**: Every new text appears in both languages, and no text on the tab is left in the other language after switching.

## Assumptions

- #163 (stop-work solver), #164 (wording), #165 (Balances as of), #166 (Plan through age) and #174 (saved inputs) have shipped; this feature builds on them.
- A plan may have several Mortgage paid off events (a second home) but only one Medicare event.
- Married couples are two people of the same age, as elsewhere in the app, so one Medicare event covers both.
- The Medicare surcharge for higher incomes stays a separate cost the model adds on its own.
- A Free visitor's Optimizer answer stays a range, so each phase's amount is shown as its percent of that range.
- The app has no outside users yet, so old changes in earlier files, links and hand-offs are not converted. This replaces section 7 of the issue.
- Out of scope: a timeline graphic (wanted later; the rows are laid out so one can sit above them), Gordon's text and new actions (#122), a health-care cost model, and an end date for an event (a cost that stops is entered as a drop).
- #180 (age beside the Social Security start) is being built at the same time on the same page; the two don't depend on each other.
