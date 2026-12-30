# Feature Specification: An annuity's monthly payment follows its purchase price

**Issue**: #161 (https://github.com/esscott1/MonteCarlo/issues/161)

**Feature Branch**: `feature/161-annuity-payment-follows-price`

**Created**: 2026-12-29

**Status**: Approved 2026-12-29

**Input**: The owner's confirmed summary of 2026-12-29 (in the session that filed #161).
- **The bug.** On the Scenario runner's Annuity tab, changing an annuity's Investment Amount or Purchase date leaves the old Return (monthly $) in place unless the visitor presses **Use this rate**. It's easy to forget, and the run then uses, for example, a 400,000 annuity paying what a 900,000 one would, so survival looks far too high.
- **What the owner chose:**
  1. Each annuity gets a checkbox, **I have my own quote**, unchecked by default. The payment can be typed only while it's checked.
  2. Unchecked, the payment is always set from the rate table by the purchase price, the purchase date and the person's age, and by the COLA. **Use this rate** goes away.
  3. Gender stays exactly as it is today: no change to the hidden Gender choice or to the rate used.
  4. Where the table has no rate (a DIA, or an age outside 55-80), the page estimates a close payment, labeled as an estimate (decided in clarification; it replaced requiring the visitor's own quote).
  5. A typed quote is kept when the price changes, with the table's figure shown beside it. Unchecking goes back to the table's payment.
  6. The Optimizer's hand-offs arrive unchecked.
  7. A shared link whose payment differs from today's table opens checked, so it runs the scenario that was shared.

## Clarifications

### Session 2026-12-29

- Q: What should happen to the checkbox when an annuity has no rate in the table (a DIA, or an age outside 55-80 at purchase)? → A: Provide a number that is close, rather than ask for a quote; the box stays unchecked.
- Q: Should the page estimate a payment for DIAs and for ages outside 55-80, instead of requiring the visitor's own quote? → A: Yes, estimate both, always labeled an estimate.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The payment always matches the price (Priority: P1)

A Plus visitor changes what an annuity costs or when it's bought. Its monthly payment changes with it, with nothing to press, and the run uses that payment.

**Why this priority**: This is the reported bug. A payment left over from another price makes a poor plan look safe.

**Independent Test**: Run the Optimizer on a plan that buys an annuity and open it in the Scenario runner. Halve the Investment Amount and press Run. The payment shown and the payment used are both half what they were.

**Acceptance Scenarios**:

1. **Given** a SPIA without the visitor's own quote, **When** they change the Investment Amount, **Then** Return (monthly $) changes to the table's payment for the new amount.
2. **Given** the same annuity, **When** the purchase date or the birthdate changes so that the age at purchase changes, **Then** the payment changes to the table's payment for the new age.
3. **Given** the same annuity, **When** the COLA is ticked or unticked, **Then** the payment becomes the table's first-year payment with the COLA (10% lower), or the level one.
4. **Given** a visitor adds an annuity, **Then** it starts with **I have my own quote** unchecked and the table's payment for its starting price and purchase date.
5. **Given** the box is unchecked, **When** the visitor tries to type in Return (monthly $), **Then** the field doesn't change, and it's plain that it's set for them.
6. **Given** a visitor changes the price and at once presses Run, **Then** the run uses the payment for the new price, never the earlier one.

---

### User Story 2 - Use my own quote (Priority: P2)

A visitor with a real quote from an insurer checks **I have my own quote** and types the payment they were offered.

**Why this priority**: Real quotes differ from the table, and before this change any payment could be typed. The owner wants that kept, but only as a deliberate choice.

**Independent Test**: Check the box, type a payment, change the price, and run. The typed payment is still there and is the one used, with the table's figure for the new price beside it.

**Acceptance Scenarios**:

1. **Given** the box is unchecked, **When** the visitor checks it, **Then** the payment can be typed and starts at the figure that was showing.
2. **Given** a typed quote, **When** the price, purchase date, birthdate or COLA changes, **Then** the quote stays as typed and the table's figure beside it updates.
3. **Given** a typed quote, **When** the visitor unchecks the box, **Then** the payment goes back to the table's.
4. **Given** several annuities, **Then** each has its own checkbox, and checking one doesn't affect the others.

---

### User Story 3 - A close estimate where the table has no rate (Priority: P3)

A visitor plans a DIA, or a purchase at an age the table doesn't cover. The page gives an estimated payment, says it's an estimate, and keeps it in step like any other.

**Why this priority**: These are less common, but today the page suggests nothing for them and keeps whatever payment was there, so they'd be the one place an old payment could still slip into a run.

**Independent Test**: Change a SPIA to a DIA starting 2 years after its purchase. The payment rises to an estimate, labeled as one. Halve the price, and it halves. Run uses it.

**Acceptance Scenarios**:

1. **Given** a SPIA without the visitor's own quote, **When** it becomes a DIA, **Then** the payment changes to the estimate for a DIA of that price, age at purchase and wait, and the rate line says it's an estimate for a DIA.
2. **Given** a DIA without the visitor's own quote, **When** its Payments start date moves later, **Then** the payment rises; **When** it moves earlier, **Then** it falls.
3. **Given** a purchase at an age below 55 or above 80, **Then** the payment is an estimate for that age, and the rate line says the published rates don't cover it.
4. **Given** a DIA, **When** it goes back to a SPIA, **Then** the SPIA's payment returns.

---

### User Story 4 - Scenarios that arrive already filled in (Priority: P3)

An annuity that comes from the Optimizer follows the table from then on. One from a shared link runs as it was shared.

**Why this priority**: The bug was found on a hand-off. Shared links must keep showing what the sender saw.

**Independent Test**: Open an Optimizer hand-off: the boxes are unchecked and the payments are the Optimizer's. Open a link whose payment isn't today's: its box is checked and the payment is the link's.

**Acceptance Scenarios**:

1. **Given** the Optimizer's hand-off or the runner's Optimize buys an annuity, **Then** its row opens unchecked, with the same payment the Optimizer used, to the dollar.
2. **Given** a shared link (of any earlier version) whose payment matches today's table to the dollar, **Then** it opens unchecked.
3. **Given** a shared link whose payment differs from today's table or estimate, **Then** it opens checked with the link's payment, and runs with it.

---

### Edge Cases

- **The rate isn't known yet.** A new age or a DIA's new start date needs a lookup. Run waits for it rather than using the earlier payment.
- **The rate can't be looked up** (for example, the connection drops). The payment isn't left at an old figure, and Run stops and says so. The visitor can try again or enter their own quote.
- **Half-typed dates and amounts.** A date that isn't complete and plausible doesn't trigger a lookup (as today). An empty or zero price gives no payment, and Run stops on the price as it does today.
- **Optimize replaces or adds annuities.** Rows it adds are unchecked; rows it keeps keep their box and payment.
- **The table is updated** (weekly). An unchecked annuity uses the figures the page has loaded; they don't change in the middle of a visit.
- **Free visitors.** The Annuity tab stays locked; the new checkbox is locked with it.
- **Losing Plus.** Rows go away, as today.
- **Extreme ages.** A purchase can fall at any age the plan reaches. The estimate is always a positive amount and never falls as the age rises.
- **Language.** Switching language changes the text, never the payment or the box.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each annuity on the Scenario runner's Annuity tab MUST have a checkbox, **I have my own quote**, unchecked when an annuity is added.
- **FR-002**: While unchecked, Return (monthly $) MUST be read-only and equal the rate table's payment for the Investment Amount, the age on the purchase date, the COLA and, for a DIA, the wait until its payments start, in whole dollars as the suggestion is today. It MUST update whenever any of these changes.
- **FR-003**: The rates for SPIAs at ages 55-80 MUST stay as they are today, and so MUST the gender: the runner's Gender choice stays hidden and rows use a man's rate, except that an annuity handed off by the Optimizer keeps the gender the Optimizer priced it with (Pro only), so its payment stays the Optimizer's (FR-009).
- **FR-004**: While checked, the visitor MUST be able to type the payment, and nothing else MUST change it. Checking keeps the figure showing; unchecking restores the table's payment.
- **FR-005**: The **Use this rate** button MUST be removed. The rate line (the table's figure, its as-of date, its source and license) MUST stay on every annuity, so a quote can be compared with it.
- **FR-006**: Run, Optimize, Optimize Social Security and Share scenario MUST never use a payment left over from an earlier price, date, age, type or COLA. If the current payment is still being looked up, they MUST wait for it.
- **FR-007**: Where the table has no rate, the page MUST estimate the payment with the same method that already fills in the ages between the published rates, extended to:
  - a SPIA bought below 55 or above 80;
  - a DIA, whose payment is higher the longer it waits (up to the 2 years allowed), and approaches the SPIA's as the wait approaches zero.

  The rate line MUST label each as an estimate and say why there's no published rate.
- **FR-008**: If the rate can't be looked up, the page MUST stop the run with a message rather than use an old payment, and MUST try again on the next run. The visitor can also enter their own quote.
- **FR-009**: Annuities from the Optimizer's hand-off and from the runner's Optimize MUST arrive unchecked and show the payment the Optimizer used, to the dollar.
- **FR-010**: An annuity from a shared link MUST arrive unchecked when its payment matches today's table to the dollar, and otherwise checked with the link's payment. Links made before this change MUST still open.
- **FR-011**: The checkbox MUST follow the same Plus lock as the rest of the annuity's inputs.
- **FR-012**: Every new visible text MUST have its Spanish.
- **FR-013**: The runs the server accepts, and a run's results for a given payment, MUST NOT change. The Optimizer MUST keep considering purchases only at ages 55-80, at today's rates.

### Key Entities

- **Annuity row**: one planned purchase, with its price, purchase date, type, COLA and payment. New: whether the payment is the visitor's own quote or the table's.
- **Table payment**: the rate table's monthly payment for a price, the age at purchase, the COLA and a DIA's wait: a published rate, or an estimate where none is published.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With the box unchecked, the payment a run uses equals the table's payment for the price, date, age and COLA on screen in 100% of tested changes, including when Run is pressed immediately after a change.
- **SC-002**: Changing an annuity's price takes no extra step to get a matching payment (today: one button press).
- **SC-003**: The reported case (a handed-off annuity cut from 900,000 to 400,000 and moved 3 years later) runs with the table's payment for 400,000 at the later age.
- **SC-004**: Every DIA and every purchase at an age outside 55-80 gets an estimate that follows its price, age and wait, and is labeled an estimate, in 100% of tested cases.
- **SC-005**: Every shared link opened after this change runs with the payment it was shared with, to the dollar.
- **SC-006**: Automated browser tests cover each user story, and the existing tests still pass.

## Assumptions

- Only the Scenario runner changes. The Optimal page's Annuity tab is read-only and already shows the table's payment.
- "Matches to the dollar" allows for rounding: the page works in whole dollars and the Optimizer in cents.
- A payment typed before this change isn't stored anywhere except in shared links, so there's nothing else to carry over.
- The server doesn't check payments against the table; a visitor's own quote is accepted as it is today.
- Estimates for DIAs and for ages outside 55-80 can't be checked against published rates, so they may be further off than those for 55-80 (within about 4%). That's why they're labeled, and why a visitor can enter a real quote.
- A typed quote is what the insurer offered for the annuity as set up, so ticking the COLA doesn't change it (today it lowers a typed payment by 10%).
- Out of scope: showing the Gender choice, and warning about a quote far from the table's figure.
