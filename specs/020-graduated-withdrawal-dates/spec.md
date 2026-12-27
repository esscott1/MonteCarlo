# Feature Specification: Graduated withdrawals by date, changing mid-year (Plus)

**Issue**: #153 (https://github.com/esscott1/MonteCarlo/issues/153)

**Feature Branch**: `feature/153-graduated-withdrawal-dates`

**Created**: 2026-12-27

**Status**: Draft

**Input**: The owner's confirmed summary of 2026-12-27 (in the session that filed #153).
- **Both fields.** On the Scenario runner's Graduated Withdrawals tab (Plus), each withdrawal change gets a **date** field beside its **years after the plan starts** field. Both show.
- **Kept in sync.** Entering a year count updates the date to the matching day; changing the date updates the year count to the mathematically exact value.
- **Decimals.** The year count may be a decimal, for example 4.25.
- **Mid-year changes.** The engine must handle a change that starts partway through a calendar year: in that year, the time before the change uses the old monthly amount and the time from it uses the new one. The year's spending, taxes, any shortfall, the Medicare surcharge, the order and conversion line the app picks, and the year table all reflect the mix.
- **Everything else keeps working.** More detail, shared links (a new link version; older links still open and run as before), Optimize's single scaling factor, validation (each change inside the plan, no two on the same date) and the Optimal page's hand-off.

This feature builds on spec 017 (`specs/017-graduated-withdrawals/`), which decided that a change starts on January 1 of its year so no year is split. This feature replaces that decision.

## Clarifications

### Session 2026-12-27

- Q: What is the year count measured from? → A: The Plan start date itself: 4 means four years after the plan starts, 4.25 four and a quarter.
- Q: Does a change start on its exact date or on the first of a month? → A: The first of a month. Every change date is the 1st, and the year is split at it.
- Q: How many decimals does the years field show? → A: Up to 2.
- Q: When someone types a date that isn't the 1st, which first of the month does the change start on? → A: The 1st of the month the date falls in (March 17, 2034 → March 1, 2034). A typed year count still goes to the nearest 1st.
- Q: When the Plan start date changes, does each change keep its date or its year count? → A: Its date; the year count is worked out again from the new plan start, and a change that now falls outside the plan is flagged.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A change in the month it happens (Priority: P1)

A Plus visitor's plan starts July 1, 2026, with a Monthly Withdrawal of $7,500. Their mortgage is paid off in March 2034, so they add a withdrawal change of $6,000 a month and type its date, March 1, 2034. The years field fills in with the matching year count. They press Run. Each run withdraws the inflated $7,500 a month until March 1, 2034, and the inflated $6,000 a month from then on. In 2034 the year's spending is two months at the old amount (January and February) and ten months at the new one.

**Why this priority**: This is the feature: a spending change in the month it happens, not on the next January 1.

**Independent Test**: Run the same inputs on the same simulated markets with the change dated March 1, 2034, then with it on January 1, 2034, and on January 1, 2035. The 2034 year's planned spending lies between the other two and is two months at the old amount plus ten at the new one. Every other year matches the run whose change is in force that year.

**Acceptance Scenarios**:

1. **Given** a plan starting July 1, 2026, $7,500 a month and a change of $6,000 dated March 1, 2034, **When** the visitor runs, **Then** each year before 2034 plans $7,500 a month inflated to that year, each year after 2034 plans $6,000 a month inflated to that year, and 2034 plans two months at $7,500 and ten months at $6,000, inflated to 2034.
2. **Given** a change dated January 1 of a year, **When** the visitor runs, **Then** the results are exactly what the same change entered as a whole year gave before this feature.
3. **Given** a change in the plan's first calendar year, after the plan start (for example October 1, 2026 for a plan starting July 1, 2026), **When** the visitor runs, **Then** the first year uses the change for October to December (three months, a quarter of the year) and the starting amount for the rest of the first year's share, from July 1 to September 30.
4. **Given** a change in the plan's last, partial year, **When** the visitor runs, **Then** that year's spending covers only the part of the year inside the plan, split at the change.
5. **Given** two changes in the same calendar year, **When** the visitor runs, **Then** that year's spending is split into three parts, each at the amount in force.

---

### User Story 2 - Date and years stay in step (Priority: P1)

A Plus visitor adds a change. They type 4.25 in the years field, and the date field shows the matching day. They then change the date to a month later, and the years field shows that date's year count. Either field can be edited at any time, and the other always follows.

**Why this priority**: The owner asked for both fields, synchronized. People think in dates ("when I turn 70") and in durations ("in about four years"), and each needs to see the other.

**Independent Test**: Type a year count and check the date; type a date and check the year count; repeat both ways and check that a value never drifts after going back and forth.

**Acceptance Scenarios**:

1. **Given** a plan starting July 1, 2026, **When** the visitor types 4 in a change's years field, **Then** its date shows July 1, 2030.
2. **Given** the same plan, **When** the visitor types 4.25, **Then** the date shows October 1, 2030 and the years field keeps 4.25.
3. **Given** the same plan, **When** the visitor types 4.3, **Then** the date shows the first of the month nearest to that point (November 1, 2030), and when the visitor leaves the years field it shows that date's year count, 4.34.
4. **Given** a date typed in the date field that isn't the 1st (for example March 17, 2034), **When** the visitor leaves it, **Then** the date moves to March 1, 2034, the 1st of the month it falls in (FR-005), and the years field shows its year count to 2 decimals.
5. **Given** fields that have settled on a date and its year count, **When** the visitor types either value again, **Then** neither changes: going back and forth never drifts.
6. **Given** the Plan start date changes, **When** the change rows update, **Then** each row keeps its date and its year count is worked out again from the new plan start; a row whose date is no longer after the plan start, or no longer before the plan's end, is flagged with the allowed range.
7. **Given** a partly typed date or year count, **When** the visitor is still typing, **Then** the other field doesn't jump around and nothing the visitor typed is overwritten.

---

### User Story 3 - Shared links and old scenarios still work (Priority: P2)

A Plus visitor shares a scenario with a change dated March 1, 2034. Whoever opens the link gets the same change, on the same date, and the same results. A link shared before this feature, holding whole-year changes, opens and runs exactly as it did.

**Why this priority**: Links carry every input. A link that moved a change to another date would show a different plan from the one shared.

**Independent Test**: Share a scenario with a mid-year change and open the link in a new tab; open a link made before this feature and compare its results with the ones it gave then.

**Acceptance Scenarios**:

1. **Given** a scenario with mid-year changes, **When** it is shared and opened by a Plus visitor, **Then** each change has the same date and amount, and the run matches the one shared.
2. **Given** a link of any earlier version holding whole-year changes, **When** it is opened, **Then** each change opens dated January 1 of its year, and the results are the same as before this feature.
3. **Given** a Free visitor opening a link with changes, **When** they continue without a code, **Then** the scenario runs without the changes, as today.

---

### User Story 4 - Optimize keeps each change's date (Priority: P2)

A Plus visitor with $7,500 to start and $6,000 from March 1, 2034 presses **Optimize**. As today, Optimize scales the starting amount and every change by one factor. The changes keep their dates.

**Why this priority**: Optimize already keeps a graduated plan's shape; the shape now includes dates inside a year.

**Independent Test**: Enter a mid-year change, press Optimize, and check that both amounts changed by the same factor (within whole-dollar rounding) and the change kept its date.

**Acceptance Scenarios**:

1. **Given** mid-year changes, **When** the visitor presses Optimize, **Then** every amount is multiplied by one factor, rounded to whole dollars, and every change keeps its date and year count.
2. **Given** mid-year changes, **When** the visitor presses Optimize Social Security, **Then** it compares claiming ages with the changes in force on their dates.

### Edge Cases

- **Range:** a change's date must be the first of a month after the Plan start date and before the plan ends (the Plan start date plus the horizon). A change on the plan start itself is not allowed, since the Monthly Withdrawal already covers it; for a plan starting July 15, 2026 the earliest change is August 1, 2026. A date or year count outside the range stops the run with a message naming the allowed range; shortening the horizon or moving the plan start flags a change that falls outside.
- **Same date twice:** two changes on the same date stop the run, and both are flagged, as two changes in the same year are today.
- **Changes entered out of order:** each still takes effect on its own date.
- **Year count with many decimals:** a typed year count with more than 2 decimals is accepted; its date is the first of the month nearest to it, and the field then shows that date's year count to 2 decimals.
- **Plan start not on the 1st:** the first and last years are partial by days, as today; the months a change covers in them are whole calendar months, and the part before the first change (or after the last full month) takes the rest of the year's share.
- **Year count 0 or negative:** refused, like any value before the plan's first allowed date.
- **Empty fields:** a change with neither a date nor a year count, or without an amount, stops the run and is flagged, as today.
- **A change equal to the amount before it:** allowed; results are the same as without it.
- **Free visitors:** the tab stays a Plus feature, badged and locked, and the server refuses a Free request with any change, as today.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each withdrawal change on the Scenario runner's Graduated Withdrawals tab MUST show a **date** field and a **years after the plan starts** field, beside its monthly amount.
- **FR-002**: The two fields MUST stay in step: editing the year count updates the date to the change date it names (FR-003, FR-005), and editing the date updates the year count to that change date's year count (FR-004). Neither field overwrites the other while the visitor is typing in it, and going from one to the other and back never changes a value.
- **FR-003**: The year count MUST be measured from the Plan start date: 0 is the plan start. A whole number of years is counted by calendar anniversaries of the plan start, and the fraction is the share of the days from that anniversary to the next, so every date has one exact year count. A year count names a point in time; its change date is the first of the month nearest to that point (FR-005).
- **FR-004**: The years field MUST accept a decimal year count and show the year count of its change date to at most 2 decimals, trailing zeros dropped (4, 4.25, 4.34). Because change dates are at least 28 days apart, 2 decimals always name the same first of the month again.
- **FR-005**: A change MUST take effect on the first of a month. A date typed on another day moves to the 1st of the month it falls in when the visitor leaves the field (March 17, 2034 becomes March 1, 2034). A year count goes to the first of the month nearest the point it names (FR-003), so that a year count shown to 2 decimals always names its own date again. In the year it takes effect, the year's planned spending MUST be the amount in force before it for the months before the change, plus the new amount for the months from it, each month counting one twelfth of the year and each amount inflated to that year as the Monthly Withdrawal is. Two or more changes in one year split it into more parts the same way. In the plan's partial first and last years, the part that touches a plan start or end that isn't the 1st takes the rest of the year's share, which is already worked out by days today.
- **FR-006**: Everything that depends on a year's planned spending MUST use the split amount: whether the year falls short, the Medicare surcharge added to it, the withdrawal order and conversion line the app picks for the run, the year table and the failed run's shortfall text.
- **FR-007**: The year table MUST show, for a year a change splits, the amounts in force and the date each part starts, so the year's total can be read.
- **FR-008**: With no changes, every result MUST be exactly what it is today, bit for bit. A change dated January 1 MUST give exactly the results the same change entered as a whole year gave before this feature.
- **FR-009**: The server MUST reject an invalid change with a field error keyed to that change: a missing date, a date that isn't the first of a month, a date not after the Plan start date or not before the plan's end, two changes on the same date, a negative or missing amount, or more changes than allowed (still 5). It MUST still refuse any change from a visitor without the Plus feature, keyed to the change.
- **FR-010**: The page MUST check changes before running, as it does other fields: an invalid date or year count stops the run, opens the tab and shows its message.
- **FR-011**: The summary's More detail MUST list each change's date, year count and monthly amount in today's dollars.
- **FR-012**: Optimize MUST keep scaling the starting amount and every change by one factor, as today, and keep each change's date. Optimize Social Security MUST hold the changes on their dates.
- **FR-013**: Shared links MUST carry each change's date in a new link version. Links of every earlier version MUST still open, their whole-year changes opening on January 1 of their year, with the same results as before this feature.
- **FR-014**: Every new visible string MUST have English and Spanish text through the app's translation layer, and the review sheet MUST be regenerated.

### Key Entities

- **Withdrawal change**: a monthly amount in today's dollars and the first of the month from which it replaces the withdrawal in force. Its year count is another way of writing the same date, measured from the plan's start (FR-003). A scenario holds up to 5, one per date at most.
- **Planned spending for a year**: the sum, over the parts of the year inside the plan, of each part's share of the year (whole months at one twelfth each, the partial first or last part by days as today) times the monthly amount in force in it, times 12 and the year's inflation factor.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a plan starting July 1, 2026 with $7,500 a month and $6,000 from March 1, 2034, the 2034 year's planned spending equals 2 × $7,500 + 10 × $6,000 in today's dollars, inflated to 2034, in 100% of runs.
- **SC-002**: On the same simulated markets, survival with a lower change dated mid-year lies between survival with that change on the January 1 before and on the January 1 after, with the withdrawal order fixed and conversions off.
- **SC-003**: With no changes, and with every change dated January 1, every engine, Optimizer and Strategy Lab result is identical to the results before this feature, including the published Model Info data.
- **SC-004**: For every allowed change date in the plan, typing the year count the page shows for it gives the same date back, and typing the date gives the same year count back.
- **SC-005**: Every link made before this feature opens with the same changes on January 1 of their years and gives the same results.
- **SC-006**: Every invalid change is refused, by the page and by the server, with a message on that change.

## Assumptions

- The Scenario runner only, as in spec 017. The Optimal page solves for one spend and has no changes; its hand-off to the runner still sends none, and Gordon's guided setup still doesn't ask about them.
- Changes keep their limit of 5 and their monthly amounts in today's dollars.
- The date field behaves like the app's other date fields (spec 018): it can be typed into or picked from a calendar, shows its allowed range, and its messages appear the same way.
- The model still treats a year's spending as one amount taken through the year; a change splits that amount by months, it doesn't model individual monthly payments or their days.
- The Strategy Lab's households keep one level spend; the lab is not rerun, because no model choice's rule changes.
- The tier configuration doesn't change: Graduated Withdrawals stays a Plus feature, and Plus and Pro keep it.
