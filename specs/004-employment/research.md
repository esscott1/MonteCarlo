# Research: An Employment tab, a W-2 job's pay as income

Each decision lists what was chosen, why, and what else was considered.

## R1. Where wages enter the engine

- **Decision**: Precompute each year's paychecks, wages and payroll tax in `RetirementTimeline.Build`, as fields on `RetirementYear`. Apply them in `RunSimulator.SimulateYear` through a new `WageYear` step, placed before Social Security.
- **Rationale**:
  - Wages don't depend on markets, like Social Security and owned annuities, which are already precomputed this way.
  - The year loop only reads fields, so the hot path stays allocation-free. The lean (`Survives`) and full (`Simulate`) modes share the step automatically.
- **Alternatives**:
  - Computing paychecks inside the loop: repeated work for every path and every spend in the Optimizer's search.
  - Treating wages as an after-tax "money arriving" deposit: it wouldn't be taxed in the brackets, wouldn't net against spending, and wouldn't move conversions or IRMAA.

## R2. Paycheck dates

- **Decision**:
  - One paycheck a month, on the start date's day of the month, from the start date through the end date (inclusive: the end date is the last day worked).
  - The count reuses `RetirementTimeline.SocialSecurityPayments(first, from, to)` with `to = min(year end, End + 1 day)`.
  - A start before the plan start counts only the paychecks inside the plan.
- **Rationale**:
  - The owner chose the inclusive end date (spec clarification).
  - The existing monthly counter already handles partial years and month-end days.
  - Monthly counting matches how Social Security and annuities are paid in the model.
- **Alternatives**: prorating by days, like `Fraction`. It's smoother, but unlike every other income in the model, and it makes "the end date's paycheck counts" meaningless.

## R3. Payroll tax (FICA, the employee's share)

- **Decision**: `PayrollTax.For(wages, inflationFactor, status)` adds three parts:
  - 6.2% × min(wages, wage base × `inflationFactor`);
  - 1.45% × wages;
  - 0.9% × max(0, wages − threshold), where the threshold is 200,000 for single and 250,000 for married.
- **Figures**:
  - The 2026 Social Security wage base is 184,500, from SSA's 2026 fact sheet. It is checked again when implementing.
  - The wage base is indexed every year, so it is scaled like the brackets.
  - The additional Medicare thresholds are fixed by statute and not indexed, so they are not scaled.
  - The cap is applied to each calendar year's wages, as it is in reality.
- **Rationale**:
  - A W-2 job's take-home pay is materially lower than its income-tax-only figure; for most earners payroll tax is 7.65% of pay.
  - Using the filing status for the 0.9% threshold matches how the extra Medicare tax is settled on a joint return.
- **Alternatives**:
  - Ignoring payroll tax: it would overstate the surplus saved.
  - Including the employer's share: the employee doesn't pay it.

## R4. Stacking order: wages first

- **Decision**:
  - Wages are the base of the ordinary-income stack, so `WageYear.Tax = OrdinaryTax(wages)`.
  - Social Security's tax becomes `IncrementalOrdinaryTax(wages, ssTaxable)`, applied only when wages are above 0.
  - Everything later in the year stacks on `wages + …`: the annuity, the RMD, withdrawals and conversions.
- **Rationale**:
  - The year's total ordinary tax is recomputed from the totals anyway (`Report`), so order only changes how it is split among sources and how the need chain runs.
  - Earned income first matches how people think about a paycheck.
  - The "who paid the tax" parts still telescope to `OrdinaryTaxAmount`.
  - Keeping Social Security's old call when there are no wages guarantees bit-identity, rather than relying on `OrdinaryTax(0) == 0`.
- **Alternatives**: putting wages after the annuity, exactly like `AnnuityYear`. It needs no change to `SocialSecurityYear`, but would credit wages with the lowest brackets last, an odd split for a working household.

## R5. Where the surplus goes

- **Decision**:
  - `wage.Surplus = max(0, net − need)` is deposited with `Accounts.DepositBrokerageCash`, which raises both balance and basis.
  - It is reported inside `IncomeSurplusToBrokerage`, beside surplus Social Security and annuity income.
- **Rationale**:
  - The owner asked for exactly this.
  - It reuses the existing deposit and report, so `CashFlowTests`' identity holds by adding wages to income and payroll tax to taxes.
- **Alternatives**: a separate `WageSurplusToBrokerage` field. Not needed: the year table names the parts from the income lines.

## R6. Social Security start ages with a job

- **Decision**:
  - `SpendingOptimizer.AgesWeighed(template)` = the ages in `ClaimingAges` with `Birthdate.AddYears(age) >= Employment.End`, or with age ≥ 67 (`SocialSecurityCurve.FullRetirementAge`).
  - Without a job it returns `ClaimingAges`.
  - The Optimizer's plan search, its step count and its purchase screening, and `SocialSecurityOptimizer.BestClaim`, all iterate it.
- **Rationale**:
  - This is the owner's answer to the earnings-test question (spec FR-023).
  - Ages 67–70 always qualify, so the list is never empty.
  - Fewer ages means fewer steps and a faster search.
- **Alternatives**:
  - Modeling the earnings test: a larger feature.
  - Leaving all ages in with a note: rejected by the owner.

## R7. Showing skipped ages

- **Decision**:
  - `SpendOptimum.NotWeighed` is a list of `NotWeighedAge(Age, StartDate, MonthlyBenefit)`, empty without a job.
  - `optimal.js`'s claiming-age table merges those rows by age, showing the benefit and the "Not weighed: before 67 while still working" note in place of the spends, order and conversion line.
  - The benefit curve is unchanged.
- **Rationale**:
  - `ClaimingAges` stays a list of searched results, so every consumer is unchanged: the recommendation, the verified survival, purchase screening and the teaser.
  - The page gets what it needs to show the whole range.
- **Alternatives**: nullable spends on `ClaimingAgeResult`. Every consumer would have to handle nulls, and it changes the JSON of searched ages.

## R8. The Optimizer's Brokerage sale estimate

- **Decision**: `AnnuityPurchase.AfterTaxAmounts` grosses up the Brokerage sale with `baseIncome` = year 0's taxable wages, instead of assuming no other income.
- **Rationale**: in a working year the sale's gains no longer sit in an empty 0% band. The old assumption would understate the tax.
- **Alternatives**: leaving it as it is. That is simpler, but it overstates what Brokerage nets in a working year.

## R9. What a Free visitor sees

- **Decision**:
  - `WageTax` joins `FreeRunView.TaxDetailFields`, since it is one of the "who paid" parts, like `SocialSecurityTax`.
  - `PayrollTax`, `WageIncome` and `WageMonths` stay visible.
- **Rationale**:
  - Free visitors can use the job (owner's decision).
  - The year's tax total and net must still add up on screen, so payroll tax can't be hidden.
  - The income-tax split by source is the Plus tax detail it always was.
- **Alternatives**: hiding payroll tax too. A Free visitor's later years would then show a net that doesn't add up.
