# Feature Specification: Money arriving later, and several owned annuities

**Issue**: #114 (https://github.com/esscott1/MonteCarlo/issues/114)

**Feature Branch**: `feature/114-money-arrivals`

**Created**: 2026-12-08

**Status**: Draft

**Input**: The owner's confirmed summary of issue #114. Up to 3 "money arriving" rows (amount, years after retiring, and a kind: After-tax into Brokerage, or Tax Deferred into Tax Deferred) replace the single Inheritance box on the Scenario runner and the Optimal page. The Scenario runner holds up to 3 owned annuities, each pre-tax or after-tax, SPIA or DIA with its own start date, investment, payment and COLA. Results, shared links and Gordon's guided setup carry the new inputs, and old links still open. It is for Plus visitors (the `inheritance` and `annuity`/`annuity-cola` features); Free keeps today's locks. Buying annuities with arriving money is issue #115, which this one blocks. A household with one after-tax inheritance and at most one annuity must get bit-identical results to today.

## Clarifications

### Session 2026-12-08

- Q: When a money-arriving row's years after retiring fall past the end of the horizon, should the app refuse it or accept it and note that it never arrives? → A: Refuse it, on the page and the server, even when it comes from an old shared link.
- Q: How should a Free visitor see the money-arriving rows? → A: One row, locked (amount 0, After-tax, the default year) with the Plus badge, and no Add button, as the Inheritance box is today.
- Q: How should the results tell several owned annuities apart? → A: Numbered only, "Annuity 1", "Annuity 2", "Annuity 3", in the order of the Annuity tab's rows.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Money that arrives later, of either kind (Priority: P1)

A Plus visitor expects money after retiring: an inheritance of $1,000,000 in year 10, and a $300,000 pension rolled into an IRA in year 3. On the Scenario runner (or the Optimal page) they enter each as its own row: the amount, the years after retiring, and whether it is after-tax or Tax Deferred. The run deposits each one in its year into the right account, and the results show when each arrived and where it went.

**Why this priority**: today only one after-tax amount can be entered, so households with a later rollover, or with more than one expected sum, can't be modelled at all. It is also the model that issue #115's purchases build on.

**Independent Test**: on the Scenario runner, enter an after-tax row and a Tax Deferred row in different years, run, and check the year table and summary: each amount lands in its year, the after-tax one in Brokerage as basis and the Tax Deferred one in Tax Deferred, which later withdrawals draw and tax as ordinary income.

**Acceptance Scenarios**:

1. **Given** the defaults (one after-tax row of $1,000,000 in year 10), **When** the visitor runs, **Then** the results are exactly what today's page gives for a $1,000,000 inheritance in year 10.
2. **Given** a Tax Deferred row of $300,000 in year 3, **When** the visitor runs, **Then** the Tax Deferred balance rises by $300,000 at the end of the year that is 3 years after the retirement year, adds no basis anywhere, and later withdrawals of it are taxed as ordinary income, subject to the 59½ rule and RMDs like any Tax Deferred money.
3. **Given** three rows, **When** the visitor tries to add a fourth, **Then** the page doesn't offer it. **And when** they remove a row, **Then** the run no longer includes it.
4. **Given** a row whose years after retiring fall past the end of the horizon, **When** the visitor runs, **Then** the page and the server refuse it with a message naming the row.
5. **Given** the Optimal page with the same rows, **When** the visitor runs Find optimal, **Then** the Optimizer includes every row in its markets. **And** "Run in Scenario runner" carries every row to the runner.

---

### User Story 2 - Several owned annuities (Priority: P2)

A Plus visitor already owns a pre-tax SPIA bought inside an IRA, paying $1,500 a month from retirement, and an after-tax DIA bought with $250,000 of savings, paying $2,200 a month from age 70 with a COLA. On the Scenario runner's Annuity tab they add one row for each, with their own type, start date, investment, payment, tax treatment and COLA. The run pays and taxes each one on its own terms, and the results show each one.

**Why this priority**: households often hold more than one annuity, with different tax treatment and start dates. Entering only one, or adding them together, gets both the income timing and the taxes wrong.

**Independent Test**: add two annuities with different start dates and tax treatment, run, and check each year's Withdrawal column: one annuity line each, the pre-tax one fully taxable, and the after-tax one taxable only above its basis recovery.

**Acceptance Scenarios**:

1. **Given** no annuities, **When** the visitor opens the Annuity tab, **Then** it offers **Add annuity**, and a run includes no annuity income.
2. **Given** one annuity entered as today's single annuity would be, **When** the visitor runs, **Then** the results are exactly what today's page gives for that annuity.
3. **Given** a pre-tax SPIA and an after-tax DIA starting later, **When** the visitor runs, **Then** each year's annuity income is the sum of the annuities paying that year. **And** the year table lists each one with its own payments and tax. **And** the DIA pays nothing before its start date.
4. **Given** an annuity row, **When** the visitor ticks its COLA, **Then** that row's payment is priced at 90% rising 2% a year, exactly as today, without touching the other rows.
5. **Given** an annuity row set to SPIA, **When** the visitor looks at it, **Then** the suggested SPIA rate and **Use this rate** apply to that row's investment and payment.
6. **Given** three annuity rows, **When** the visitor looks for **Add annuity**, **Then** it isn't offered.

---

### User Story 3 - Links and Gordon carry the new inputs (Priority: P3)

A visitor shares a scenario with two arrivals and two annuities, and the person who opens the link sees exactly those inputs and the same kind of run. Someone opening a link made before this change still gets that scenario. Gordon's guided setup asks about an inheritance in years after retiring and fills the first row.

**Why this priority**: shared links and Gordon are how scenarios travel and how new visitors set one up. They must not lose or misread the new inputs, and old links must not break.

**Independent Test**:
- Share a scenario with several rows of each kind and open the link in a fresh tab: every row comes back.
- Open a link made before this change: its inheritance appears as one after-tax row, and its annuity as one annuity row.
- Go through Gordon's setup with an inheritance: the first money-arriving row is filled as after-tax.

**Acceptance Scenarios**:

1. **Given** a scenario with up to 3 money-arriving rows and up to 3 annuities, **When** its link is opened, **Then** the form shows the same rows and runs.
2. **Given** a link made before this change with an inheritance and an annuity, **When** it is opened, **Then** the inheritance is one after-tax row and the annuity one annuity row, and the run matches what that link gave before.
3. **Given** a link made before this change whose inheritance arrives after the plan ends, **When** it is opened, **Then** the form is filled but the run is refused with the same message as a row typed in the form, naming the row.
4. **Given** a Free visitor opening a link that has money arriving or annuities, **When** the page loads, **Then** it behaves as today: the visitor is offered Plus, or continues with those inputs held at their Free values.
5. **Given** Gordon's setup, **When** it asks about an inheritance, **Then** it asks for the years after retiring and fills the first row as after-tax.

---

### Edge Cases

- **Two rows in the same year** both arrive. Each goes to its own account; two after-tax rows add together.
- **A row with an amount of 0** has no effect. Free visitors' rows are held at 0, as the inheritance is today.
- **A Tax Deferred arrival before 59½** can't be withdrawn until the 59½ rule allows, like any Tax Deferred money. It counts toward the next year's RMD, because it arrives at the end of its year.
- **A Tax Deferred arrival with Roth conversions allowed** can be converted like any other Tax Deferred money.
- **An arrival in the final model year** is deposited at the end of that year and only counts in the ending balance.
- **An arrival after the plan ends** (years after retiring past the horizon) is refused by the page and the server with a message naming the row, including when it comes from an old shared link; today such an amount is silently ignored. A row of $0 is no arrival, so its year isn't checked: a Free visitor's locked row keeps its default year whatever the horizon.
- **A DIA row** keeps today's rule: its start date is at least two years from today. Another row's start date doesn't affect it.
- **A scenario that owns any annuity** gets no annuity purchase from the runner's Optimize button, as today.
- **The Optimizer's purchase on the Retire On date** never uses a Tax Deferred arrival, because that money hasn't arrived yet.
- **A link carrying a row the visitor's tier can't use** (Plus) behaves as a locked input does in a link today.
- **The Optimal page and its hand-off.** The Optimal page has no owned annuities, as today. An annuity its Optimizer decides to buy reaches the runner as one annuity row.

## Requirements *(mandatory)*

### Functional Requirements

**Money arriving**
- **FR-001**: The Scenario runner and the Optimal page MUST let a visitor enter up to 3 money-arriving rows, each with an amount (0 or more), the years after retiring (0 up to the last year of the horizon), and a kind (After-tax or Tax Deferred). These rows replace the single Inheritance box.
- **FR-002**: An after-tax arrival MUST be deposited into Brokerage, as both balance and basis, at the end of the model year that many years after the retirement year. This is exactly how today's inheritance arrives.
- **FR-003**: A Tax Deferred arrival MUST be deposited into the Tax Deferred balance, with no basis, at the end of that same model year. From then on it MUST behave like any other Tax Deferred money: the 59½ rule, RMDs, withdrawal order, Roth conversions and ordinary-income tax.
- **FR-004**: The first row MUST default to $1,000,000 after-tax in year 10. Labels and Gordon MUST say "years after retiring".

**Owned annuities**
- **FR-005**: The Scenario runner MUST let a visitor own up to 3 annuities. Each has its own SPIA or DIA type (a DIA with its own start date), monthly payment, investment, pre-tax or after-tax treatment, and COLA. Each MUST be paid and taxed as today's single annuity is.
- **FR-006**: Each year's annuity income and its tax MUST be the sum of every owned annuity paying that year, stacked on top of Social Security as today.
- **FR-007**: Today's per-annuity behaviour MUST apply to each row on its own: COLA pricing, the suggested SPIA rate with **Use this rate**, the DIA start-date rule, the footnotes, and the hand-off note's sale-tax line.

**Results**
- **FR-008**: The year table MUST show each owned annuity's income in its own line, labelled by number only ("Annuity 1", "Annuity 2", "Annuity 3", in the Annuity tab's row order; with a single annuity, just "Annuity" as today). It MUST note each money arrival in its year, with the amount and the account it went to.
- **FR-009**: The results summary MUST name every money arrival and every owned annuity, whether or not any runs fail.

**Shared links, hand-off and Gordon**
- **FR-010**: Shared scenario links MUST carry every money-arriving row and every owned annuity, in a new link version.
- **FR-011**: Links made before this change MUST still open. Their inheritance becomes one after-tax row, and their annuity becomes one annuity row.
- **FR-012**: The Optimal page's "Run in Scenario runner" and the runner's Optimize button MUST carry every money-arriving row. Any annuity the Optimizer bought MUST arrive as one annuity row.
- **FR-013**: Gordon's guided setup MUST fill the first money-arriving row as after-tax and ask for the years after retiring.

**Access and validation**
- **FR-014**: Money-arriving rows MUST need the `inheritance` feature, owned annuities the `annuity` feature, and a COLA the `annuity-cola` feature. The server MUST refuse a Free visitor's request carrying a non-zero arrival, an annuity or a COLA, and the page MUST hold those inputs at their Free values, as today. A Free visitor MUST see one money-arriving row, locked at amount 0, After-tax and the default year, with the Plus badge and no **Add** button.
- **FR-015**: The server MUST refuse, with a message naming the field and row:
  - more than 3 money-arriving rows or more than 3 annuities;
  - a negative amount;
  - years after retiring beyond the horizon;
  - an unknown kind;
  - any annuity input today's rules refuse.

**Unchanged**
- **FR-016**: The Optimizer MUST include every money-arriving row in the markets it simulates. It MUST NOT buy annuities with arriving money (that is #115): it buys at most one annuity, on the Retire On date, as today. The Free teaser MUST be unchanged.
- **FR-017**: For a household with one after-tax arrival and at most one annuity, every result MUST be bit-identical to today's: the Scenario runner's runs for the same seed, the Optimizer's result, and the Strategy Lab's numbers.
- **FR-018**: Every new visible text MUST be in English and Spanish.

### Key Entities

- **Money arrival**: an amount that arrives after retirement. It has the amount, the number of years after the retirement year it arrives (at that year's end), and its kind: After-tax (into Brokerage as basis) or Tax Deferred (into Tax Deferred, no basis). A scenario has 0 to 3.
- **Owned annuity**: an income annuity the household already holds, so its cost isn't taken from the balances. It has the monthly payment, the first payment date (the Retire On date for a SPIA, or its own date for a DIA), the investment (its basis when after-tax, 0 when pre-tax) and its COLA. A scenario has 0 to 3.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A visitor can enter a household with two arrivals of different kinds and two annuities with different start dates, and run it, in under 3 minutes without help.
- **SC-002**: For today's default household and every existing seeded test household (one after-tax inheritance, at most one annuity), the results match today's to the last digit, and so do the Optimal page's default recommendation and the Strategy Lab's published numbers.
- **SC-003**: 100% of the links made before this change that the test suite pins open to the same inputs, and give the same run, as before, except a link whose inheritance arrives after the plan ends, which is now refused (Clarifications).
- **SC-004**: A Tax Deferred arrival of X raises the Tax Deferred balance by exactly X at the end of its year, and adds nothing to any basis.
- **SC-005**: In every simulated year, the year's withdrawals less its taxes still equal the money the year used, with several annuities and both kinds of arrival.
- **SC-006**: The Optimal page's default request takes no more than 5% longer than today.

## Assumptions

- **Amounts are entered in nominal dollars** (not inflated), as today's inheritance is.
- **"Years after retiring" counts from the retirement's calendar year,** as today's inheritance does. Year 0 is the retirement year, and the money arrives at the end of that model year.
- **A Tax Deferred arrival is the household's own Tax Deferred money,** such as a rollover. Inherited-IRA rules (the 10-year rule, a beneficiary's RMDs) are not modelled.
- **Arrivals are certain.** There's no probability of them not happening.
- **The Optimal page gains no owned-annuity inputs;** its Annuity tab still shows only what its Optimizer decided.
- **The Strategy Lab keeps one after-tax inheritance per household.** Its numbers don't change, though its engine fingerprint may (it covers the year report's shape), so the next lab run starts fresh.
- **A Free visitor's Annuity tab** shows **Add annuity** locked, with the Plus badge, as today's Include checkbox is.
- **The Free/Plus feature ids don't change.** The `inheritance` feature now covers every money-arriving row.
