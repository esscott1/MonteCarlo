# Feature Specification: No COLA annuity bought with Tax Deferred money before 59½

**Issue**: #124 (https://github.com/esscott1/MonteCarlo/issues/124)

**Feature Branch**: `feature/124-cola-tax-deferred-59`

**Created**: 2026-12-18

**Status**: Draft

**Input**: The owner's request (2026-12-18), filed as issue #124 and confirmed in conversation.
- **Why.** The Optimizer can buy a COLA annuity (payments rising 2% a year) with Tax Deferred money for a household younger than 59½, and the Scenario runner accepts one. Before 59½, payments out of a Tax Deferred account avoid the 10% early-withdrawal penalty only as substantially equal periodic payments (section 72(t)). A level life annuity qualifies; a COLA annuity's payments rise every year, so they aren't equal. The plan would show income the household couldn't take without a penalty the app doesn't model. (The owner first called this the rule of 55; the equal-payments rule is 72(t), and the rule of 55 is a different exception.)
- **What.** Before 59½, judged on the date the annuity starts paying (a SPIA's purchase date, a planned DIA's first payment date):
  - the Optimizer doesn't weigh a COLA annuity bought with Tax Deferred money;
  - the Scenario runner refuses one (a planned purchase paid with Tax Deferred money with the COLA ticked): the page explains why and the server refuses the request with a field error.
- **Still allowed before 59½.** Level annuities bought with Tax Deferred money, and annuities bought with after-tax money (Brokerage, Roth, or after-tax money arriving), with or without the COLA. A non-qualified immediate annuity is exempt from the early-distribution penalty (section 72(q)(2)(I)).
- **Unchanged.** Annuities the household already owns. Results for households 59½ or older on every purchase date.
- **Out of scope.** Modeling the 10% penalty, the rule of 55, and the age gate on ordinary Tax Deferred withdrawals.

## Clarifications

### Session 2026-12-18

- Q: Should the Scenario runner refuse the purchase too, or only the Optimizer avoid it? → A: Both. The runner refuses a COLA annuity planned with Tax Deferred money before 59½.
- Q: What date decides the household's age? → A: The purchase date. (For a planned DIA, see the next-to-last question: its first payment date.)
- Q: When exactly is the household 59½? (decided under the owner's delegation of 2026-12-18) → A: On the date six months after the 59th birthday, the IRS's reading. A purchase on that date or later is allowed.
- Q: Does "Tax Deferred money" include a Tax Deferred money-arriving row? (decided under the owner's delegation) → A: Yes, while that way of paying exists (issue #125 removes it). Its purchase date is January 1 after the money arrives.
- Q: For a planned DIA, which date decides? → A: Its first payment date (owner, 2026-12-18). A SPIA pays from its purchase date, so for a SPIA the two are the same.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The Optimizer stays within the rules (Priority: P1)

A Plus visitor aged 55 on the plan start date, with most of their money in Tax Deferred, runs the Optimizer. It may recommend a level annuity bought with Tax Deferred money, or a COLA annuity bought with after-tax money, but never a COLA annuity bought with Tax Deferred money while they're under 59½ on its purchase date.

**Why this priority**: The Optimizer's recommendation is the product's main answer; it must not rest on income the household can't take.

**Independent Test**: Run the Optimizer for a household younger than 59½ on the plan start date with COLAs weighed, and check that no Tax Deferred COLA candidate is screened or bought, while level Tax Deferred and after-tax COLA candidates still are.

**Acceptance Scenarios**:

1. **Given** a household aged 55 on the plan start date with COLAs weighed, **When** the Optimizer runs, **Then** its candidates on the plan start date include level Tax Deferred sizes and after-tax sizes with and without the COLA, and no Tax Deferred size with the COLA.
2. **Given** the same household with a Tax Deferred money-arriving row whose purchase date (January 1 after it arrives) is before 59½, **When** the Optimizer weighs buying with that money, **Then** it weighs only level purchases.
3. **Given** a Tax Deferred money-arriving row whose purchase date is on or after 59½, **When** the Optimizer weighs it, **Then** it weighs level and COLA purchases as today.
4. **Given** a household 59½ or older on the plan start date, **When** the Optimizer runs, **Then** its result is exactly what it is today.

---

### User Story 2 - The Scenario runner refuses the purchase (Priority: P1)

A Plus visitor on the Scenario runner plans an annuity paid with Tax Deferred, ticks the COLA, and picks a purchase date before they turn 59½ (for a DIA, a first payment date before 59½). The page marks the COLA box and says why ("A COLA annuity bought with Tax Deferred money can't start paying before 59½: payments before 59½ must stay equal. Untick the COLA, pay with after-tax money, or have it start paying on or after <date>."), and the run doesn't start. A request sent anyway is refused with the same field error.

**Why this priority**: The runner must not show results the household couldn't have; the server must enforce what the page shows.

**Independent Test**: Post a run request with such an annuity and check for a 400 with the error on that row's COLA field; in a browser, tick the COLA on such a row and check the message and that Run doesn't submit.

**Acceptance Scenarios**:

1. **Given** a planned annuity paid with Tax Deferred, COLA ticked, starting to pay before 59½ (a SPIA's purchase date, a DIA's first payment date), **When** the request reaches the server, **Then** it's refused with a 400 whose error is keyed to that annuity's COLA field.
2. **Given** the same row in the page, **When** the visitor presses Run, **Then** the Annuity tab opens, the COLA box shows the message, and nothing is sent.
3. **Given** the visitor changes the purchase date (for a DIA, the first payment date) to on or after 59½, unticks the COLA, or switches Paid with to Brokerage or Roth, **When** they press Run, **Then** it runs.
4. **Given** an annuity already owned in a tax-deferred account with the COLA, **When** the visitor runs, **Then** it's accepted as today.
5. **Given** a planned annuity paid with a Tax Deferred money-arriving row that starts paying before 59½ (a SPIA on its purchase date, January 1 after the money arrives) and the COLA ticked, **When** the request reaches the server, **Then** it's refused the same way.
6. **Given** the visitor changes their birthdate so that the annuity starts paying before 59½, **When** the COLA was already ticked, **Then** the message appears without touching the row.

---

### Edge Cases

- A purchase exactly on the date six months after the 59th birthday is allowed; the day before isn't.
- A planned DIA bought before 59½ whose first payment is on or after 59½ is allowed; one whose first payment is before 59½ isn't.
- A 59th birthday on the 29th-31st of a month: six months later falls on the month's last day when the date doesn't exist (August 31 → February 28 or 29).
- A shared link or old hand-off holding such a purchase opens with the row filled and the message shown; the run doesn't start until it's fixed.
- The Free teaser's annuity estimate comes from the same search, so it follows the rule without change.
- A household whose plan start is before 59½ but whose arrival purchase is after it: the arrival stage weighs COLAs, the plan-start stage doesn't.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST treat a household as 59½ from the date six months after its 59th birthday, in one place shared by the Optimizer and the server's validation.
- **FR-002**: The Optimizer MUST NOT weigh, screen or buy a COLA annuity bought with Tax Deferred money whose purchase date is before 59½: on the plan start date, nor with a Tax Deferred money-arriving row.
- **FR-003**: The Optimizer MUST still weigh level annuities bought with Tax Deferred money, and annuities bought with after-tax money with or without the COLA, at any age.
- **FR-004**: The server MUST refuse a run request (and the runner's Optimize and Optimize Social Security requests, which share its validation) holding a planned annuity paid with Tax Deferred money (the Tax Deferred balance, or a Tax Deferred money-arriving row) with the COLA, that starts paying before 59½ (a SPIA on its purchase date, a planned DIA on its first payment date): a 400 with an error keyed `annuities[i].cola`.
- **FR-005**: The Scenario runner MUST show the same refusal on the row's COLA box before sending, judging a DIA by its first payment date, kept in step when the birthdate, Paid with, purchase date, SPIA/DIA type, DIA start date, money-arriving rows or COLA change, and MUST open the Annuity tab when Run is pressed with it showing.
- **FR-006**: Annuities already owned MUST NOT be affected, whatever their tax treatment, COLA or the household's age.
- **FR-007**: Results MUST be exactly today's for every household that is 59½ or older on every purchase date, for Optimizer runs that don't weigh purchases (the Strategy Lab, Model Info's default-input comparison), and for Scenario runner plans with no Tax Deferred COLA purchase. The Optimal page's own default household (born July 7, 1969, plan starting January 1, 2027: 57½) is under 59½, so its recommendation changes: today it buys a COLA annuity with Tax Deferred money, which it no longer may. Tests and documentation that pin that result are updated to the new one.
- **FR-008**: The progress count the Optimizer reports MUST match the steps it runs when the rule removes candidates.
- **FR-009**: The new message MUST be in English and Spanish, and the server's message MUST be translated on the page like the other server messages.

### Key Entities

- **The 59½ date**: the household's birthdate plus 59 years and 6 months; a purchase on or after it may have a COLA when paid with Tax Deferred money.
- **Planned purchase**: an annuity the household will buy, with what pays for it and its purchase date (from the Scenario runner, or chosen by the Optimizer).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a household under 59½ on every purchase date, 0 of the Optimizer's recommended purchases are COLA annuities bought with Tax Deferred money.
- **SC-002**: 100% of run requests holding a COLA annuity bought with Tax Deferred money before 59½ are refused with a field error, and 100% of the same requests starting to pay on or after 59½ (a SPIA's purchase date, a DIA's first payment date) are accepted.
- **SC-003**: Results for households 59½ or older on every purchase date, and every Optimizer run that weighs no purchase, are identical to before the change; the Optimal page's default household (57½) gets a recommendation with no Tax Deferred COLA purchase.
- **SC-004**: A visitor who makes the disallowed combination on the Scenario runner sees why within the Annuity tab, in their language, before any run starts.

## Assumptions

- The Optimizer buys SPIAs only, which pay from their purchase date, so the purchase date is also the first payment's date.
- The rule applies to every visitor who can plan a purchase (Plus and Pro); Free visitors can't plan annuities.
- No change to the Strategy Lab, which never buys annuities, so no lab rerun is needed.
- Issue #125 (removing money arriving as a way to pay) builds on this change; until it lands, a Tax Deferred money-arriving row counts as Tax Deferred money here.
