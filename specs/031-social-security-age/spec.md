# Feature Specification: Your age beside the Social Security start date

**Issue**: #180 (https://github.com/esscott1/MonteCarlo/issues/180)

**Feature Branch**: `feature/180-social-security-age`

**Created**: 2026-12-31

**Status**: Draft

**Input**: Issue #180, filed for the owner, who confirmed its text as the summary on 2026-12-31.

- **The problem.** The Scenario Runner asks for a Social Security start date but doesn't say how old the visitor will be then. They have to work it out from their birthdate.
- **What changes.** Their age on that date, in years and months, shows beside it.
- **What stays.** The simulation, saved files and shared links. The Spending Optimizer has no start date field and already shows the age with each start date in its results, so it isn't changed.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See how old I'll be (Priority: P1)

Someone opens the Other Income tab of the Scenario Runner. Beside the Social Security start date they read "Age 62". They choose a later date and the age follows.

**Why this priority**: This is the feature.

**Independent Test**: Enter a birthdate and several start dates, and compare the age shown with the one worked out by hand.

**Acceptance Scenarios**:

1. **Given** a birthdate of 7/7/1969, **When** the start date is 7/7/2031, **Then** "Age 62" shows beside it.
2. **Given** that birthdate, **When** the start date is 11/7/2033, **Then** it shows "Age 64 and 4 months".
3. **Given** that birthdate, **When** the start date is 8/7/2033, **Then** it shows "Age 64 and 1 month".
4. **Given** that birthdate, **When** the start date is 11/6/2033, a day short of the fourth month, **Then** it shows "Age 64 and 3 months".
5. **Given** the page is in Spanish, **When** the start date is 11/7/2033, **Then** it shows "64 años y 4 meses".

---

### User Story 2 - The age is right however the dates got there (Priority: P1)

The visitor corrects their birthdate, or the page fills in the dates itself. The age always matches the two dates on the page.

**Why this priority**: An age that doesn't match the date beside it is worse than none.

**Independent Test**: Change the dates each way listed in FR-003 and check the age after each.

**Acceptance Scenarios**:

1. **Given** a start date the visitor chose, **When** they change the birthdate and the start date is still allowed, **Then** the start date stays and the age is worked out again.
2. **Given** a start date the visitor hasn't changed, **When** they change the birthdate, **Then** the start date moves to the 62nd birthday, as it does today, and "Age 62" shows.
3. **Given** a result that changes the start date, such as Optimize's, **When** it is filled in, **Then** the age matches the new date.

### Edge Cases

- **A date that is incomplete, empty or out of range**: no age shows. The start date's own message still says what is allowed.
- **A birthday on February 29**: in other years it counts as February 28, as elsewhere on the page.
- **A birthday late in the month**: in a shorter month, the month is complete on its last day. Born 8/31/1969, 2/28/2033 is "Age 63 and 6 months".
- **Married filing jointly**: the page has one birthdate and one combined benefit, so the age is that birthdate's.
- **A Social Security amount of 0**: the age still shows, since the date does.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Scenario Runner MUST show the visitor's age on the Social Security start date beside that date, for every tier.
- **FR-002**: The age MUST be in completed years and months: "Age 64 and 4 months", "Age 64 and 1 month", and "Age 64" when no month is complete.
- **FR-003**: The age MUST follow every change to either date: typed or picked by the visitor, or filled in by the 62nd-birthday default, Optimize, Optimize Social Security, the Spending Optimizer's hand-off, a shared link, an uploaded file or its Undo, or Gordon.
- **FR-004**: No age MUST show while either date is incomplete, empty or outside its allowed range.
- **FR-005**: The age MUST be in English and Spanish and follow a language switch. The Spanish is "{years} años", "{years} años y 1 mes" and "{years} años y {months} meses".
- **FR-006**: The age MUST be read by screen readers as belonging to the start date.
- **FR-007**: The age MUST stay beside the date where there is room, and go directly under it where there isn't, without making the page scroll sideways.
- **FR-008**: The age MUST NOT be sent, saved or shared, and results MUST NOT change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A visitor can read their age at the start of Social Security without leaving the field or doing any arithmetic.
- **SC-002**: After each kind of change in FR-003, the age shown matches the two dates on the page.
- **SC-003**: The same inputs send the same request, save the same file and make the same link as before.

## Assumptions

- "Years and age" in the owner's request means the age in years and months, as in the confirmed draft. How many years away the date is isn't shown.
- The allowed start dates stay the 62nd to the 70th birthday.
- The notes that already name an age after Optimize, Optimize Social Security or a hand-off keep their wording, and so does Gordon.
