# Feature Specification: An Employment tab, a W-2 job's pay as income

**Issue**: #118 (https://github.com/esscott1/MonteCarlo/issues/118)

**Feature Branch**: `feature/118-employment`

**Created**: 2026-12-08

**Status**: Draft

**Input**: The owner's confirmed summary of issue #118 (the plan approved on 2026-12-08).
- **Why.** The app should answer "how much can I spend each month?", including for someone who is still working. Today a plan starts on the Retire On date, and its only income is Social Security, annuities and money arriving.
- **The tab.** A new **Employment** tab on the Scenario runner and the Optimizer holds one W-2 job: gross monthly pay, a start date and an end date.
- **Taxes.** The pay is taxed like W-2 wages: federal income tax, with wages first in the brackets, plus the employee's share of Social Security and Medicare payroll tax.
- **Where the pay goes.** While the job runs, its after-tax pay covers that month's target spending first. Anything above that is saved to Brokerage and becomes money to spend in later years.
- **The plan's start.** "Retire On Date" becomes "Plan start date". A job can run from the plan's start to its end date ("work 4 more years, then live on savings").
- **Results.** The year table shows the wages, the payroll tax and the surplus saved, and the summary names the job. The Optimizer's recommended spend reflects the job.
- **Carried through.** The job goes with Run in Scenario runner, shared links (a new link version; old links still open) and Gordon's guided setup.
- **Unchanged.** With no job, every result is exactly what it is today.
- **Audience and limits.** Every visitor (Free). One job, no 401(k), no separate raises, no state tax, no Social Security earnings test.

## Clarifications

### Session 2026-12-08

- Q: How does a job fit with the date the plan starts? → A: The Retire On date becomes the **Plan start date**. The balances are as of that date and nothing before it is simulated. A job can run from the plan's start (or already be running) until its end date.
- Q: How many jobs? → A: One.
- Q: Can part of the pay go to a 401(k) or other pre-tax plan? → A: Not in this feature. All pay is taxed, and what's left after spending is saved to Brokerage. A 401(k) can be a later feature.
- Q: Who can use the Employment tab? → A: Every visitor, Free included. There is no paid feature, badge or lock on it.
- Q: Is the end date the last day paid for, or the first day no longer working? → A: The last day worked: a paycheck falling on the end date counts.
- Q: With a job, may the Optimizer recommend starting Social Security while the job still runs, before 67? → A: No. It weighs only start ages after the job ends or at 67 or later (the Social Security earnings test isn't modeled, so an earlier claim while working would look better than it is). With no job, nothing changes.
- Q: How does the Optimal page's claiming-age table show the ages skipped because of the job? → A: Each skipped age keeps its row and its benefit, with "Not weighed: before 67 while still working" in place of its spend; the benefit curve keeps every age.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A Scenario runner run counts a job's pay (Priority: P1)

A visitor on the Scenario runner still works and plans to stop in 4 years. On the new Employment tab they enter their gross monthly pay, a start date (the plan's start) and an end date 4 years later, then press Run.
- **While the job runs:** its pay, after federal income tax and payroll tax, covers the monthly withdrawal first, so the accounts aren't drawn on. Pay left over after spending is saved to Brokerage.
- **After the job ends:** the plan lives on its balances, including what the job saved, as it does today.

The year table shows each working year's wages, payroll tax and the amount saved, and the summary names the job.

**Why this priority**: This is the feature. Without it the app can't answer "how much can I spend?" for anyone still working.

**Independent Test**: On the Scenario runner, enter a job and run. Check that the working years show wages, payroll tax and a surplus saved to Brokerage, that their withdrawals from the accounts fall accordingly, and that survival is at least what the same plan gets without the job.

**Acceptance Scenarios**:

1. **Given** a job whose after-tax pay is more than the year's spending, **When** the visitor runs, **Then** that year draws nothing from the accounts for spending, and the excess is saved to Brokerage (its balance and its cost basis both rise by it).
2. **Given** a job whose after-tax pay is less than the year's spending, **When** the visitor runs, **Then** the accounts supply only the difference.
3. **Given** a job ending partway through a year, **When** the visitor runs, **Then** that year counts only the paychecks before the end date. The start year likewise counts only the paychecks from the start date.
4. **Given** a working year, **When** the visitor reads its row in the year table, **Then** it shows the wages with the other income, the payroll tax with the other taxes, and the income tax on wages in the "who paid the tax" note. Net after taxes still equals the year's spending plus any Medicare surcharge plus what was saved to Brokerage.
5. **Given** a job, **When** the visitor reads the summary's More detail, **Then** it names the job: its gross monthly pay and its dates.
6. **Given** an Employment tab left at 0 pay (the default), **When** the visitor runs, **Then** the results are exactly what they were before this feature.

---

### User Story 2 - The Optimizer's spend counts the job (Priority: P2)

On the Optimizer, a visitor enters the same job on its Employment tab and presses Find optimal. The recommended monthly spend that survives 82.5% of markets accounts for the job's pay and for what it saves. Run in Scenario runner carries the job to the runner, and the runner's Optimize button uses the job the runner has.

**Why this priority**: The Optimizer is the app's answer to "how much can I spend?", so it must see the job too. It builds on Story 1's model.

**Independent Test**: On the Optimal page, find the optimal spend with and without a job (the same other inputs). The spend with the job is higher. Run in Scenario runner opens the runner with the job filled in.

**Acceptance Scenarios**:

1. **Given** the Optimal page's defaults plus a job, **When** the visitor presses Find optimal, **Then** the recommended spend is higher than without the job.
2. **Given** a result with a job, **When** the visitor presses Run in Scenario runner, **Then** the runner's Employment tab holds the same job.
3. **Given** a job on the Scenario runner, **When** the visitor presses Optimize, **Then** the Optimizer runs with that job.
4. **Given** a job ending on the visitor's 64th birthday, **When** the visitor presses Find optimal, **Then** the Social Security start ages it weighs are 64 through 70; with a job ending at 69, they are 67 through 70.
5. **Given** a Free visitor, **When** they enter a job on either page, **Then** it is accepted and used (the Free teaser on the Optimal page reflects it).

---

### User Story 3 - Links and Gordon carry the job (Priority: P3)

A visitor shares their scenario: the link includes the job, and opening it fills the Employment tab. Old shared links still open as before, with no job. Gordon's guided setup asks whether the visitor is still working, takes the gross monthly pay and the date the job ends, and fills the Employment tab.

**Why this priority**: These are the ways a scenario travels or gets entered; they should not lose the job. They come after the job works on both pages.

**Independent Test**: Share a scenario with a job and open the link in a new tab; the job is filled in and the run matches. Open a link made before this feature; it opens with no job. Walk Gordon's setup answering with a job; the Employment tab is filled.

**Acceptance Scenarios**:

1. **Given** a run with a job, **When** the visitor shares it and the link is opened, **Then** the Employment tab has the same pay and dates.
2. **Given** a link made before this feature, **When** it is opened, **Then** it opens as before, with no job.
3. **Given** Gordon's guided setup, **When** the visitor says they are still working and gives a pay and an end date, **Then** the Employment tab is filled with that pay, starting on the plan's start date and ending on that date. **When** they say no, **Then** the tab stays at 0.

---

### Edge Cases

- **Start before the plan start:** the job is already running. Only paychecks from the plan's start count.
- **End after the plan ends:** paychecks stop when the plan ends.
- **Pay above 0 with a missing date:** the page asks for it, and the server refuses it with a field error.
- **A start date on or after the end date:** the page and the server refuse it.
- **An end date on or before the plan start:** the job is over before the plan begins. The page and the server refuse it, so a visitor isn't misled into thinking it counts.
- **A start date on or after the plan's end:** refused the same way.
- **A paycheck on the end date:** it counts, since the end date is the last day worked.
- **Pay of 0:** no job, whatever the dates say; the dates aren't checked.
- **High pay:** Social Security payroll tax stops at the year's wage base, and the additional Medicare tax applies above its threshold (single or married).
- **A working year with Roth conversions allowed:** conversions fill only the bracket room left above the wages, so they shrink or stop while working.
- **A working year and Medicare's income surcharge:** wages count toward the income that sets the surcharge two years later.
- **A Social Security start before the job ends and before 67:** the Employment tab notes that the Social Security earnings test (benefits withheld while working before full retirement age) isn't modeled.

## Requirements *(mandatory)*

### Functional Requirements

**The input**
- **FR-001**: Both the Scenario runner and the Optimizer MUST have an **Employment** tab, placed after Other Income, holding one job's gross monthly pay (default 0), start date and end date.
- **FR-002**: The start date MUST default to the plan start date and follow it until the visitor changes the start date.
- **FR-003**: A pay above 0 MUST require both dates. The start date must be before the end date, the end date after the plan start, and the start date before the plan's end. The page MUST flag a violation on the field, and the server MUST refuse it with a field error in the page's language.
- **FR-004**: The Employment tab MUST be available to every visitor (Free included), with no lock or paid badge.
- **FR-005**: The "Retire On Date" label MUST become "Plan start date" on both pages, with its tooltip and related wording updated to match (including money arriving's "years after retiring", which becomes "years after the plan starts"). The default date MUST stay the same.

**The model**
- **FR-006**: The job MUST pay monthly on the start date's day of the month, from the start date through the end date (the last day worked, so a paycheck on the end date counts), counting only paychecks inside the plan.
- **FR-007**: The gross monthly pay MUST be in today's dollars and rise each year with the model's inflation, like spending and Social Security.
- **FR-008**: Wages MUST be ordinary income taxed in the federal brackets first, before Social Security, annuities, required distributions, withdrawals and conversions, which stack on top of them.
- **FR-009**: Wages MUST bear the employee's payroll tax: Social Security tax on wages up to the year's wage base (inflated like the brackets), Medicare tax on all wages, and the additional Medicare tax above its threshold for the filing status (not inflated). Payroll tax MUST be reported separately from income tax.
- **FR-010**: The year's after-tax pay (after income tax and payroll tax) MUST cover the year's spending need first. Any excess MUST be saved to Brokerage as basis (balance and cost basis both rise), like surplus Social Security.
- **FR-011**: Wages MUST count in the income that sets Medicare's income surcharge two years later.
- **FR-012**: With no job, every result MUST be bit-identical to the results before this feature: Scenario runner runs, the Optimizer's results, and the Strategy Lab's numbers.

**Results**
- **FR-013**: The Scenario runner's year table MUST show each year's wages with the other income, its payroll tax with the other taxes, and the income tax on wages in the "who paid the tax" note. Net after taxes MUST still equal spending plus any Medicare surcharge plus what was saved to Brokerage.
- **FR-014**: The summary's More detail MUST name the job (its gross monthly pay and dates) when there is one.
- **FR-015**: A failed run's shortfall note MUST count wages among the income the year still receives.
- **FR-016**: The year's lifetime and per-run tax totals MUST include payroll tax.
- **FR-017**: For a Free visitor, the income tax on wages is part of the tax detail shown as a teaser (like the other "who paid" parts), while payroll tax stays visible so the tax totals add up.

**Carried through**
- **FR-018**: The Optimizer MUST use the job in its search, and Run in Scenario runner MUST carry it to the Scenario runner. A hand-off without a job (from before this feature) means no job.
- **FR-019**: The Scenario runner's Optimize and Optimize Social Security MUST use the runner's job.
- **FR-020**: Shared links MUST carry the job in a new link version. Links of every earlier version MUST still open, with no job.
- **FR-021**: Gordon's guided setup MUST ask whether the visitor is still working, take the gross monthly pay and the end date, and fill the Employment tab (start = plan start). "No" leaves no job.
- **FR-022**: When the Social Security start date is before both the job's end and age 67, the Employment tab MUST say that the Social Security earnings test isn't modeled.
- **FR-023**: With a job, the Optimizer and the Scenario runner's Optimize Social Security MUST weigh only Social Security start ages (each birthday from 62 to 70) on or after the job's end date, or at 67 or later. Ages 67 to 70 are therefore always weighed. With no job, the ages weighed are unchanged.
- **FR-024**: The Optimal page's claiming-age table MUST keep a row for each age skipped under FR-023, showing its benefit and a note that it wasn't weighed (before 67 while still working) in place of its spend and plan. The benefit curve MUST still show every age.
- **FR-025**: All new visible text MUST be in English and Spanish.

### Key Entities

- **Job (employment)**: one W-2 job in a scenario: gross monthly pay in today's dollars, start date and end date. Optional; none by default.
- **Working year**: a year of the plan with at least one paycheck. It has wages, the income tax on them, payroll tax, and the surplus saved to Brokerage.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With no job, Scenario runner runs on fixed random seeds and the Optimizer's result for the Optimal page's defaults are identical, number for number, to the results before this feature.
- **SC-002**: In every working year of every run, wages + withdrawals − all taxes (income and payroll) equals spending + any Medicare surcharge + the amount saved to Brokerage, to the cent.
- **SC-003**: A job whose after-tax pay exceeds spending saves exactly the excess to Brokerage that year, raising the balance and the basis by the same amount.
- **SC-004**: Payroll tax matches the payroll tax rules to the cent for pay below the wage base, above the wage base, and above the additional Medicare threshold (single and married).
- **SC-005**: On the Optimal page's defaults, adding a job raises the recommended 82.5% spend, and Find optimal still completes in about the same time (within 10% of the time without a job).
- **SC-006**: A visitor can enter a job and see its effect in under a minute: one tab, three fields, Run.
- **SC-007**: Every shared link made before this feature still opens and runs as before.

## Assumptions

- The plan's start is still the first day simulated; balances are as of that date. Nothing before it (such as earlier working years) is modeled.
- Federal tax only, as today: no state or local income tax, and no state payroll taxes.
- Pay keeps pace with the model's inflation; there are no separate raises or bonuses.
- No 401(k), IRA or other pre-tax contributions, and no employer match.
- The Social Security earnings test isn't modeled (see FR-022).
- One job, one person's: a second earner's job is out of scope (a later feature). Payroll tax's wage base applies to the one job; the additional Medicare threshold uses the household's filing status.
- Medicare's income surcharge still isn't charged in the plan's first two years, as before (its lookback years are before the plan).
- The Strategy Lab's households have no job, so its measurements don't change; its stored runs start fresh because the year report gains fields.
