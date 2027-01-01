# Feature Specification: Life Phases - an age beside every event's date, and a Later-life care event

**Issue**: #189 (https://github.com/esscott1/MonteCarlo/issues/189)

**Feature Branch**: `feature/189-later-life-care-event`

**Created**: 2027-01-01

**Status**: Approved by the owner 2027-01-01

**Input**: The owner's confirmed summary of 2027-01-01. Where this differs from the issue's text, this spec rules.

- **The problem.** On the Life Phases tab a visitor has to work out in their head what date an event falls on, when they far more likely know how old they'll be when it happens.
- **A simple change to the tab.** The age is a second way to enter the same date. The date each event sends to the simulation is the same as today; nothing about the simulation, the Optimizer's search or the results changes.
- **Later-life care.** It's only a named phase today. It becomes an event the visitor can add from the dropdown, with a ready amount and date.
- **Who it's for.** Plus, like every event.

## Clarifications

### Owner's answers 2027-01-01

- Q: When an age is entered, which date does the event get? → A: The birthday at that age.
- Q: When a date is entered that isn't a birthday, what age shows? → A: The nearest whole year; rounding up or down is fine.
- Q: Is the age stored or sent anywhere? → A: No. It's worked out from the date and the birthdate, and only shown.
- Q: What about Medicare starts, whose date is worked out? → A: It shows its age, and the age can't be edited.
- Q: What is the Later-life care event's default date? → A: The one that corresponds to the Later-life care age entered on the same tab, and it follows that age until the visitor edits it.
- Q: How many Later-life care events can a plan have? → A: One.
- Q: What about a date after the end of the plan? → A: It isn't allowed, and a message tells the visitor the date is beyond the end of the plan.
- Q: Do the saved-inputs file and the shared link change? → A: Yes, a new version of each, so they can hold the new kind of event. Older versions need no work: the app hasn't been released.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Say when an event happens by my age (Priority: P1)

A Plus visitor adds an event on the Life Phases tab. Beside its date is an age. They type the age they'll be when it happens, and the date fills in by itself. If they type a date instead, the age follows.

**Why this priority**: This is the problem the issue names: nobody should have to do date arithmetic to say "when I'm 72".

**Independent Test**: With a birthdate of July 7, 1969, add a Mortgage paid off event, type age 72 and check the date reads July 7, 2041; then type a date and check the age.

**Acceptance Scenarios**:

1. **Given** an event on the tab, **When** the visitor looks at it, **Then** it shows an age beside its date, and the two agree.
2. **Given** a birthdate of July 7, 1969, **When** the visitor types age 72 on an event, **Then** its date becomes July 7, 2041.
3. **Given** the same birthdate, **When** the visitor sets an event's date to March 1, 2041, **Then** its age reads 72, the nearest whole year.
4. **Given** an event with a date, **When** the visitor runs the scenario, **Then** the run uses that date exactly as it would have before this feature, whichever of the two fields they typed in.
5. **Given** a Medicare starts event, **When** the visitor looks at it, **Then** it shows age 65 beside its date, and neither can be edited.
6. **Given** an event, **When** the visitor changes their birthdate, **Then** the event keeps its date and its age is worked out again.
7. **Given** a birthdate that is empty or not yet a real date, **When** the visitor looks at an event, **Then** its age is empty and can't be typed in until the birthdate is right; the date works as it does today.
8. **Given** either page, **When** the visitor opens the Life Phases tab, **Then** events behave the same on the Scenario runner and the Spending Optimizer.

---

### User Story 2 - Plan for later-life care in one step (Priority: P1)

A Plus visitor opens the "Event to add" dropdown, picks Later-life care and adds it. The event arrives filled in: an extra $1,000 a month, in future dollars, starting at the Later-life care age shown on the same tab. They can change any of it.

**Why this priority**: It's the other half of the request, and it turns a phase that is only a name into something that changes the plan.

**Independent Test**: On the default plan, add Later-life care and check its amount, its In future dollars box, its age and its date; run, and check the year tables show the extra spending from that date.

**Acceptance Scenarios**:

1. **Given** the Life Phases tab, **When** the visitor opens the "Event to add" dropdown, **Then** it offers Later-life care beside Mortgage paid off, Medicare starts and Other.
2. **Given** a Later-life care age of 85 on the tab, **When** the visitor adds the event, **Then** it is an extra $1,000 a month with In future dollars ticked, its age is 85 and its date is the visitor's 85th birthday.
3. **Given** a Later-life care event whose date and age the visitor hasn't edited, **When** they change the tab's Later-life care age to 88, **Then** the event's age becomes 88 and its date the 88th birthday.
4. **Given** a Later-life care event whose date or age the visitor has edited, **When** they change the tab's Later-life care age, **Then** the event stays as they set it.
5. **Given** a plan with a Later-life care event, **When** the visitor opens the dropdown, **Then** Later-life care is no longer offered; once the event is removed it is offered again.
6. **Given** a Later-life care event, **When** the visitor changes its amount or unticks In future dollars, **Then** it behaves like any other event with that amount and setting.
7. **Given** a run with a Later-life care event, **When** the visitor reads the results, **Then** the event is listed by its name with the other events, and on the Game tab it has a sign like theirs.
8. **Given** a Free visitor, **When** they open the tab, **Then** Later-life care is locked with the other events.
9. **Given** the page in Spanish, **When** the visitor uses the tab, **Then** the new kind, the age and the new message are in Spanish.

---

### User Story 3 - Be told when an event is past the end of my plan (Priority: P2)

A visitor types an age or a date that falls after their plan ends. The event says so in plain words, and the run doesn't start until it's fixed.

**Why this priority**: An age is easy to type past the plan's last year, and the message has to say what's wrong.

**Independent Test**: On a plan through age 95, type age 97 on an event and check the message and that Run stops on the tab.

**Acceptance Scenarios**:

1. **Given** a plan that ends at age 95, **When** the visitor types age 97 on an event, **Then** the event shows a message that the date is beyond the end of the plan.
2. **Given** the same plan, **When** the visitor types a date after the plan's end, **Then** the same message shows.
3. **Given** an event with that message, **When** the visitor presses Run (or Find optimal), **Then** nothing runs, the Life Phases tab opens and the event is shown.
4. **Given** an event inside the plan, **When** the visitor shortens the plan so the event falls after its end, **Then** the message shows on that event.
5. **Given** an event with that message, **When** the visitor brings the date or age back inside the plan, **Then** the message goes and the run can start.

---

### User Story 4 - Keep and share a plan with the new event (Priority: P2)

A visitor with a Later-life care event saves their inputs, shares the scenario, or sends an Optimizer result to the Scenario runner. The event comes back as it was.

**Why this priority**: Every input the tab has must survive being saved, shared and handed off.

**Independent Test**: Add a Later-life care event with a changed amount and age, save the inputs and upload the file; share the scenario and open the link; run the Optimizer's hand-off. Each time, check the event.

**Acceptance Scenarios**:

1. **Given** a plan with a Later-life care event, **When** the visitor saves the inputs and uploads the file, **Then** the event returns with its amount, date, In future dollars setting, and whether it still follows the tab's age.
2. **Given** a run with a Later-life care event, **When** the visitor shares the scenario and the link is opened, **Then** the event is there with the same amount, date and setting.
3. **Given** an Optimizer result found with a Later-life care event, **When** the visitor presses Run in Scenario runner, **Then** the Scenario runner has the same event.
4. **Given** a saved file or link, **When** it is opened, **Then** each event's age is worked out from its date and the birthdate; the file and the link hold no age.

### Edge Cases

- **Born on February 29.** An age whose year has no February 29 gives February 28, as the pages' other birthday dates do.
- **An age before the plan starts.** The date is before the plan, and the event shows today's out-of-range message for that.
- **The Later-life care age falls outside the plan.** If the visitor is already past that age when the plan starts, the event is added dated the day the plan starts. If the plan ends before that age, the event is added at that age and shows the beyond-the-end message, so the visitor sees why and can change the age.
- **An age that isn't a whole number, or is empty.** The age field takes whole years only; cleared, it goes back to the age its date gives.
- **A date whose nearest age is typed back.** Typing an age always sets the date to that birthday, even when the age already showed that number for a date that wasn't the birthday.
- **Seven events already.** Later-life care counts toward the limit of 7 like any other event.
- **Medicare starts.** Its age shows 65 and is never editable; nothing else about it changes.

## Requirements *(mandatory)*

### Functional Requirements

**Age beside the date**

- **FR-001**: Every event on the Life Phases tab, on both pages, MUST show the visitor's age on the event's date beside that date.
- **FR-002**: Typing an age MUST set the event's date to the visitor's birthday at that age.
- **FR-003**: Changing the date MUST set the age shown to the nearest whole year of the visitor's age on that date.
- **FR-004**: The age MUST be worked out from the event's date and the birthdate only. It MUST NOT be sent with a run, saved in the inputs file, put in a shared link or carried by the hand-off.
- **FR-005**: The date an event gives a run MUST be the same whether the visitor typed the date or the age, and an event entered by date MUST run exactly as it does today.
- **FR-006**: The Medicare starts event MUST show its age, and the age MUST NOT be editable.
- **FR-007**: When the birthdate changes, each event MUST keep its date and show the age that date now gives. A Later-life care event still following the tab's age is the exception (FR-012).
- **FR-008**: While the birthdate is empty, half typed or out of range, the age MUST be empty and not editable, and the date MUST work as it does today.
- **FR-009**: The age MUST be named for screen readers and reachable by keyboard, like the date.

**Later-life care event**

- **FR-010**: The "Event to add" dropdown MUST offer Later-life care, on both pages.
- **FR-011**: A new Later-life care event MUST default to an extra 1,000 a month with In future dollars ticked.
- **FR-012**: Its date MUST default to the birthday at the Later-life care age entered on the same tab, and MUST follow that age (and the birthdate) until the visitor edits the event's date or age.
- **FR-013**: A plan MUST hold at most one Later-life care event: while it has one, the dropdown MUST NOT offer another, and a request with two MUST be refused.
- **FR-014**: The visitor MUST be able to change its amount, date, age and In future dollars setting, and remove it, as for other events.
- **FR-015**: To the simulation a Later-life care event MUST be an ordinary event: a date, an amount and the In future dollars setting. The simulation and the Optimizer's search MUST NOT change.
- **FR-016**: Later-life care MUST need the same paid feature as every event, and be locked or refused for a visitor without it in the same way.
- **FR-017**: The results' list of events and the Game tab's signs MUST show a Later-life care event by its name, as they show the other kinds.
- **FR-018**: Adding or changing a Later-life care event MUST NOT change the Later-life care phase shown on the tab, and changing the phase's age MUST change the event only as FR-012 says.

**End of the plan**

- **FR-019**: An event whose date is on or after the plan's end MUST show a message saying the date is beyond the end of the plan, whether the date or the age was typed.
- **FR-020**: A run, Optimize or Find optimal MUST NOT start while an event has that message, and the tab MUST open on it, as for the tab's other errors.
- **FR-021**: The message MUST appear when another input (the plan's length, the day the plan starts, the birthdate) moves an event past the end, and go once the event is back inside the plan.

**Saving, sharing and language**

- **FR-022**: The saved-inputs file MUST have a new version that holds a Later-life care event, including whether its date still follows the tab's age.
- **FR-023**: The shared link MUST have a new version that holds a Later-life care event.
- **FR-024**: Files and links of earlier versions need no new work in this feature.
- **FR-025**: The hand-off from the Spending Optimizer to the Scenario runner MUST carry a Later-life care event.
- **FR-026**: All new text MUST be in English and Spanish.

### Key Entities

- **Event**: a lasting change to monthly spending from a date to the end of the plan. It gains a fourth kind, Later-life care, beside Mortgage paid off, Medicare starts and Other. What it holds doesn't change: a kind, a date, an amount and the In future dollars setting.
- **Event age**: the visitor's age on an event's date, to the nearest whole year. Shown and typed on the page; never kept.
- **Later-life care age**: the age on the tab at which the Later-life care phase begins (85 by default). It gives the new event its default date.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A visitor can place an event at an age by typing that age alone, with no date arithmetic and without touching the date.
- **SC-002**: For every event, the age and date shown always agree: the age is the nearest whole year of the visitor's age on the date.
- **SC-003**: A visitor can add a later-life care cost to a plan with two actions (choose it, add it) and no typing.
- **SC-004**: A plan whose events were entered by date gives exactly the same results as before this feature.
- **SC-005**: An event past the end of the plan always says so in those words, and no run starts with one.
- **SC-006**: A plan with a Later-life care event comes back unchanged from a saved file, a shared link and the Optimizer's hand-off.

## Assumptions

- **The age's birthday rule.** "The nearest whole year" means the birthday closest to the date; a date exactly between two birthdays may show either age.
- **The event and the phase start on different days.** The Later-life care phase starts on the first January 1 at its age, as today; the event's default date is the birthday at that age, as the owner chose for every age. The phase stays a name only.
- **Where the age goes.** It sits with the date on each event, on both pages, in the same place for every kind.
- **The end of the plan.** The last day an event can start stays what it is today (the day before the plan ends); this feature changes the message, not the limit. A date before the plan starts keeps today's message.
- **The server.** It keeps checking each event as today, and learns the new kind's name and its one-per-plan rule. The amounts and dates it passes to the simulation are unchanged.
- **Gordon.** The guided setup doesn't ask about events today, and doesn't start to.
- **The Strategy Lab and Model Info.** They have no events and don't change.
