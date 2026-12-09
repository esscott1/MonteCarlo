# Feature Specification: The Optimizer buys annuities with money that arrives later

**Issue**: #115 (https://github.com/esscott1/MonteCarlo/issues/115)

**Feature Branch**: `feature/115-optimizer-arrival-annuities`

**Created**: 2026-12-08

**Status**: Draft

**Input**: The owner's confirmed summary of issue #115.
- **The new purchase.** The Optimizer, which finds the monthly spend that survives 80–85% of simulated markets, may buy an annuity with money that arrives later, as well as on the Retire On date with today's balances.
  - Each money-arriving row (from #114) is a chance to buy on January 1 after the year the money arrives, paid only from that money.
  - The rate is today's SPIA table at the age on the purchase date. Tax Deferred money buys a pre-tax annuity, after-tax money an after-tax one.
- **What doesn't block it.** Annuities the scenario already owns or plans no longer prevent purchases; the plan can hold up to three in all.
- **Keeping a purchase.** A purchase is kept only if it raises the 82.5% spend.
- **Showing it.** The Optimal page lists every purchase. The Scenario runner receives arrival purchases as planned purchases paid with that money-arriving row.
- **Unchanged.** The Free teaser. Results with no money arriving and no annuity are identical to today's.
- **Audience and limits.** For Plus visitors. SPIAs only.

## Clarifications

### Session 2026-12-08

- Q: How should the Optimizer's purchases from arriving money reach the Scenario runner? → A: As planned purchases paid with that money-arriving row (the runner's "Paid with: Money arriving N"), not as owned annuities with the arrival lowered.
- Q: Should annuities the scenario already owns or plans stop the Optimizer from buying more? → A: No. The Optimizer considers buying additional annuities.
- Q: Is it acceptable that the Optimal page's default (one arrival) goes from 46 to 65 checks, about 0.8 s more on 12 cores? → A: Yes.
- Q: Which annuities may the Optimizer buy? → A: SPIAs only, level or with the COLA, as today.
- Q: What rate does a purchase years in the future get? → A: Today's payout rate at the household's age on the purchase date (no safety margin). The page says plainly that a purchase years away may get a different rate.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The Optimizer buys an annuity when money arrives (Priority: P1)

A Plus visitor on the Optimal page expects a $1,000,000 inheritance 10 years after retiring.
- **Today:** the Optimizer can only consider an annuity bought on the Retire On date with today's balances, so the inheritance can never become income.
- **With this feature:** it also considers buying a SPIA with part or all of the inheritance on January 1 after it arrives, priced at the household's age then. It keeps the purchase if it raises the monthly spend that survives 82.5% of markets.

The card lists what it decided, and the money-arriving row shows what is left of the money.

**Why this priority**: it is the request. A household whose wealth comes later, through an inheritance, a home sale or a rollover, can't otherwise see whether turning that money into guaranteed income lets it spend more.

**Independent Test**: on the Optimal page, as Plus, keep the default money-arriving row ($1,000,000 after-tax in year 10) and press Find optimal. The progress counts the extra checks. When a purchase from the arrival helps, the card names:
- its date (January 1 after the arrival);
- the money it was paid with (money arriving 1);
- the amount and monthly payment;
- the spend without and with it.

The arrival row is lowered by the amount, with a note.

**Acceptance Scenarios**:

1. **Given** the Optimal page's defaults with one $1,000,000 after-tax arrival 10 years after a 2027 retirement, **When** the visitor finds the optimal plan, **Then** the Optimizer considers buying a SPIA on January 1, 2038 with that money, in $100,000 steps up to the full amount, level and with the COLA, at the payout rate for the household's age on that date.
2. **Given** a purchase from the arrival raises the 82.5% monthly spend, **When** the result shows, **Then** the card lists it:
   - its purchase date and the money that paid for it;
   - the amount and monthly payment, and whether it has the COLA;
   - that it is after-tax (its investment comes back tax-free);
   - the 82.5% spend without and with it.
3. **Given** no purchase from the arrival raises the 82.5% spend, **When** the result shows, **Then** no arrival purchase is listed and the arrival row is unchanged.
4. **Given** a Tax Deferred arrival (a rollover), **When** the Optimizer buys with it, **Then** the annuity is pre-tax: every payment is ordinary income. The rate is the same as for after-tax money on that date.
5. **Given** the card shows an arrival purchase, **When** the visitor presses Find optimal again, **Then** the arrival row's full amount is used again, and the Optimizer decides afresh (it never buys twice).

---

### User Story 2 - The purchases carry over to the Scenario runner (Priority: P1)

The visitor presses **Run in Scenario runner** on the Optimizer's result. The runner opens with every annuity the Optimizer decided on:
- one bought on the Retire On date with balances, as today;
- each bought with money arriving, as a **planned purchase paid with that money-arriving row**.

The money-arriving rows keep their full amounts: the planned purchase takes its price from the money as it arrives, as #114 already models. The runner's own **Optimize** button fills the form the same way.

**Why this priority**: a recommendation the visitor can't run and inspect year by year is only half useful. Carrying it as a planned purchase means the runner shows the purchase in its year, from the right money, with the right taxes.

**Independent Test**: after a result with an arrival purchase, press Run in Scenario runner. On the Annuity tab, a row reads:
- **Paid with:** Money arriving 1, bought on January 1 after it arrives;
- the Optimizer's investment, monthly payment and COLA.

The arrival row shows its full amount. The run's year table notes the purchase in the arrival's year, and its survival lands near 82.5%.

**Acceptance Scenarios**:

1. **Given** a result with a purchase on the Retire On date and one from money arriving 1, **When** the visitor presses Run in Scenario runner, **Then** the Annuity tab holds two rows:
   - the first as today's hand-off fills it;
   - the second paid with Money arriving 1, with the Optimizer's amount, payment and COLA.
2. **Given** that hand-off, **When** the runner runs, **Then** each arrival purchase is noted in its arrival's year and the money deposited is what is left after it.
3. **Given** the Scenario runner's own Optimize, **When** its result includes an arrival purchase, **Then** the runner's form is filled the same way and the hand-off note names each purchase.

---

### User Story 3 - Annuities already in the plan don't stop more purchases (Priority: P2)

A Plus visitor's scenario on the Scenario runner already owns an annuity, or plans one. Today the runner's Optimize then buys nothing. With this feature it considers further purchases, on the Retire On date and with money arriving, as long as the plan would hold no more than three annuities in all (the runner's limit).

**Why this priority**: households often already own an annuity, and that is no reason to stop looking for more guaranteed income when it would raise the spend.

**Independent Test**: on the Scenario runner, add one owned annuity and press Optimize. The progress counts the purchase checks, and a purchase that raises the spend is added as a second row beside the owned one, which is unchanged. With three annuities already entered, Optimize considers no purchase.

**Acceptance Scenarios**:

1. **Given** a scenario that owns one annuity, **When** the visitor presses Optimize, **Then** the Optimizer weighs purchases as it would with none. The owned annuity is kept as income, as entered.
2. **Given** a scenario with three annuities, owned or planned, **When** the visitor presses Optimize, **Then** no purchase is weighed and the progress counts only the claiming ages.
3. **Given** a scenario with two annuities and two money-arriving rows, **When** the Optimizer would keep purchases from both arrivals, **Then** it keeps only as many as bring the plan to three, in date order.
4. **Given** a scenario whose planned purchase already spends part of money arriving 1, **When** the Optimizer weighs a purchase from that arrival, **Then** it considers only what is left of it.

---

### Edge Cases

- **Too old**: an arrival whose purchase date falls when the household is over 80 (the payout table's limit) offers no purchase, and its checks aren't counted.
- **Too late**: an arrival whose purchase date (January 1 after it arrives) is on or after the end of the plan offers no purchase.
- **Too little**: an arrival of less than $100,000, or nothing left after the scenario's planned purchases, offers no purchase.
- **Same year**: two arrivals in the same year are separate chances on the same day, each paid only from its own money.
- **Order**: purchases are weighed in date order, the Retire On date first, each on top of the best plan found so far. A later purchase can't change an earlier decision.
- **Retire On purchase**: still uses only today's balances, as today. Arriving money, Tax Deferred or after-tax, never pays for it.
- **Purchases switched off**: when the visitor unticks "Consider buying an annuity" (Plus), no purchase is weighed, from balances or from arriving money.
- **COLA and gender**:
  - The COLA option is weighed for arrival purchases exactly when it is for the Retire On purchase (the `annuity-cola` feature).
  - A Pro visitor's gender sets the rate for every purchase.
- **Free visitors**: their money-arriving row is locked at 0, so no arrival purchase is ever weighed. The Free teaser (its range and its "Consider buying an annuity" line) is unchanged.
- **Closing the page mid-run**: the extra checks stop with everything else when the visitor leaves.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Optimizer MUST treat each money-arriving row with money left to spend as a purchase opportunity on January 1 after the model year it arrives, as long as:
  - that date is before the plan ends;
  - the household is no older than 80 on it.
- **FR-002**: An arrival purchase MUST be paid only from that arrival's money, in $100,000 steps up to what is left of it, and it lowers the money deposited by the amount spent.
- **FR-003**: An arrival purchase MUST be a SPIA paying from its purchase date. Its monthly payment is the purchase amount × today's best SPIA payout per $100,000 at the household's age on the purchase date ÷ 100,000 (with the COLA, the same first-year reduction and yearly increase as today's purchases).
- **FR-004**: Tax Deferred arriving money MUST buy a pre-tax annuity (every payment ordinary income). After-tax arriving money MUST buy an after-tax one (its investment is its tax basis). Both use the same rate.
- **FR-005**: The Retire On purchase MUST be weighed exactly as today and paid only from today's balances. It never uses arriving money.
- **FR-006**: Purchases MUST be weighed one opportunity at a time in date order, each on top of the best plan found so far. A purchase MUST be kept only when it raises the 82.5% monthly spend.
- **FR-007**: Annuities the scenario already owns or plans MUST NOT prevent purchases. The Optimizer MUST NOT weigh a purchase that would bring the plan above three annuities.
- **FR-008**: The result MUST list every kept purchase, each with:
  - its purchase date;
  - the money that paid for it (the balances, or which money-arriving row);
  - the amount, the monthly payment, and whether it has the COLA;
  - whether it is pre-tax or after-tax;
  - the 82.5% spend without and with it.

  An empty list means nothing was bought.
- **FR-009**: The Optimal page MUST show each kept purchase on its result card and Annuity tab. It MUST lower each arrival row by what its purchases spent, with a note, and add it back before the next run so the Optimizer decides afresh.
- **FR-010**: Run in Scenario runner and the Scenario runner's Optimize MUST fill the runner with every kept purchase:
  - the Retire On purchase as today;
  - each arrival purchase as a planned purchase paid with that money-arriving row, the row keeping its full amount.
- **FR-011**: The progress MUST count the extra checks: for each arrival that offers a purchase, one screening of its candidate purchases and the full searches of its finalists. The total is known before the run starts.
- **FR-012**: With no money-arriving row that offers a purchase, and no annuity in the scenario, the Optimizer's result MUST be identical to today's.
- **FR-013**: The Free tier MUST be unchanged: no arrival purchase is weighed for a Free visitor, and the teaser's range and annuity line are computed as today.
- **FR-014**: Purchases MUST stay a Plus feature (`annuity`), the COLA `annuity-cola` and the gender `annuity-gender`, enforced by the server as today.
- **FR-015**: All new text MUST be in English and Spanish.
- **FR-016**: Wherever an arrival purchase is described (the Optimal page's card and the Scenario runner's hand-off note), the text MUST say plainly that its payment uses today's rate, and that buying years from now may get a higher or lower rate.

### Key Entities

- **Purchase opportunity**: a date on which the Optimizer may buy, and the money that may pay. It is either the Retire On date with today's balances, or January 1 after an arrival with that arrival's money (what's left of it). It also carries the payout rate at the household's age on that date.
- **Purchase decision**: one kept purchase, with:
  - its date and the money that paid;
  - the amount and monthly payment, and the COLA;
  - its tax treatment;
  - the 82.5% spend without and with it.

  The result holds a list of these, in date order.
- **Hand-off annuity**: one annuity carried to the Scenario runner. It is already owned (the Retire On purchase) or a planned purchase paid with a money-arriving row.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a household with no money arriving and no annuity, the Optimal page's and the Scenario runner's Optimize results are identical to today's, to the dollar. The Strategy Lab's published numbers are unchanged.
- **SC-002**: On the Optimal page's defaults (one $1,000,000 after-tax arrival), Find optimal counts 65 checks and takes at most about 1 second longer than today on a 12-core machine.
- **SC-003**: A kept purchase never lowers the plan's 82.5% monthly spend: with each purchase it is at least what it was without.
- **SC-004**: After Run in Scenario runner, every purchase on the card appears on the runner's Annuity tab with the same date, money, amount, payment and COLA. The runner's 99 runs survive near 82.5%, as today's hand-offs do.
- **SC-005**: For a household that already owns one annuity, the Scenario runner's Optimize weighs purchases and can recommend a second annuity. With three annuities it weighs none.

## Assumptions

- **Purchase date.** Money arriving "N years after retiring" lands at the end of that model year (#114), so January 1 after it is the first day it can buy an annuity. The visitor doesn't choose the date.
- **Rate.** Today's SPIA payout table is used for every purchase, whatever its date. Future rates are unknown, so the best estimate is today's rate at the future age.
- **Candidate sizes.** Candidates are $100,000 steps, as for today's purchases. An arrival's last partial step isn't weighed.
- **Finalists.** For each arrival, the screening keeps a level and a COLA finalist (one when the COLA isn't offered) for full searches. This gives the 19 checks per arrival the owner accepted.
- **Living the whole horizon.** The household is assumed to live the whole horizon, as in today's purchase search, so a life annuity is never cut short.
- **Unchanged.** The Optimal page's Annuity tab stays read-only, and DIAs are out of scope.
- **Out of scope.** Buying later from balances (Tax Deferred, Brokerage or Roth on a future date) is out of scope. The Scenario runner can already plan one by hand (#114).
- **Dependency.** This builds on #114: money-arriving rows, several annuities, and planned purchases paid with a money-arriving row.
