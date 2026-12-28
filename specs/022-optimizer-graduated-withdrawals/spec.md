# Feature Specification: Graduated withdrawals on the Optimizer, as monthly changes (Plus)

**Issue**: #156 (https://github.com/esscott1/MonteCarlo/issues/156)

**Feature Branch**: `feature/156-optimizer-graduated-withdrawals`

**Created**: 2026-12-28

**Status**: Draft

**Input**: The owner's confirmed summary of 2026-12-28.
- **The tab.** The Optimizer page gets a **Graduated Withdrawals** tab, for Plus only.
- **The rows.** Each row is a **monthly change** in today's dollars, plus or minus, starting in a year after the plan starts. Changes **build on each other**: each one adds to or subtracts from the amount in force before it.
- **The answer.** The Optimizer finds the most that can be spent at the start, and every change stays **exactly the dollars entered**. Example: −$1,000 a month from year 8 (Medicare at 65 replaces private health insurance), then another −$1,000 a month from year 18 (the mortgage is paid off). If the start found is $8,800, the plan is $8,800, then $7,800 from year 8, then $6,800 from year 18.
- **The hand-off.** Run in Scenario runner gives the runner the plan as monthly totals in its existing Graduated Withdrawals rows.
- **Unchanged.** The Scenario runner, its Graduated Withdrawals tab and its Optimize button, which keeps scaling changes by a percentage.

## Clarifications

### Session 2026-12-28

- Q: After Find optimal, should the recommendation card list each change's monthly amount, or only the starting spend? → A: The starting spend, then one line per change with its monthly amount, calendar year and age.
- Q: Should each row show where spending stands? → A: Both: the running change from the starting spend while editing ("start − $2,000 a month"), and the monthly amount it gives once there's a result ("$6,800 a month").
- Q: If the savings add up to more than the starting spend found, what should happen? → A: Both: that year spends $0 (the card and row show $0 a month), and a message under the result says the savings exceed the starting spend from that year on.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find the starting spend with planned savings later (Priority: P1)

A Plus visitor on the Optimizer adds two changes on the Graduated Withdrawals tab: −$1,000 a month from year 8 and −$1,000 a month from year 18. They press Find optimal. The card shows the most they can spend at the start. In every simulated market the Optimizer tried, spending was that start until year 8, $1,000 less from year 8, and $2,000 less from year 18, each in today's dollars and inflated to its year.

**Why this priority**: This is the feature: people know about costs that will go away (or arrive) and want the starting spend that accounts for them.

**Independent Test**: Run the Optimizer with the two changes, then run the Scenario runner on the result's plan (start and monthly totals). Every year's planned withdrawal matches start + the changes in force, and survival lands near the target range's midpoint.

**Acceptance Scenarios**:

1. **Given** changes of −$1,000 from year 8 and −$1,000 from year 18, **When** the visitor finds the optimum and it starts at S a month, **Then** the plan's monthly spending is S through year 7, S − $1,000 for years 8 to 17, and S − $2,000 from year 18, in today's dollars.
2. **Given** the same inputs without the changes, **When** both are optimized on the same markets, **Then** the starting spend with the savings is the same or higher.
3. **Given** a change of +$1,500 (a cost that starts later), **When** the same comparison is made, **Then** the starting spend with it is the same or lower.
4. **Given** the starting spend found, **When** the visitor reads the plan, **Then** each change is exactly the dollars entered, whatever the start: no change is scaled by a percentage.

---

### User Story 2 - Hand the plan to the Scenario runner (Priority: P1)

After a result, the visitor presses Run in Scenario runner. The runner opens with the Monthly Withdrawal set to the starting spend found, and its Graduated Withdrawals tab holds one row per change, each the monthly total in force from that year (start + every change up to it), with the same years.

**Why this priority**: The runner is where the visitor sees the year-by-year detail of the plan the Optimizer found.

**Independent Test**: Hand a result with two changes to the runner and read its tab: the totals and years match the Optimizer's plan, and the run uses them.

**Acceptance Scenarios**:

1. **Given** a result starting at $8,800 with changes of −$1,000 in year 8 and −$1,000 in year 18, **When** the visitor presses Run in Scenario runner, **Then** the runner's Monthly Withdrawal is $8,800 and its rows are $7,800 from year 8 and $6,800 from year 18.
2. **Given** a result without changes, **When** the visitor hands it over, **Then** the runner has no withdrawal-change rows, as today.
3. **Given** the runner after a hand-off, **When** the visitor presses the runner's own Optimize, **Then** it behaves as it does today (it scales the rows by a percentage); this feature doesn't change it.

---

### User Story 3 - Enter and check the changes (Priority: P2)

The visitor adds, edits and removes changes on the tab, choosing each one's start by its year count or by its date, as on the Scenario runner. Each row shows the age on the day it starts and, as a reminder of how changes build, the running change from the starting spend ("start − $2,000 a month"). After a result, each row also shows the monthly amount it gives with the start found.

**Why this priority**: Entering the plan correctly matters, but the Optimizer's answer (stories 1 and 2) is the value.

**Independent Test**: Add, edit and remove rows, and check what each row shows before and after a result.

**Acceptance Scenarios**:

1. **Given** no changes (the default), **When** the visitor opens the tab, **Then** it says there are none and offers to add one, up to 5.
2. **Given** a row, **When** the visitor types a year count, **Then** its date shows January 1 of that year, and a typed or picked date sets the year count, as on the Scenario runner.
3. **Given** changes of −$1,000 (year 8) and −$1,000 (year 18), **When** the visitor reads the year-18 row before a run, **Then** it shows a running change of −$2,000 a month from the starting spend.
4. **Given** a result starting at $8,800, **When** the visitor reads the year-18 row, **Then** it also shows $6,800 a month.
5. **Given** two changes in the same year, or a year outside the plan, **When** the visitor presses Find optimal, **Then** the search doesn't start, the tab opens and the rows are flagged with the reason.

---

### User Story 4 - The card shows the whole plan (Priority: P2)

The recommendation card shows the starting monthly spend as today, then one line per change: the monthly amount from that year, its calendar year and the age then.

**Why this priority**: With changes, the start alone isn't the plan.

**Independent Test**: Optimize with changes and read the card's lines against the plan.

**Acceptance Scenarios**:

1. **Given** a result starting at $8,800 with two changes, **When** the card shows, **Then** it lists $7,800 a month from year 8 and $6,800 a month from year 18, each with its calendar year and age.
2. **Given** a result without changes, **When** the card shows, **Then** it is exactly as today.

---

### User Story 5 - Free visitors (Priority: P3)

A Free visitor sees the tab with the Plus badge, its controls locked, as other Plus inputs are. A request with changes from a Free visitor is refused by the server.

**Why this priority**: Paid features are enforced in one place, and Free sees what Plus adds.

**Independent Test**: As Free, open the tab (locked, badged) and send a request with changes (refused, with the changes' field named).

**Acceptance Scenarios**:

1. **Given** a Free visitor, **When** they open the tab, **Then** the controls are locked and the Plus badge shows.
2. **Given** a Free visitor's request with any change, **When** it reaches the server, **Then** it is refused as other locked Plus inputs are.
3. **Given** a visitor who loses Plus while the tab holds changes, **When** the page updates, **Then** the changes are cleared, as on the Scenario runner.

### Edge Cases

- **Spending below $0.** If the changes take a year's spending below $0 at a starting spend the Optimizer tries, that year spends $0. The plan shown never shows a negative amount: with the start found, such a year shows $0 a month on the card and its row, and a message under the result says the savings exceed the starting spend from that year on.
- **Changes that cancel.** +$1,000 then −$1,000 is allowed: the plan returns to the start.
- **A change of $0.** Allowed and has no effect; it still counts toward the 5.
- **Rows out of order.** Each change takes effect in its own year, and changes build in year order, not page order.
- **The plan start or horizon moves.** Rows keep their dates and recount their years, and a row now outside the plan is flagged, as on the Scenario runner.
- **Other Optimizer options.** The survival range, letting the Optimizer choose the mix, the number of simulated markets, annuity purchases and the job all work with changes: every one of them judges the plan with the changes applied.
- **The claiming-age table.** Its spends are starting spends for each claiming age, with the same changes applied.
- **No changes.** Every result, stream and step count is exactly what it is today.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Optimizer page MUST have a Graduated Withdrawals tab, for visitors with the graduated-withdrawals feature (Plus), placed between Employment and Annuity as on the Scenario runner.
- **FR-002**: The tab MUST hold 0 to 5 changes, none by default. Each change MUST be a monthly amount in today's dollars that may be negative, zero or positive, and a start year from 1 to the plan's last model year, at most one change per year.
- **FR-003**: Each change's start MUST be enterable as a year count or as a date, kept in step and starting on January 1 of its year, with the same ranges and messages as the Scenario runner's withdrawal changes.
- **FR-004**: Changes MUST build on each other in year order: the planned monthly spending in a year is the starting spend plus every change whose year has come, never below $0.
- **FR-005**: The Optimizer MUST find the starting spend with every change applied at exactly its entered dollars, for every starting spend it tries, at every stage of its search (claiming ages, withdrawal order and conversion line, annuity purchases, the mix, the survival check).
- **FR-006**: Spending amounts MUST be inflated from today's dollars to each year exactly as the starting spend is.
- **FR-007**: Each row MUST show the age on its start date and the running change from the starting spend; after a result, it MUST also show the monthly amount it gives with the start found. Once the changes are edited, the amounts from the last result MUST no longer show until the next result, since they no longer describe the rows.
- **FR-008**: The recommendation card MUST list, under the starting spend, each change's resulting monthly amount, year, calendar year and age.
- **FR-008a**: When the start found plus the changes falls below $0 in any year, that year MUST spend $0, show $0 a month on the card and its row, and the result MUST carry a message naming the first such year and saying the savings exceed the starting spend from then on.
- **FR-009**: Run in Scenario runner MUST set the runner's Monthly Withdrawal to the starting spend found and fill its withdrawal-change rows with each change's monthly total (rounded to whole dollars) and year.
- **FR-010**: The server MUST validate the changes (count, years, one per year) and refuse them with a field-keyed error, and MUST refuse any change from a visitor without the graduated-withdrawals feature.
- **FR-011**: The Scenario runner, its Graduated Withdrawals tab, its Optimize and Optimize Social Security buttons, shared links, Gordon, the Strategy Lab and Model Info MUST behave exactly as before. The one change on the runner's side is receiving the hand-off's rows (FR-009); a hand-off without them clears the rows as today.
- **FR-012**: With no changes, every Optimizer result, stream and step count MUST be exactly what it is today.
- **FR-013**: All new visible text MUST be in English and Spanish.

### Key Entities

- **Withdrawal change (Optimizer)**: a monthly amount in today's dollars (negative, zero or positive) and a start year; it adds to the spending in force from January 1 of that year.
- **Spending plan**: the starting monthly spend plus the changes; gives each year's planned monthly spending (start + changes so far, at least $0).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a plan with changes, the spending the Optimizer judges in each year equals the starting spend plus the changes in force, to the dollar, at every starting spend it tries.
- **SC-002**: On the Optimizer page's default inputs, a plan of savings only (negative changes) gives a starting spend no lower than the same inputs without them, and a plan of costs only (positive changes) no higher, to within the search's $100 precision. (With conversions on, lower spending can change the conversions and the app's choice of order, so this is checked on those inputs rather than promised for every household.)
- **SC-003**: Handing a result with changes to the Scenario runner and running it gives survival near the target range's midpoint, as a hand-off without changes does today (the runner's 99 random runs land near, not exactly on, it).
- **SC-004**: Finding the optimum with changes takes no more than 5% longer than the same inputs without them. *(Measured: changes of $0 cost nothing (ratio 0.99); the example changes take 9-12% longer because they make a different plan with a harder search. The owner accepted this on 2026-12-28.)*
- **SC-005**: With no changes, every Optimizer result is identical to today's, byte for byte.

## Assumptions

- The Scenario runner's withdrawal changes stay monthly totals that its Optimize scales by a percentage; the Optimizer page's changes are a different, additive kind, by the owner's decision.
- Changes start on January 1 of their year (spec 020's rule), so a Medicare change lands on the January 1 nearest the 65th birthday, not the birthday month.
- Amounts are in today's dollars and inflated like all spending. A fixed-dollar cost such as a mortgage payment shrinks in today's dollars over time; the visitor enters its value in today's dollars.
- The Free Optimizer teaser is unchanged: Free visitors can't send changes, so it never involves them.
- No choice about which account pays for spending or taxes changes, so the Strategy Lab needs no rerun.
