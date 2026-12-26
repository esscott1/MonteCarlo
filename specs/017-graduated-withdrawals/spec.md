# Feature Specification: Graduated withdrawals, the monthly withdrawal changing at later years (Plus)

**Issue**: #146 (https://github.com/esscott1/MonteCarlo/issues/146)

**Feature Branch**: `feature/146-graduated-withdrawals`

**Created**: 2026-12-25

**Status**: Draft

**Input**: The owner's request of 2026-12-25 (in the session that filed #146).
- **The tab.** A new input tab on the Scenario runner, **Graduated Withdrawals**, available only to Plus, the same way as the Annuity tab: badged and locked for Free.
- **The starting amount.** The Monthly Withdrawal at the top of the page stays the amount the plan starts with (for example $7,500).
- **The rows.** On the new tab the visitor adds rows. Each is a monthly amount in today's dollars and the year of retirement it starts. From that year on, the row's amount is the withdrawal, until a later row takes over. Example: $7,500 at the top, $8,000 from year 5, $6,500 from year 20.
- **Inflation.** Each row's amount is inflated to the year it applies in, just as the starting amount is today.
- **Effect.** A lower amount in a later year raises the share of runs that survive, and a higher one lowers it, compared with the same inputs without that row.
- **Unchanged.** With no rows, every result is exactly what it is today.

## Clarifications

### Session 2026-12-25

- Q: How many withdrawal-change rows may the tab hold? → A: 5.
- Q: If the plan starts July 1, 2026, when does a row for "year 15" take effect? → A: January 1, 2041: calendar years, counted like Money arriving's "years after retiring", so no year is split between two amounts.
- Q: When rows are present, what does the Scenario runner's Optimize button do? → A: It scales the starting amount and every row by the same factor to find the most that survives, keeping the plan's shape.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Spend less later in retirement (Priority: P1)

A Plus visitor on the Scenario runner keeps $7,500 as the Monthly Withdrawal. On the Graduated Withdrawals tab they add one row, $6,500 starting in year 15, and press Run. Each run withdraws the inflated $7,500 a month through year 14, and the inflated $6,500 a month from year 15 to the end of the plan.

**Why this priority**: This is the feature: spending that changes over retirement instead of one amount for the whole plan.

**Independent Test**: Run the same inputs twice on the same simulated markets, once without the row and once with it. The year table shows the lower withdrawal from year 15 on, and the share of runs that survive is at least as high with the row.

**Acceptance Scenarios**:

1. **Given** a Monthly Withdrawal of $7,500 and a row of $6,500 in year 15, **When** the visitor runs, **Then** each year before year 15 plans $7,500 a month in today's dollars, inflated to that year, and each year from 15 on plans $6,500 a month inflated to that year.
2. **Given** the same markets with and without that row, **When** both are run, **Then** survival with the row is the same or higher. With the withdrawal order fixed and conversions off, no market that survives without the row fails with it. (With conversions on, lower spending can leave room for larger conversions, and the app may pick a different order and conversion line, so single markets can differ.)
3. **Given** a row with an amount higher than the starting amount, **When** the same comparison is made, **Then** survival with the row is the same or lower.
4. **Given** no rows (the default), **When** the visitor runs, **Then** every result is exactly what it was before this feature.

---

### User Story 2 - Several changes over the plan (Priority: P1)

A Plus visitor adds rows for each change they expect: $8,000 from year 5 (more travel), then $6,500 from year 20. The plan withdraws $7,500 through year 4, $8,000 for years 5 to 19, and $6,500 from year 20 on, each inflated to its year.

**Why this priority**: The owner asked for multiple entries in the same feature. One row alone covers only half the use.

**Independent Test**: Enter both rows, run, and read the year table: each year's planned withdrawal matches the row in force that year.

**Acceptance Scenarios**:

1. **Given** rows for years 5 and 20, **When** the visitor runs, **Then** years 0 to 4 use the starting amount, years 5 to 19 the year-5 row, and years 20 on the year-20 row.
2. **Given** rows entered out of order (year 20 above year 5), **When** the visitor runs, **Then** each row still takes effect in its own year.
3. **Given** two rows with the same year, **When** the visitor presses Run, **Then** the run doesn't start, the tab opens and both rows are flagged with a message saying each year can have only one row.
4. **Given** the visitor removes a row, **When** they run, **Then** the plan uses the remaining rows only.

---

### User Story 3 - Free visitors see it as a Plus feature (Priority: P2)

A Free visitor sees the Graduated Withdrawals tab with the Plus badge, as with the Annuity tab. Its inputs are locked and it holds no rows, so their runs use one amount for the whole plan. The server refuses a Free request that includes rows.

**Why this priority**: Paid features must be locked on the page and refused by the server (constitution, principle V), but this story adds no new value for Plus.

**Independent Test**: As a Free visitor, open the tab and check it is badged and locked. Send a run request with a row and check it is refused.

**Acceptance Scenarios**:

1. **Given** a Free visitor while Plus is on offer, **When** they open the tab, **Then** it shows the Plus badge and its Add button and fields are locked.
2. **Given** a Free visitor, **When** a run request carrying a row reaches the server, **Then** it is refused as a locked input, keyed to that row.
3. **Given** the site in Free Only mode, **When** any visitor opens the tab, **Then** it is greyed out with no badge, like the other paid inputs.
4. **Given** a visitor whose tier gains Plus while the page is open, **When** the page unlocks, **Then** the tab's inputs become usable and show the enabled Plus badge.

---

### User Story 4 - Shared links keep the rows (Priority: P3)

A Plus visitor shares a scenario with rows. Whoever opens the link gets the same rows filled in and run. A Free visitor opening it is offered Plus first, as with other shared paid inputs, and continuing without a code runs the scenario without the rows.

**Why this priority**: A shared link that silently drops the rows would show a different plan than the one shared. Links already carry every other input.

**Independent Test**: Share a scenario with two rows, open the link in a new tab, and check both rows are filled in and the results match.

**Acceptance Scenarios**:

1. **Given** a scenario with rows, **When** it is shared and opened by a Plus visitor, **Then** the rows are filled in and the run matches the one shared.
2. **Given** a shared link made before this feature, **When** it is opened, **Then** it opens exactly as before, with no rows.
3. **Given** a Free visitor opening a link with rows, **When** they continue without a code, **Then** the scenario runs with no rows.

---

### User Story 5 - Optimize keeps the plan's shape (Priority: P2)

A Plus visitor with $7,500 to start, $8,000 from year 5 and $6,500 from year 20 presses **Optimize**. The Optimizer raises or lowers all three amounts by the same factor until the plan survives the app's target share of markets (82.5%, the middle of 80-85%). It puts the scaled amounts into the Monthly Withdrawal and the rows, then runs. If the factor is 1.1, the plan becomes $8,250, $8,800 from year 5 and $7,150 from year 20.

**Why this priority**: Optimize answers "how much can I spend?" for every plan. A plan with rows should get the same answer for its own shape rather than a level amount that ignores it.

**Independent Test**: Enter rows, press Optimize, and check that every amount changed by the same factor (within rounding to whole dollars), the rows keep their years, and the run that follows lands near 82.5% survival.

**Acceptance Scenarios**:

1. **Given** rows, **When** the visitor presses Optimize, **Then** the starting amount and every row are multiplied by one factor, each rounded to whole dollars, and the rows keep their years.
2. **Given** the scaled amounts, **When** the run that follows finishes, **Then** its hand-off note says the amounts were scaled together and by how much.
3. **Given** no rows, **When** the visitor presses Optimize, **Then** it behaves exactly as today.

### Edge Cases

- **Year range:** a row's year must be a whole number from 1 to the plan's last year (the same range as Money arriving's "years after retiring", except year 0, which the Monthly Withdrawal already covers). A row outside it stops the run with a message naming the allowed range. Shortening the horizon below a row's year flags that row the same way.
- **Amount:** whole dollars, 0 or more. A row of $0 means no planned withdrawal from that year on; income may still be saved, as it is today when income exceeds spending.
- **A row equal to the amount before it:** allowed; results are the same as without it.
- **Empty row:** an added row left without an amount or year stops the run and is flagged, like other required fields.
- **Partial years:** the plan's first and last years are already partial. A row starts at the beginning of its model year, so no year is split between two amounts. The last year is prorated as today.
- **Income above spending:** when Social Security, an annuity, wages or a required distribution exceed a lower later withdrawal, the surplus is saved to Brokerage as today.
- **Changing the Monthly Withdrawal:** it changes only the starting amount; rows keep their own amounts.
- **Row limit:** at 5 rows the Add button hides, as Add annuity does at 3.
- **Optimize with a $0 starting amount:** there is no factor to scale the rows by. Optimize finds only the starting amount, with the rows in force as entered, and says so in its note.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Scenario runner MUST have a **Graduated Withdrawals** input tab placed after Employment and before Annuity, so Annuity stays last. The Optimal page's inputs are unchanged.
- **FR-002**: The tab MUST let a Plus visitor add rows, each with a monthly amount in today's dollars and a year of retirement, and remove any row. It MUST hold no rows by default, and at most 5.
- **FR-003**: A row's year MUST be counted the same way as Money arriving's "years after retiring": year 0 is the calendar year the plan starts, and year N starts on January 1 of the calendar year N years later (a plan starting July 1, 2026 changes to its year-15 row on January 1, 2041).
- **FR-004**: Each year's planned withdrawal MUST be the monthly amount in force that year: the latest row whose year is at or before it, or the Monthly Withdrawal when no row applies. It is multiplied by 12 and inflated and prorated exactly as the Monthly Withdrawal is today.
- **FR-005**: Everything that depends on a year's planned withdrawal MUST use the graduated amount: whether the year falls short, the Medicare surcharge added to it, the withdrawal order and conversion line the app picks for the run, the year table and the failed run's shortfall text.
- **FR-006**: With no rows, every result MUST be exactly what it is today, bit for bit.
- **FR-007**: The tab MUST be a paid feature that Plus and Pro have and Free does not, decided by a feature check. For Free it shows the Plus badge and its inputs are locked; in Free Only mode it is greyed with no badge; when enabled, its badge shows enabled, as for the other paid features.
- **FR-008**: The server MUST refuse a run request with any row from a visitor without the feature, as a locked input keyed to the row. It MUST reject invalid rows with field errors keyed to the row: a year outside 1 to the plan's last year, a repeated year, a negative or missing amount, or more rows than allowed.
- **FR-009**: The page MUST check rows before running, as it does other fields: an invalid row stops the run, opens the tab and shows its message.
- **FR-010**: The summary's More detail MUST list the graduated amounts when there are rows: each row's year and monthly amount in today's dollars.
- **FR-011**: When rows are present, the runner's **Optimize** button MUST find the largest single factor by which the starting amount and every row can be multiplied while the plan survives the app's target (the 82.5% spend, as Optimize finds today). It MUST put the scaled amounts, rounded to whole dollars, into the Monthly Withdrawal and the rows, keep each row's year, and run with a note saying the amounts were scaled together and by how much. Everything else Optimize decides today (the Social Security start and any annuity bought) MUST be decided with the scaled plan. With no rows, Optimize MUST behave exactly as today.
- **FR-012**: **Optimize Social Security** MUST hold the graduated amounts as it holds the spend today, comparing claiming ages with the rows in force.
- **FR-013**: Shared links MUST carry the rows in a new link version. Links of every earlier version MUST still open, with no rows. A link with rows sends a Free visitor to the Plus offer first, like other paid inputs, and continuing without a code runs the scenario without the rows.
- **FR-014**: Every new visible string MUST have English and Spanish text through the app's translation layer, and the review sheet MUST be regenerated.

### Key Entities

- **Graduated withdrawal row**: a monthly amount in today's dollars and the plan year from which it replaces the withdrawal. A scenario holds an ordered list of these, one per year at most.
- **Planned withdrawal for a year**: the amount in force that year (the latest row at or before it, else the Monthly Withdrawal), before inflation and proration.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For the owner's example ($7,500 to start, $6,500 from year 15), on the same simulated markets, survival with the row is at least survival without it. With the withdrawal order fixed and conversions off, every market that survives without the row also survives with it.
- **SC-002**: For a row above the starting amount, survival on the same markets is at most survival without it.
- **SC-003**: With no rows, every engine, Optimizer and Strategy Lab result is identical to the results before this feature, including the published Model Info data.
- **SC-004**: In 100% of checked years, the year table's planned withdrawal equals the row in force that year, inflated and prorated as the starting amount is.
- **SC-005**: Every Free request with a row is refused by the server, and every invalid row is refused with an error on that row.
- **SC-006**: A shared scenario with rows reopens with the same rows and the same inputs, and every earlier link version still opens.
- **SC-007**: After Optimize on a plan with rows, every amount differs from what was entered by the same factor (within $1 of rounding), and the run that follows survives in roughly 80-85% of runs, as Optimize's runs do today.

## Assumptions

- The Scenario runner only. The Optimal page solves for one spend and gets no rows. Its hand-off to the runner sends none, and Gordon's guided setup doesn't ask about them.
- The Monthly Withdrawal's label and place at the top of the page don't change.
- Amounts are entered monthly, like the Monthly Withdrawal, and stored yearly in the model as the withdrawal is.
- Rows take effect at the start of a model year, never mid-year (see FR-003).
- The Strategy Lab's households keep one level spend; the lab is not rerun, because no model choice's rule changes.
- Plus has every paid feature but `annuity-gender`, so the new feature is added to Plus and Pro in the tier configuration.
