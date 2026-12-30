# Feature Specification: "Balances as of" date that defaults to the first of the month

**Issue**: #165 (https://github.com/esscott1/MonteCarlo/issues/165)

**Feature Branch**: `feature/165-balances-as-of`

**Created**: 2026-12-30

**Status**: Draft

**Input**: The owner's confirmed summary of 2026-12-30 (in the session that took #165 through gate 0 and gate 1).

- **The problem.** The plan's first input is "Plan start date", filled with January 1, 2027, and its tooltip asks for balances "as you expect them" on that date. Someone still working reads that as "enter what your accounts will be worth when you retire", which they can't know. The simulation already supports the better way: start the plan now, enter current balances, and let the Employment tab say when work ends.
- **What the owner chose.** One date, relabeled "Balances as of" and filled with the first day of the current month, never earlier than January 1, 2027 (the owner's change of 2026-12-30; the issue had asked for today's date). It is both the date of the balances and the start of the plan; there is no separate statement date. The Your Money tab shows the date, and the job's "End date" becomes "Last day of work".
- **What stays.** The simulation, what the pages send and receive, and the dates allowed.

## Clarifications

### Session 2026-12-30

- Q: What should the other sentences that say "plan start date" call it? → A: "the day your plan starts".
- Q: Are the Spanish terms right? → A: Yes, both: "Balances as of" → "Saldos al"; "Last day of work" → "Último día de trabajo".
- Q: What should Model Info say about its table of the Optimizer page's default inputs, measured with a plan starting 1/1/2027? → A: Say it starts 1/1/2027; the figures stay.
- Q: Which date should fill the field (the owner's correction on reviewing the spec)? → A: January 1, 2027 for now. It moves once a month, to the first day of that month.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start from current balances (Priority: P1)

Someone still working opens the Scenario Runner or the Spending Optimizer. The first date reads "Balances as of" and already holds the first day of this month. A hint says the plan starts on that date and to enter balances as they are on it. They type what their accounts hold, and run. Nothing asks them to guess a future balance.

**Why this priority**: It is the reason for the change; without it, a working person can't answer the page's first question.

**Independent Test**: With the visitor's date set to March 15, 2027, open each page. The field is labeled "Balances as of", holds 3/1/2027, and the hint shows under it. A run started without touching the date starts its plan on 3/1/2027. Repeat on 3/31/2027 (still 3/1/2027), 4/1/2027 (now 4/1/2027) and 12/30/2026 (1/1/2027).

**Acceptance Scenarios**:

1. **Given** a visitor whose local date is 3/15/2027, **When** they open either page with nothing else to fill it, **Then** "Balances as of" holds 3/1/2027 and the hint reads "Your plan starts on this date. Enter your account balances as they are on it."
2. **Given** that page, **When** the visitor enters pay of 12,000 a month and a last day of work of 6/30/2031 and runs, **Then** the run's first year is 2027, a partial year from 3/1, and the job pays from 3/1/2027 through 6/30/2031.
3. **Given** a statement dated earlier this year, **When** the visitor sets "Balances as of" to that date, **Then** it is accepted, as it is today.
4. **Given** a visitor whose local date is before 2/1/2027, 2026 included, **When** they open either page, **Then** the field holds 1/1/2027.
5. **Given** a date outside the allowed range, **When** the page or the server refuses it, **Then** the message calls the field "Balances as of".

---

### User Story 2 - The dates that follow the plan start still follow it (Priority: P1)

The job's start date, an annuity's purchase date, the life-phase dates and the year limits have always followed the plan start. They follow the default date when the page opens, and the visitor's date when it changes.

**Why this priority**: A plan starting 3/1/2027 beside a job or annuity still dated 1/1/2027 would be wrong or refused before the visitor had done anything.

**Independent Test**: On a page opened on 3/15/2027, check each following date and limit, then change "Balances as of" and check them again.

**Acceptance Scenarios**:

1. **Given** a page opened on 3/15/2027, **When** the visitor opens the Employment tab, **Then** the job's start date is 3/1/2027.
2. **Given** that page, **When** a Plus visitor adds an annuity on the Scenario Runner, **Then** its purchase date is 3/1/2027.
3. **Given** a job start date the visitor chose, **When** "Balances as of" changes, **Then** the chosen date stays, as it does today.

---

### User Story 3 - A plan from elsewhere keeps its own date (Priority: P1)

Someone opens a shared link made with a plan starting 1/1/2027, or sends the Optimizer's plan to the Scenario Runner. The plan opens with its own date, never the default.

**Why this priority**: Replacing the date would silently change someone's results.

**Independent Test**: Open an existing shared link on a later date and compare every input with the link's; do the same with a hand-off from the Spending Optimizer.

**Acceptance Scenarios**:

1. **Given** a shared link of any version, **When** it is opened on a later date, **Then** "Balances as of" shows the link's date and every other input is as it was before this change.
2. **Given** a Spending Optimizer result, **When** the visitor chooses Run in Scenario Runner, **Then** the Scenario Runner uses the result's date.
3. **Given** a date the visitor entered, **When** the browser brings the page back (back or forward), **Then** the default date does not replace what the browser restored.

---

### User Story 4 - The balances say which day they're for (Priority: P2)

On the Your Money tab, away from the date field, a line above the balances reads "Balances as of" and the date, so the visitor knows which day's figures to enter.

**Why this priority**: The date and the balances are on different tabs; this connects them.

**Independent Test**: Change the date on the Demographics tab, open Your Money and read the line, in English and in Spanish.

**Acceptance Scenarios**:

1. **Given** "Balances as of" holds 3/15/2027, **When** the visitor opens Your Money on either page, **Then** a line above the balances names that date.
2. **Given** the date changes by typing, a shared link, a hand-off or Gordon, **When** Your Money is shown, **Then** the line names the new date.
3. **Given** the date is empty or half typed, **When** Your Money is shown, **Then** no wrong or broken date appears.

---

### User Story 5 - "Last day of work" (Priority: P2)

On the Employment tab, the date that ends the job is called "Last day of work", and its messages use the same words.

**Why this priority**: With the plan starting now, this is the date that says when work ends, so it has to be unmistakable.

**Independent Test**: On both pages, enter pay with no end date, then one before the job's start, then one on the plan's start; read each message.

**Acceptance Scenarios**:

1. **Given** either page, **When** the visitor opens Employment, **Then** the fields read "Start date" and "Last day of work".
2. **Given** pay and no last day, **When** the visitor runs, **Then** the message reads "Enter your last day of work."

### Edge Cases

- **Before 2027** (or a computer clock set wrong): the default is January 1, 2027, a few days ahead for someone opening the page in December 2026.
- **The page stays open into a new month**: the date stays as it was filled when the page loaded.
- **Opened in December 2027 or a later December**: the plan starts December 1, so its first calendar year is one month long. That is how a plan starting that day already works, and it stays.
- **Around midnight at a month's end**: the month is the one of the visitor's own local date, not the server's.
- **A visitor empties the date**: it stays empty and is required, as now; the default isn't put back.
- **A language switch**: the hint, the Your Money line and any message change language; the dates stay.
- **A Free visitor**: gets the same date, hints and default as everyone.

## Requirements *(mandatory)*

### Functional Requirements

**The date**

- **FR-001**: On the Scenario Runner and the Spending Optimizer, the "Plan start date" field MUST be labeled "Balances as of", and messages naming the field MUST use that name.
- **FR-002**: Under the field, both pages MUST show: "Your plan starts on this date. Enter your account balances as they are on it."
- **FR-003**: The Scenario Runner's tooltip on the field MUST say the same and MUST NOT ask for balances "as you expect them".
- **FR-004**: When a page loads and nothing else fills it, the field MUST hold the first day of the current month by the visitor's local date, or January 1, 2027 when that is later. The default therefore changes at most once a month.
- **FR-005**: A date from a shared link, a hand-off from the Spending Optimizer, or the browser restoring the page MUST NOT be replaced by the default.
- **FR-006**: The date written in the page itself MUST stay January 1, 2027, the earliest default.
- **FR-007**: The dates allowed MUST NOT change: from January 1 of the first tax year (or the day after the birthdate, if later) to age 100. Past dates inside that range stay allowed.
- **FR-008**: The range message from the server MUST read "The Balances as of date must be after your birthdate, no earlier than {year}, and before age 100."

**What follows it**

- **FR-009**: Everything that follows the plan start MUST follow the default date when it is filled in, exactly as it follows a typed date: the job's start date, an annuity's purchase date, the life-phase dates and years, the money-arriving year limit, and every date range and age worked out from it.

**Your Money**

- **FR-010**: Both pages MUST show one line above the balances, "Balances as of {date}", which follows the field however it changes and shows no date while the field holds none that is valid.

**Employment**

- **FR-011**: On both pages the job's "End date" MUST read "Last day of work". "Start date" stays.
- **FR-012**: The page's and the server's messages about that date MUST read: "Enter your last day of work."; "Your last day of work must be after the job's start date."; and "Your last day of work must be after the Balances as of date."

**Other text**

- **FR-013**: The Spending Optimizer's introduction MUST name the "Balances as of" date instead of "your plan start date".
- **FR-014**: Every other sentence on the two pages, and every server message, that says "plan start date" MUST say "the day your plan starts" (or the same in that sentence's grammar): the annuity notes and tooltips, the purchase-date message, the horizon and job start tooltips, and the note about an annuity planned for that day.
- **FR-015**: Every new or changed text MUST exist in English and Spanish, with "Saldos al" for "Balances as of" and "Último día de trabajo" for "Last day of work", and the translation review sheet MUST be regenerated.

- **FR-020**: Model Info's introduction to the Optimizer page's default inputs MUST say that plan starts 1/1/2027. Its figures MUST NOT change.

**Unchanged**

- **FR-016**: The simulation, what the pages send and receive (field names included), the shared-link format and the hand-off MUST NOT change. The same inputs MUST give the same results.
- **FR-017**: Gordon's words MUST NOT change here (#122 rewords him), and his guided setup, his example and his setting of the date MUST keep working.

**Tests**

- **FR-018**: No automated test may pass or fail depending on the day it runs. Tests that relied on the 1/1/2027 default MUST set their own date or fix the clock.
- **FR-019**: The browser tests' field inventories and layout baselines MUST cover the new label and lines.

### Key Entities

- **Balances as of date**: one date per plan. The day the entered balances are true, and the day the plan starts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On any day, opening either page and running without touching a date gives a plan that starts on the first of that month (January 1, 2027 until February 2027), with no date error; every visitor in the same month gets the same start.
- **SC-002**: No text on either page's inputs asks a visitor for an expected or future balance.
- **SC-003**: Every existing shared link and hand-off opens with all its inputs identical to before.
- **SC-004**: For the same inputs, results are identical before and after the change.
- **SC-005**: No automated test changes its result with the day it runs, and tests check the default with the page's clock at no fewer than three dates: one in 2026, one in the middle of a month in 2027 and one in a later year.
- **SC-006**: Every visible string on both pages has its Spanish.
- **SC-007**: Outside Gordon's own words, no text a visitor can see says "plan start date".

## Assumptions

- #164 (the wording it builds on) has merged.
- Outside this change: "Plan through age" (#166), life phases and events (#167), the stop-work solver (#163), and Gordon's wording (#122). #163 also touches the job's last day; whichever merges second takes the other's changes.
- "Years after the plan starts" and similar phrases stay: the hint under the date says the plan starts on it.
- The job's end date is also called "Last day of work" where a server message names the field; the tooltip already says it's the last day worked.
- The default birthdate and the other defaults stay. The default household's age and first partial year therefore move once a month, and so do its results.
- The Strategy Lab keeps its own fixed 1/1/2027 household, so its published figures don't move and no lab rerun is needed.
- The Balance chart's example, shown before the first run, is unchanged.
