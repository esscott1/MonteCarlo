# Feature Specification: Graduated withdrawals by date or year (Plus)

**Issue**: #153 (https://github.com/esscott1/MonteCarlo/issues/153)

**Feature Branch**: `feature/153-graduated-withdrawal-dates`

**Created**: 2026-12-27

**Status**: Draft (restarted 2026-12-27 as January 1 only)

**Input**: The owner's confirmed summary of 2026-12-27, revised the same day.
- **Both fields.** On the Scenario runner's Graduated Withdrawals tab (Plus), each withdrawal change gets a **date** field beside its **years after the plan starts** field. Both show.
- **Kept in sync.** Entering a year count updates the date; picking or typing a date updates the year count.
- **January 1 only.** A change still starts on January 1 of its year, as spec 017 decided, so the year count stays a whole number and the simulation doesn't change. The date field is a convenient way to choose that year.

The first version of this spec allowed changes partway through a year, with decimal year counts. The owner withdrew that on 2026-12-27: a few months' timing in one year adds little to the results, which are yearly throughout, and it added lasting complexity to the engine, the page, the request and shared links.

## Clarifications

### Session 2026-12-27

- Q: Can a change start partway through a year? → A: No. Every change starts on January 1 of its year, as today; the year count is a whole number.
- Q: When someone picks or types a date that isn't January 1, which date does the change take? → A: January 1 of the year the date falls in (March 17, 2034 → January 1, 2034), when the visitor leaves the field.
- Q: When the Plan start date changes, does each change keep its date or its year count? → A: Its date; the year count is worked out again from the new plan start, and a change that now falls outside the plan is flagged.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Choose a change by its date (Priority: P1)

A Plus visitor's plan starts July 1, 2026. Their mortgage is paid off in 2034, so they add a withdrawal change of $6,000 a month and pick a date in 2034 from the calendar. The date field shows January 1, 2034, and the years field shows 8. They press Run, and the results are exactly those of the change entered as year 8.

**Why this priority**: People often know the date of a change (a payoff, a spouse retiring) rather than how many years away it is.

**Independent Test**: Enter a change by date, run, and compare with the same change entered by year count: the request and the results are identical.

**Acceptance Scenarios**:

1. **Given** a plan starting July 1, 2026, **When** the visitor picks or types any date in 2034 and leaves the field, **Then** the date shows January 1, 2034 and the years field shows 8.
2. **Given** a change entered by date, **When** the visitor runs, **Then** the request and results are exactly those of the same change entered as its year count.
3. **Given** a date before January 1 of the plan's second calendar year or after the plan's last year, **When** the visitor leaves the field or runs, **Then** the change is flagged with the allowed range, as an out-of-range year count is today.

---

### User Story 2 - Date and years stay in step (Priority: P1)

A Plus visitor types 5 in a change's years field, and the date field shows January 1 of that year. Either field can be edited at any time, and the other always follows.

**Why this priority**: The owner asked for both fields, synchronized.

**Independent Test**: Type a year count and check the date; type a date and check the year count; go back and forth and check that nothing drifts.

**Acceptance Scenarios**:

1. **Given** a plan starting July 1, 2026, **When** the visitor types 5 in the years field, **Then** the date shows January 1, 2031.
2. **Given** a date and its year count, **When** the visitor types either value again, **Then** neither changes.
3. **Given** the Plan start date moves to another calendar year, **When** the rows update, **Then** each row keeps its date and its year count is worked out again; a row now outside the plan is flagged.
4. **Given** a partly typed date or year count, **When** the visitor is still typing, **Then** the other field doesn't jump around and nothing typed is overwritten.
5. **Given** a new change added with **Add withdrawal change**, **When** it appears, **Then** both fields are filled, five years after the latest change as today.

### Edge Cases

- **Range:** as today, year 1 (January 1 of the plan's second calendar year) to the plan's last model year; the date field offers the same range.
- **Same year twice:** two changes on the same date stop the run, and both are flagged, as two changes in the same year are today.
- **Changes entered out of order:** each still takes effect on its own date.
- **Empty or incomplete date:** handled like the app's other date fields; the years field keeps its value until the date is complete.
- **Free visitors:** the tab stays a Plus feature, badged and locked, as today.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each withdrawal change on the Scenario runner's Graduated Withdrawals tab MUST show a **date** field beside its **years after the plan starts** field and its monthly amount.
- **FR-002**: A year count N MUST name January 1 of the plan start's calendar year + N, as today; the date field MUST show that date.
- **FR-003**: A date picked or typed MUST become January 1 of its year when the visitor leaves the field, and the years field MUST show that year minus the plan start's year.
- **FR-004**: The two fields MUST stay in step without overwriting the field the visitor is typing in, and going from one to the other and back never changes a value.
- **FR-005**: When the Plan start date changes, each change MUST keep its date and get its year count again; a change outside the plan is flagged.
- **FR-006**: The date field MUST behave like the app's other date fields (spec 018): typed or picked from a calendar, its range shown and its messages placed the same way.
- **FR-007**: What the page sends, the server's checks, the simulation, More detail, shared links, Optimize and the Optimal page's hand-off MUST NOT change: a change is still sent as its year count.
- **FR-008**: Every new visible string MUST have English and Spanish text through the app's translation layer, and the review sheet MUST be regenerated.

### Key Entities

- **Withdrawal change**: unchanged: a monthly amount in today's dollars and a whole year count; its date is January 1 of the plan start's year + that count.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For every allowed year in a plan, typing the year count shows its January 1, and picking any date in that year shows the same year count.
- **SC-002**: A scenario entered by date sends exactly the request, and gets exactly the results, of the same scenario entered by year count.
- **SC-003**: No engine, API, Optimizer, Strategy Lab or shared-link behaviour changes; every existing test keeps passing.

## Assumptions

- The Scenario runner only, as in spec 017.
- Changes keep their limit of 5, whole-year counts and monthly amounts in today's dollars.
- The model stays yearly; no part of a year is split.
