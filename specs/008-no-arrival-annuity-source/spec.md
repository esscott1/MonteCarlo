# Feature Specification: Remove "money arriving" as a way to pay for an annuity

**Issue**: #125 (https://github.com/esscott1/MonteCarlo/issues/125)

**Feature Branch**: `feature/125-no-arrival-annuity-source`

**Created**: 2026-12-18

**Status**: Draft

**Input**: The owner's request (2026-12-18), filed as issue #125 and confirmed in conversation.
- **Why.** An annuity can be "paid with" a money-arriving row, on the Scenario runner (the Paid with choices) and in the Optimizer's purchase search. That option isn't needed: money arriving lands in an account that can already pay for an annuity. After-tax money lands in Brokerage; Tax Deferred money (a rollover) lands in Tax Deferred. Removing it makes the inputs and the search simpler.
- **What.**
  - The Scenario runner's Paid with choices become Already owned, Tax Deferred, Brokerage and Roth.
  - The Optimizer no longer buys "with money arriving".
  - Shared links and Optimizer hand-offs that hold such a purchase still open: the purchase becomes one paid from the account the money landed in, on the same date.
  - Results are unchanged for plans without such a purchase.
- **Builds on** issue #124 (no COLA annuity bought with Tax Deferred money before 59½), whose branch this one starts from.

## Clarifications

### Session 2026-12-18

- Q: Should the Optimizer still weigh a purchase on the date money arrives, now paid from the account the money landed in, or buy only on the plan start date? (decided under the owner's delegation of 2026-12-18) → A: Keep weighing it. On January 1 after a money-arriving row's year (the date it buys on today), the Optimizer weighs buying a SPIA from the account that money landed in: Brokerage for after-tax money, Tax Deferred for Tax Deferred money, in the same sizes (each $100,000 up to the row's amount), level and with the COLA (the COLA subject to #124's 59½ rule for Tax Deferred money). It's kept only when it raises the 82.5% spend, as today. This keeps what the Optimizer gained in #115 while using the owner's reasoning: the money is in that account by then. Unlike today, the purchase is taken from the account's balance in each simulated market, so a Brokerage purchase pays tax on the gains its sale realizes, and a market that has spent the account down buys only part.
- Q: How does an old link's or hand-off's money-arriving purchase open? (decided under the owner's delegation) → A: As a planned purchase paid from Brokerage (after-tax row) or Tax Deferred (Tax Deferred row), with its purchase date January 1 after that row's year, the date it bought on before. Its price, type, payment, COLA and DIA start stay as they were. A row that no longer exists in the link opens the purchase as already owned.
- Q: Does the engine keep its ability to pay for an annuity straight from money as it arrives? (decided under the owner's delegation) → A: No. Nothing would use it, so it's removed from the engine too, with its tests.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Simpler Paid with choices on the Scenario runner (Priority: P1)

A Plus visitor adds an annuity on the Scenario runner. Paid with offers Already owned, Tax Deferred, Brokerage and Roth, however many money-arriving rows there are. To buy with an inheritance arriving in year 10, they pick Brokerage and a purchase date after it arrives.

**Why this priority**: It's the visible change the owner asked for, and it removes a second way to do the same thing.

**Independent Test**: Add money-arriving rows and an annuity row on the runner; Paid with lists exactly the four choices. Post a request with `paidWith: arrival1`: it's refused with a field error.

**Acceptance Scenarios**:

1. **Given** the runner with three money-arriving rows, **When** the visitor opens an annuity row's Paid with, **Then** it lists Already owned, Tax Deferred, Brokerage and Roth only.
2. **Given** a request whose annuity has `paidWith` `arrival1`, **When** it reaches the server, **Then** it's refused with a 400 keyed `annuities[0].paidWith` saying the choices are Already owned, Tax Deferred, Brokerage or Roth.
3. **Given** a planned purchase paid with Brokerage dated after an inheritance arrives, **When** the visitor runs, **Then** the purchase is taken from Brokerage in each market on that date, as any Brokerage purchase is today.

---

### User Story 2 - The Optimizer buys after money arrives, from the account it landed in (Priority: P1)

A Plus visitor with $1,000,000 after-tax arriving in year 10 runs the Optimizer (or the runner's Optimize). It may still recommend an annuity bought on January 1 after the money arrives, now described as bought from Brokerage on that date, and the hand-off to the Scenario runner fills it as a planned purchase paid with Brokerage on that date. The money-arriving row keeps its full amount.

**Why this priority**: The Optimizer must not produce a purchase the runner can no longer represent, and should keep finding the spend a later purchase allows.

**Independent Test**: Run the Optimizer with an after-tax arrival and purchase options; every purchase it reports after the plan start is paid from Brokerage (or Tax Deferred for a Tax Deferred row) on the arrival's purchase date; handing it to the runner fills Paid with Brokerage and that date.

**Acceptance Scenarios**:

1. **Given** an after-tax money-arriving row in year 10 and purchase options, **When** the Optimizer weighs buying after it arrives, **Then** each candidate is a purchase from Brokerage on January 1 after year 10, in $100,000 steps up to the row's amount, level and with the COLA.
2. **Given** a Tax Deferred money-arriving row, **When** the Optimizer weighs it, **Then** each candidate is paid from Tax Deferred on that date, with the COLA only on or after 59½ (#124).
3. **Given** the Optimizer kept such a purchase, **When** the visitor hands the result to the Scenario runner, **Then** the annuity row is a planned purchase with Paid with Brokerage (or Tax Deferred) and that purchase date, and the money-arriving row's amount is unchanged.
4. **Given** the Optimal page shows such a result, **When** it fills its inputs, **Then** no money-arriving row is lowered, and the Annuity tab and card say the annuity is bought from Brokerage (or Tax Deferred) on that date, after the money arrives.
5. **Given** a plan with no money arriving, or no purchase options, **When** the Optimizer runs, **Then** its result is exactly today's.

---

### User Story 3 - Old links and hand-offs still open (Priority: P2)

Someone opens a shared scenario link made before this change whose annuity was paid with money arriving 1 (after-tax, year 10). The Scenario runner opens it with that annuity as a planned purchase paid with Brokerage on January 1 after year 10, and runs.

**Why this priority**: Shared links must never break; it affects only links made with this recent option.

**Independent Test**: Decode a pinned old link holding a money-arriving purchase; its annuity comes back paid with Brokerage (or Tax Deferred) on the arrival's purchase date. Apply an old hand-off the same way.

**Acceptance Scenarios**:

1. **Given** a version-3 link whose annuity is paid with money arriving 1 (after-tax), **When** it's opened, **Then** the annuity is paid with Brokerage, dated January 1 after that row's year, with its price, payment, type and COLA unchanged.
2. **Given** the same for a Tax Deferred row, **When** it's opened, **Then** the annuity is paid with Tax Deferred on that date.
3. **Given** a link naming a money-arriving row it doesn't have, **When** it's opened, **Then** the annuity opens as already owned.
4. **Given** a stored hand-off from before the change with `paidWith: arrival1`, **When** the runner applies it, **Then** it maps the same way.
5. **Given** a link made after the change, **When** it's opened, **Then** it decodes as written (version 3's format is unchanged).

---

### Edge Cases

- A mapped Brokerage purchase now pays tax on the gains its sale realizes, and a market that has spent Brokerage down buys only part: such a plan's results differ from before, by design.
- The Tax Deferred purchase a Tax Deferred row's mapping makes may break #124's rule (a COLA before 59½): the runner then shows #124's message on the COLA box and doesn't run until it's fixed.
- A link whose mapped purchase date falls on or after the plan's end can't be planned: the runner's usual purchase-date check flags it.
- At most three annuities still: the Optimizer stops weighing once the plan holds three, owned, planned and bought together.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Scenario runner's Paid with MUST offer exactly Already owned, Tax Deferred, Brokerage and Roth, and no longer show the "buys on January 1 after money arriving N" note.
- **FR-002**: The server MUST refuse a request whose annuity is paid with a money-arriving row: a 400 keyed `annuities[i].paidWith` naming the four choices.
- **FR-003**: The engine MUST no longer pay for an annuity straight from arriving money; every planned purchase is paid from a balance on its purchase date. Money-arriving rows are always deposited in full.
- **FR-004**: The Optimizer MUST weigh, for each money-arriving row with a rate (in date order, while the plan holds fewer than three annuities), purchases from the account that money landed in (Brokerage for after-tax, Tax Deferred for Tax Deferred) on January 1 after its year, in $100,000 steps up to the row's amount, level and, when COLAs are weighed and #124 allows it, with the COLA; screened at the current best plan's spend, the best of each kind searched in full, and kept only when it raises the 82.5% spend.
- **FR-005**: A purchase the Optimizer keeps after money arrives MUST be reported with its funding account, purchase date and the money-arriving row it follows; the Optimal page, the runner's Optimize note, the hand-off and Gordon MUST describe it as bought from that account on that date, after the money arrives, and MUST NOT lower the row's amount.
- **FR-006**: The hand-off MUST carry such a purchase as `paidWith` `brokerage` or `taxDeferred` with its `purchaseDate`, which the runner fills as a planned purchase.
- **FR-007**: Shared links MUST decode an old money-arriving purchase as paid from Brokerage (after-tax row) or Tax Deferred (Tax Deferred row) dated January 1 after that row's year, or as already owned when the row is missing; links MUST NOT encode a money-arriving purchase any more; old hand-offs MUST map the same way.
- **FR-008**: Results MUST be exactly today's for every plan without a money-arriving purchase, and Optimizer results MUST be exactly today's when no money arrives or no purchase is weighed.
- **FR-009**: The Optimizer's progress count MUST stay exact.
- **FR-010**: Visible text that mentioned paying with money arriving MUST be reworded, in English and Spanish, and keys no longer used MUST be removed.

### Key Entities

- **Planned purchase**: an annuity bought on a date, paid from Tax Deferred, Brokerage or Roth (no longer from a money-arriving row).
- **Purchase after money arrives**: what the Optimizer may buy on January 1 after a money-arriving row's year, from the account it landed in; it names the row it follows.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Paid with shows 4 choices on the Scenario runner in every case.
- **SC-002**: 100% of requests paying with a money-arriving row are refused with a field error.
- **SC-003**: 100% of old links and hand-offs holding a money-arriving purchase open and fill a purchase from the right account and date.
- **SC-004**: Results for plans without a money-arriving purchase, and Optimizer runs without money arriving or purchases, are identical to before.
- **SC-005**: Every purchase the Optimizer reports after the plan start can be handed to the Scenario runner and run there as-is.

## Assumptions

- The Optimizer's rate for a purchase after money arrives stays today's SPIA rate at the household's age on that date.
- No change to the Strategy Lab, which never buys annuities.
- The Optimal page's step counts for the defaults stay the same (one screen and a full search per kind for the $1M arriving in year 10).
- The plan start stage of the Optimizer is unchanged by this feature.
