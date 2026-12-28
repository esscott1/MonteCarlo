# Feature Specification: Annuities are always bought from the user's money

**Issue**: #159 (https://github.com/esscott1/MonteCarlo/issues/159)

**Feature Branch**: `feature/159-annuities-always-purchased`

**Created**: 2026-12-28

**Status**: Draft

## Clarifications

### Session 2026-12-28

- Q: How does the Optimizer model its plan-start purchase? → A: As a planned purchase on the plan start date, exactly as the Scenario runner then runs it: the price comes out of the paying money in each market (part of it when there isn't enough), a Brokerage sale's tax is paid in the run, and the Optimal page's results change slightly and are measured again (owner, 2026-12-28).
- Q: Which money can pay for an annuity? → A: Keep it simple: two kinds. **Tax Deferred** (pre-tax; every payment is taxed) or **After-tax**: Brokerage and Roth as one pool, Brokerage first and Roth for the rest. Roth money is tax-free like Brokerage basis; the only difference between them is that Brokerage's gains are taxed when sold. One annuity is never a mix of Tax Deferred and after-tax money (owner, 2026-12-28; this replaces an earlier answer that weighed Brokerage and Roth as separate accounts).
- Q: What happens to an old shared link or hand-off holding an Already owned annuity? → A: Don't worry about old links: the application isn't released to the public yet, so they need no special handling (owner, 2026-12-28).
- Q: Does the engine keep its support for an annuity that isn't bought? → A: No: remove it everywhere. Every annuity in the engine has a purchase, and engine tests that use owned annuities are rewritten as purchases (owner, 2026-12-28).

**Input**: The owner's confirmed summary of issue #159: every annuity is a purchase, made on a purchase date and paid from money the user entered (including money arriving once it lands in an account). "Already owned" goes away everywhere. The annuity the Optimizer buys on the plan start date stops lowering the balances in advance and stops appearing in the Scenario runner as Already owned; it becomes a planned purchase dated the plan start date (the Optimal page's Run in Scenario runner and the runner's Optimize). The server refuses an annuity that isn't bought. Gordon, shared links, Model Info and CLAUDE.md follow.

## Background

Today an annuity on the Scenario runner's Annuity tab is either **Already owned** (the default: its cost is taken from no balance, and it has no purchase date) or a **planned purchase** (Paid with Tax Deferred, Brokerage or Roth, on a purchase date; the engine takes the price from that balance in each simulated market and buys part of it when the balance is short).

The Optimizer leans on Already owned. When it decides to buy an annuity on the plan start date, it takes the price out of the balances before the plan begins (Tax Deferred money, or after-tax money from Brokerage then Roth, with an up-front estimate of the Brokerage sale's tax), and:

- the Optimal page shows each balance it was paid from as what's left, with a note under it;
- **Run in Scenario runner** and the runner's own **Optimize** put those lowered balances into the runner's form and add the annuity as an Already owned row.

After that, the scenario no longer says what money paid for the annuity or when, and the runner can't tell that the money came from the user's balances. Annuities the Optimizer buys after money arrives are already handed over as planned purchases, with an account and a date; this feature makes the plan-start purchase, and every annuity a user enters, work the same way.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every annuity on the Scenario runner is a purchase (Priority: P1)

A Plus visitor adds an annuity on the Annuity tab. Paid with offers **Tax Deferred** or **After-tax**, and the row has a purchase date. There is no Already owned choice. The run takes the price from that money on that date.

**Why this priority**: It is the rule the issue asks for, and every other story depends on it.

**Independent Test**: Add an annuity on the runner, check its Paid with choices and purchase date, run, and check the year table shows the purchase taken from the chosen money.

**Acceptance Scenarios**:

1. **Given** the Annuity tab, **When** the visitor selects Add annuity, **Then** the new row's Paid with is Tax Deferred, its purchase date is the plan start date, and the only other choice is After-tax.
2. **Given** a row paid with Tax Deferred, **When** the visitor runs, **Then** the year of the purchase date shows the price taken from Tax Deferred, and every payment is taxed as ordinary income.
3. **Given** a row paid After-tax and Brokerage holding enough, **When** the visitor runs, **Then** the price comes from Brokerage, the gains that sale realizes are taxed, and the annuity's price is its tax-free basis.
4. **Given** a row paid After-tax and Brokerage holding less than the price, **When** the visitor runs, **Then** Brokerage pays what it can and Roth pays the rest, with no tax on the Roth part (before 59½ only Roth contributions can be used); when both together are short, part of the annuity is bought, as today.
5. **Given** a row, **Then** whether it's in a tax-deferred account follows its money (Tax Deferred: yes; After-tax: no), and the visitor can't set it by hand.
6. **Given** a request to the server with an annuity that has no Paid with, says it's already owned, or names Brokerage or Roth on its own, **Then** the server refuses it with a field error on that annuity's Paid with.

---

### User Story 2 - The Optimizer's plan-start annuity arrives as a purchase (Priority: P1)

A Plus visitor finds a plan on the Optimal page that buys an annuity on the plan start date, then selects Run in Scenario runner (or presses Optimize on the runner). The runner's form keeps the balances as entered and shows the annuity as a planned purchase, Tax Deferred or After-tax, dated the plan start date.

**Why this priority**: The issue names the Optimizer specifically. This is where Already owned rows come from today.

**Independent Test**: Run the Optimal page's defaults (which buy a Tax Deferred annuity on the plan start date), hand the plan to the runner, and check the balances and the annuity row.

**Acceptance Scenarios**:

1. **Given** an Optimal result that bought a $1M annuity with Tax Deferred money on the plan start date, **When** the visitor selects Run in Scenario runner, **Then** the runner's Tax Deferred balance is the amount entered on the Optimal page (not lowered), and Annuity 1 is Paid with Tax Deferred on the plan start date for $1M, with the payment the Optimizer found.
2. **Given** the same plan, **When** the runner runs it, **Then** each run takes the price from Tax Deferred on the plan start date, as for any planned purchase.
3. **Given** a runner scenario, **When** the visitor presses Optimize and it buys an annuity on the plan start date, **Then** the form's balances stay as they were, and the annuity is added as a planned purchase on the plan start date, Paid with the kind of money the Optimizer chose.
4. **Given** a result that bought an after-tax annuity, **Then** it reaches the runner as one row Paid with After-tax, whether Brokerage, Roth or both pay for it.
5. **Given** the hand-off note, **Then** it names what was bought, with what money and on what date, as it already does for purchases after money arrives.

---

### User Story 3 - The Optimal page shows the purchase without lowering the balances (Priority: P2)

On the Optimal page, a result that buys an annuity on the plan start date leaves the balance fields as entered. The Annuity tab shows what was bought, the money that pays and the date.

**Why this priority**: It keeps the Optimal page consistent with the runner, so "what you entered" is always what the fields show. It is not needed for the runner to be right.

**Independent Test**: Run the Optimal page's defaults and check the balance fields and the Annuity tab.

**Acceptance Scenarios**:

1. **Given** a result that bought an annuity with Tax Deferred money, **Then** the Tax Deferred field still shows the amount entered, there is no "what's left" note under it, and the Annuity tab names Tax Deferred as the money and the plan start date as the date.
2. **Given** that result, **When** the visitor selects Find optimal again, **Then** the request sends the balances as shown, and the Optimizer decides afresh.
3. **Given** that result, **When** the visitor selects Remove this annuity, **Then** the Annuity tab's purchase clears, and the balance fields (already as entered) don't change.

---

### User Story 4 - The Optimizer and the runner agree (Priority: P2)

The Optimizer runs its plan-start purchase exactly as the runner will, so a handed-over plan behaves in the runner as the Optimizer measured it.

**Why this priority**: Today the two price the purchase differently (the Optimizer before the plan starts, with an estimated Brokerage tax; the runner in each market, with the tax paid in the run). With one way, the runner's survival for a handed-over plan lands near the Optimizer's, for the same reason it does without an annuity.

**Independent Test**: For a plan that buys an annuity on the plan start date, run the Optimizer's chosen plan through the engine on the Optimizer's own seeded markets and check it gives the Optimizer's survival.

**Acceptance Scenarios**:

1. **Given** a plan that buys an annuity on the plan start date, **When** the plan the Optimizer chose is run through the engine on the Optimizer's markets, **Then** the survivors and money left match what the Optimizer reported.
2. **Given** an after-tax purchase, **Then** its Brokerage sale's gains tax is paid during the run, as for any planned after-tax purchase, with no separate up-front estimate.
3. **Given** a market where the paying money is short on the plan start date, **Then** the Optimizer counts that market as buying part of the annuity, as the runner does.

---

### Edge Cases

- **Not enough money on the purchase date**: a purchase whose money is short buys part of the annuity, as today; the year table and summary already say so. An annuity the user used to enter as Already owned may now be bought only in part in some markets.
- **After-tax before 59½**: Roth pays only from contributions (its basis) until 59½, as every Roth withdrawal does; Brokerage is never limited.
- **Purchases after money arrives**: after-tax money arriving lands in Brokerage, and the Optimizer's purchase after it is an After-tax purchase (Brokerage first, then Roth); Tax Deferred money arriving lands in Tax Deferred, and its purchase is a Tax Deferred purchase.
- **The Optimizer's replace check covers every annuity**: since #151 the runner's Optimize weighs each planned purchase against replacing it. With no Already owned annuities, every annuity the user entered is weighed that way (kept only when bought in full on at least 82.5% of its markets and replacing it doesn't raise the spend).
- **DIA start date**: the Already owned rule (payments start at least 2 years from today) goes away; a DIA's payments start after its purchase date and no more than 2 years later, as for planned purchases today.
- **COLA before 59½**: a COLA annuity bought with Tax Deferred money that starts paying before 59½ is still refused; it now applies to every Tax Deferred annuity, since none is Already owned. An After-tax COLA annuity is never limited.
- **Free visitors**: annuities are a Plus feature, so a Free visitor's runner has no annuity rows and the server refuses any. The Free Optimal teaser keeps its shape (a spend range and what an annuity could add).
- **The three-annuity limit** is unchanged: up to 3 annuities a plan, all purchases.
- **Changing the plan start date** moves a purchase date that is no longer in range (plan start to the day before the plan ends) with the existing date rules.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Scenario runner's Annuity tab MUST NOT offer Already owned. Paid with MUST offer exactly Tax Deferred and After-tax, and every row MUST have a purchase date.
- **FR-002**: A new annuity row MUST default to Paid with Tax Deferred and a purchase date of the plan start date.
- **FR-003**: An After-tax purchase MUST take its price from Brokerage first (selling enough to pay it, its realized gains taxed in the run) and from Roth for the rest (tax-free, from contributions only before 59½), and buy part of the annuity when both together are short. Its price is its basis.
- **FR-004**: An annuity's tax-deferred status MUST follow its money (Tax Deferred money buys it in a tax-deferred account; After-tax money with after-tax dollars), and MUST NOT be a separate input.
- **FR-005**: The server MUST refuse, with a field error on that annuity's Paid with, any annuity in a run or Optimize request whose Paid with is missing or anything but Tax Deferred or After-tax (already owned, Brokerage or Roth on its own included), and MUST refuse one with no purchase date with a field error on its purchase date.
- **FR-006**: The annuity the Optimizer buys on the plan start date MUST reach the Scenario runner (from Run in Scenario runner and from the runner's Optimize) as a planned purchase, Paid with Tax Deferred or After-tax as the Optimizer chose, dated the plan start date, with the balances left as entered.
- **FR-007**: The Optimizer MUST model its plan-start purchase as a planned purchase on the plan start date, exactly as the runner then runs it: the price comes out of the paying money in each market (part of it when there isn't enough), and an after-tax purchase's Brokerage sale tax is paid in the run. The up-front deduction and its estimated Brokerage sale tax go away. It keeps weighing the same two kinds of money it weighs today (Tax Deferred and after-tax), each level or with the COLA.
- **FR-008**: The Optimizer's purchases after money arrives MUST be Tax Deferred purchases for Tax Deferred money and After-tax purchases for after-tax money.
- **FR-009**: The Optimal page's default result, its run time and the CLAUDE.md figures that describe them MUST be measured again and updated, since FR-007 changes them; the run time is reported at gate 4.
- **FR-010**: The Optimal page MUST show the balance fields as entered after a result that buys an annuity, and the Annuity tab MUST name the money that pays and the purchase date.
- **FR-011**: The engine MUST require every annuity to have a purchase (a date, Tax Deferred or After-tax money and a price); its support for an annuity that isn't bought is removed, and its tests use purchases.
- **FR-012**: Shared links MUST never write an Already owned annuity, and MUST write Paid with as Tax Deferred or After-tax. Old links and hand-offs holding an Already owned annuity, or Brokerage or Roth on its own, need no special handling (the app isn't released yet).
- **FR-013**: Gordon's messages MUST describe an annuity Optimize buys as a purchase with Tax Deferred or after-tax money on a date, not as money already taken from the balances.
- **FR-014**: The runner's results (the summary line per annuity, the year table's purchase notes and More detail) MUST describe every annuity as bought, with what money and on what date; the Already owned wording goes away.
- **FR-015**: All new and changed text MUST be in English and Spanish, with the review sheet regenerated.
- **FR-016**: Model Info, CLAUDE.md and the README (where they describe annuities) MUST describe every annuity as a purchase with Tax Deferred or After-tax money.

### Key Entities

- **Annuity (in a plan)**: an income annuity the household buys during the plan. It has a type (SPIA or DIA), a monthly payment, a price, the money that pays (Tax Deferred or After-tax), a purchase date, a DIA's payments start date, and an optional COLA. It no longer has an "already owned" form.
- **After-tax money**: Brokerage and Roth taken together for a purchase, Brokerage first. Roth money is tax-free, like Brokerage basis; Brokerage's gains are taxed when sold.
- **Optimizer purchase decision**: what the Optimizer decided to buy on the plan start date (amount, payment, COLA, Tax Deferred or after-tax money). It is handed over as an Annuity of the plan.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: No page, request, hand-off or new shared link can produce an Already owned annuity: the runner offers no such choice, the server refuses every request that holds one, and the engine can't represent one.
- **SC-002**: After Run in Scenario runner from the Optimal page's defaults, every balance field in the runner equals the amount entered on the Optimal page, to the cent, and the annuity row names its money and the plan start date.
- **SC-003**: For a plan that buys an annuity on the plan start date, the engine run of the Optimizer's chosen plan on the Optimizer's markets matches the Optimizer's reported survivors exactly.
- **SC-004**: All existing .NET and Node tests pass, updated where they pinned Already owned behaviour or Brokerage and Roth as separate sources, plus new checks for the refusal, the After-tax order (Brokerage, then Roth) and the hand-off.

## Assumptions

- The Strategy Lab doesn't use annuities, so it needs no rerun.
- Runs without an annuity stay bit-identical; runs with one change only where the annuity used to be Already owned, paid from Brokerage or Roth alone, or bought up front by the Optimizer.
- The Optimizer weighs no new kinds of purchase, so its run time should stay close to today's; it is measured and reported, with no separate ceiling.
- Old shared links and hand-offs with an Already owned annuity aren't supported: the app isn't released to the public yet (owner). Test links pinning that behaviour may be changed or dropped.
- The Optimal page's Annuity tab stays read-only for every tier.
