# Feature Specification: Roth IRA contributions from a job's pay in working years

**Issue**: #120 (https://github.com/esscott1/MonteCarlo/issues/120)

**Feature Branch**: `feature/120-roth-contributions`

**Created**: 2026-12-08

**Status**: Draft

**Input**: The owner's confirmed summary of issue #120 (2026-12-08).
- **Why.** Since issue #118, a plan can include one W-2 job. While it pays, the household has earned income, so it may contribute to a Roth IRA. Today all of the job's after-tax pay above spending goes to Brokerage, and Roth contributions (as opposed to conversions) aren't modeled anywhere.
- **What.** In each year with wages, part of the money that would be saved goes to Roth instead (its balance and its basis), up to the year's IRA contribution limit and never more than the year's wages.
  - The limit includes the catch-up at 50 and over and, for a married couple filing jointly, a second (spousal) IRA.
  - The limit and the Roth income phase-out are indexed like the brackets.
  - The rest still goes to Brokerage.
  - Years without wages contribute nothing, because retirement income isn't earned income.
- **Who decides.** The app, not the visitor, measured by the Strategy Lab like the withdrawal order and the conversion line. The goal is the spend that survives 80-85% of markets.
- **Results.** The Scenario runner's year table shows the contribution, and the Optimizer's 82.5% spend includes its effect.
- **Unchanged.** With no job, every result is exactly what it is today.
- **Out of scope.** 401(k) and other pre-tax payroll contributions, backdoor Roth, and contributions in years without wages. Roth conversions are unchanged.

## Clarifications

### Session 2026-12-08

- Q: When a working year's surplus is smaller than the Roth limit, should the app also sell Brokerage to make up the difference? → A: Yes. The surplus goes first, then Brokerage is sold (paying any gains tax on the sale) to reach the limit, never more than the year's wages.
- Q: In a working year, should the app always put the most allowed into Roth, or decide per household? → A: Always the most allowed (the surplus first, then Brokerage), confirmed by the Strategy Lab. If the lab shows it lowers the 82.5% spend for more than a small share of households, the plan switches to deciding per household.
- Q: Should Roth contributions apply for every visitor, or only a paid tier? → A: Every visitor, Free included, with no badge or lock.

### Session 2026-12-08 (after implementation)

- Q: Selling Brokerage for a contribution lowered the spend in 1.1% of households (gains taxed now that would often have been taxed at 0% later). Should the app still sell whatever the tax, contribute only from the surplus, or sell only while the gains are taxed at 0%? → A: Sell only while the gains are taxed at 0%. The Strategy Lab measured all three against no contributions: selling whatever the tax −0.03% on average (lowered by more than 0.5% in 1.1% of households), the surplus only 0.00% (0.0%), the 0% sale +0.01% (0.0%). This replaces the first answer above: the surplus goes first, then Brokerage is sold only as far as the sale's gains stay in the 0% band, so the sale pays no tax.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Working years put money in Roth (Priority: P1)

A visitor on the Scenario runner enters a job on the Employment tab whose after-tax pay is more than their spending, and runs. In each working year, the app puts the most the rules allow into Roth, and whatever is left over goes to Brokerage as before. The year table shows each year's Roth contribution. In later years, that Roth money grows tax-free and is drawn like any other Roth money.

**Why this priority**: This is the feature. Without it, a working household's savings all land in Brokerage, whose growth is taxed when sold, even though the law lets part of it grow tax-free.

**Independent Test**: On the Scenario runner, enter a job whose pay leaves a surplus, and run. Each working year's row shows a Roth contribution no larger than the year's limit or its wages. The Roth balance rises by it, and the amount saved to Brokerage falls by the same amount. A year with no wages shows none.

**Acceptance Scenarios**:

1. **Given** a working year whose after-tax surplus is larger than the year's limit, **When** the visitor runs, **Then** the full limit goes to Roth (balance and basis) and the rest of the surplus to Brokerage.
2. **Given** a working year whose after-tax pay only just covers spending (no surplus), and Brokerage holds money, **When** the visitor runs, **Then** Brokerage is sold to fund the contribution as far as its gains stay in the 0% band. The sale pays no tax, Brokerage falls by what it sold, and Roth rises by the same amount.
3. **Given** a working year whose wages are less than the year's limit, **When** the visitor runs, **Then** the contribution is no larger than the year's wages.
4. **Given** a married couple filing jointly with one job, **When** the visitor runs, **Then** the year's limit is two IRAs' worth, still no larger than the year's wages.
5. **Given** a visitor 50 or older in a working year, **When** the visitor runs, **Then** the limit includes the catch-up.
6. **Given** a working year whose income is inside the Roth phase-out range, **When** the visitor runs, **Then** the limit is reduced as the phase-out rules say; above the range, nothing goes to Roth.
7. **Given** a year with no wages, **When** the visitor runs, **Then** nothing goes to Roth that year.
8. **Given** a working year, **When** the visitor reads its row, **Then** the Roth contribution appears beside the amount saved to Brokerage, and net after taxes equals spending plus any Medicare surcharge plus what was saved to Brokerage plus what went to Roth.
9. **Given** no job, **When** the visitor runs, **Then** the results are exactly what they were before this feature.

---

### User Story 2 - The Optimizer's spend counts the contributions (Priority: P2)

On the Optimizer, a visitor with a job presses Find optimal. Because the engine contributes in working years, the recommended monthly spend that survives 82.5% of markets reflects the Roth money those years add. The Scenario runner's Optimize does the same.

**Why this priority**: The Optimizer is the app's answer to "how much can I spend?", so it must see what the engine does. Nothing new is entered, so it comes with Story 1's model.

**Independent Test**: On the Optimal page with a job, find the optimal spend. It's at least what the same plan got before this feature, unless the Strategy Lab found that contributing lowers the spend for some households, in which case the rule it chose applies.

**Acceptance Scenarios**:

1. **Given** the Optimal page's defaults plus a job with a surplus, **When** the visitor presses Find optimal, **Then** the search runs with the engine's contributions, and it completes in about the same time.
2. **Given** a Free visitor with a job, **When** they press Find optimal, **Then** the teaser's range reflects the contributions too.

---

### User Story 3 - The Strategy Lab measures the rule (Priority: P3)

The owner runs the Strategy Lab on households with a job and compares the contribution rule against saving everything to Brokerage, by the spend that survives 82.5% of markets. The app's rule is whatever those numbers support. Model Info shows the result.

**Why this priority**: The constitution's first principle: a choice about which account money goes to is the app's to make, measured by the lab. Today the lab's households have no job, so it can't measure this yet.

**Independent Test**: Run the lab's new comparison. It reports how the contribution rule compares with saving to Brokerage (mean change, its 95% interval, and how many households gain or lose), and the app's rule is the one it supports.

**Acceptance Scenarios**:

1. **Given** the lab's households with a job, **When** the comparison runs, **Then** it reports the contribution rule's effect on the 82.5% spend against saving everything to Brokerage, paired per household.
2. **Given** published results, **When** a visitor opens Model Info, **Then** it shows the comparison, says which rule the app uses, and shows the other rules measured.

---

### Edge Cases

- **A partial working year** (the job starts or ends mid-year): the limit is annual, not prorated, but the contribution is never more than that year's wages.
- **Not enough surplus:** when pay only just covers spending, or doesn't, the contribution comes from selling Brokerage (FR-005), still no more than the year's wages. With no surplus and no 0% room left, or an empty Brokerage, nothing goes to Roth.
- **A Brokerage sale for a contribution:** it sells only as far as its gains stay in the year's 0% band, on top of the year's other income and gains, so it pays no tax. An all-basis Brokerage realizes no gain, so it can sell up to the contribution. The gains count in the income for Medicare's surcharge, and they use 0% room that gain harvesting would otherwise have used. They don't lower that year's own contribution limit: the phase-out is measured before the sale (FR-004).
- **Roth conversions in the same year:** conversion income doesn't count toward the Roth phase-out income (the tax rule), so a conversion never stops a contribution.
- **A year that falls short of its spending:** nothing goes to Roth that year.
- **Working past 59½, 70½ or the RMD start age:** contributions continue while there are wages; Roth contributions have no age limit.
- **Before 59½:** contributions are Roth basis, so they can be withdrawn at any age like the rest of the Roth basis; their growth is locked until 59½ like other Roth gains.
- **Medicare's income surcharge:** a Roth contribution doesn't lower the income that sets it (it's made with after-tax money).
- **High income:** above the phase-out range, nothing goes to Roth and everything is saved to Brokerage as today.

## Requirements *(mandatory)*

### Functional Requirements

**The rule**
- **FR-001**: In each model year with wages, the engine MUST move money into Roth as a contribution, adding the same amount to the Roth balance and the Roth basis.
- **FR-002**: The year's contribution MUST NOT exceed the smallest of:
  - the year's IRA limit: one IRA, or two for married filing jointly, each with the catch-up when the household is 50 or older by the year's end;
  - the year's wages;
  - the phase-out-reduced limit at the year's Roth income.
- **FR-003**: The limit, the catch-up and the phase-out range MUST be the current tax year's figures, indexed each year like the brackets.
- **FR-004**: The Roth income for the phase-out MUST be the year's income as the tax rules define it for Roth contributions. That includes wages, taxable Social Security, Tax Deferred withdrawals, annuity income and realized gains, and excludes Roth conversions. It is measured before the contribution's own Brokerage sale and before 0% gain harvesting, so neither lowers that year's limit (a simplification that avoids solving the limit and the sale together).
- **FR-005**: The contribution MUST come first from the year's after-tax surplus (what would otherwise be saved to Brokerage). When the surplus is smaller than the year's contribution, the rest MUST come from selling Brokerage, but only as far as the sale's realized gains stay in the year's 0% capital gains band on top of the year's other income and gains, so the sale pays no tax. If Brokerage or that room can't cover the rest, the contribution is only what the surplus and the tax-free sale can fund. Tax Deferred is never drawn for a contribution, since moving that money is a conversion.
- **FR-006**: Each working year MUST contribute the most FR-002 and FR-005 allow. The Strategy Lab also measures the rules the owner weighed against it (selling Brokerage whatever the tax, and the surplus only). The engine's quick search (order and conversion line) and the Optimizer's search MUST NOT gain candidates for it. The Strategy Lab MUST confirm the rule (FR-013) against saving everything to Brokerage. If that comparison shows the rule lowers the 82.5% spend by more than 0.5% in more than 5% of the households with a job, the rule MUST become a per-household choice ("contribute the most" or "contribute nothing") in the engine's quick search instead.
- **FR-007**: Years without wages MUST contribute nothing.
- **FR-008**: With no job, every result MUST be bit-identical to the results before this feature: Scenario runner runs, the Optimizer's results, and the Strategy Lab's main and funding numbers.

**Results**
- **FR-009**: The Scenario runner's year table MUST show each year's Roth contribution. Net after taxes MUST still add up: spending plus any Medicare surcharge plus what was saved to Brokerage plus what went to Roth.
- **FR-010**: The Optimizer and the Scenario runner's Optimize MUST use the engine's contributions, so their spend reflects them.
- **FR-011**: Contributions MUST apply to every visitor's plan, Free included, and the year table's contribution line MUST be shown to everyone. There is no paid feature, badge or lock for it.
- **FR-012**: All new visible text MUST be in English and Spanish.

**Measurement**
- **FR-013**: The Strategy Lab MUST be able to generate households with a job, and compare the contribution rule against saving everything to Brokerage by the 82.5% spend, paired per household.
- **FR-014**: Model Info MUST show that comparison, name the rule the app uses, and show the other rules measured beside it.

### Key Entities

- **Roth contribution**: money moved into Roth in a working year. It adds to the Roth balance and basis, and is limited by the year's IRA limit (with catch-up and a spousal IRA), the year's wages and the phase-out.
- **Contribution limits**: the year's IRA limit, catch-up and Roth phase-out range for the filing status, indexed each year.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With no job, Scenario runner runs on fixed random seeds and the Optimizer's result for the Optimal page's defaults are identical, number for number, to the results before this feature.
- **SC-002**: In every working year of every run, the contribution never exceeds the year's limit, its wages, or (inside the phase-out) the reduced limit, to the cent.
- **SC-003**: In every working year, wages + withdrawals − all taxes equals spending + any Medicare surcharge + the amount saved to Brokerage + the Roth contribution, to the cent.
- **SC-004**: The Strategy Lab's comparison reports the rule's mean effect on the 82.5% spend with a 95% interval, and how many households it lowers by more than 0.5%. The app's rule passes FR-006's bar, or becomes the per-household choice.
- **SC-005**: Find optimal with a job completes within 10% of its time before this feature.

## Assumptions

- Federal rules only. The yearly limit is per person, and a married couple filing jointly with one job may fund two IRAs from that job's wages (the spousal IRA). Both spouses are the household's age, as elsewhere in the model.
- Contributions count in the year of the wages. The option to contribute until the next April isn't modeled.
- No traditional (deductible) IRA contributions, no 401(k) or other payroll deferrals, and no backdoor Roth.
- The Roth five-year rule for earnings isn't modeled, as with conversions today.
- Inside the phase-out the limit falls in a straight line from the low end to the high end. The IRS's rounding up to $10 and its $200 floor aren't modeled.
- There's no new input: the app decides, so shared links, the Optimizer hand-off and Gordon need nothing new.
