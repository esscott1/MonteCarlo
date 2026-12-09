# Implementation Plan: An Employment tab, a W-2 job's pay as income

**Branch**: `feature/118-employment` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/004-employment/spec.md` (issue #118)

## Summary

Core gains one optional input, `Employment(MonthlyGross, Start, End)`: one person's W-2 job.
- **Precomputed per year.** `RetirementTimeline.Build` works out each year's paychecks, wages and payroll tax. None of these depend on markets.
- **In the year loop.** `RunSimulator.SimulateYear` takes the wages first, through a new `WageYear` step shaped like `AnnuityYear`. It runs before Social Security, which now stacks its tax on the wages.
  - After-tax pay (net of income tax and payroll tax) covers the year's need.
  - The excess is saved to Brokerage as basis.
  - Everything after it (the annuity, the RMD, withdrawals, conversions, MAGI) stacks on top of the wages.
- **Unchanged without a job.** The wage step is skipped entirely when a year has no wages, so those runs are bit-identical.

**Social Security start ages.** With a job, the Optimizer and Optimize Social Security weigh only the start ages on or after the job ends, or at 67 or later (`SpendingOptimizer.AgesWeighed`). The Optimal page lists the skipped ages from a new `SpendOptimum.NotWeighed`.

**The Web.**
- `EmploymentRequest` validates the job and maps it to Core on both endpoints.
- `inputs.js` adds the shared Employment tab between Other Income and Annuity.
- The runner's year table, summary and shortfall note show wages and payroll tax.
- The hand-off, shared links (version 3) and Gordon carry the job.
- "Retire On Date" becomes "Plan start date".

## Technical Context

**Language/Version**: C# on .NET 10 (`net10.0`); browser JavaScript (ES2020, no framework, no build step); Node 22 for JS tests

**Primary Dependencies**: ASP.NET Core minimal API (existing). No new packages.

**Storage**: N/A. Shared links stay in the URL hash, and the hand-off stays in `sessionStorage`.

**Testing**:
- xUnit: Core, Optimizer, Web and StrategyLab test projects.
- `node --test`: i18n, scenario-link, Gordon and run-story.
- A browser check of both pages.

**Target Platform**: Azure App Service (Linux); current desktop and mobile browsers

**Project Type**: Web app over a simulation library (Core) and an optimizer library

**Performance Goals**:
- No measurable change to engine speed.
- The Optimal page's defaults with a job take no longer than without one (SC-005). A job that ends before 67 weighs fewer claiming ages, so fewer steps run.

**Constraints**:
- **Bit-identical without a job** (FR-012, SC-001): seeded engine runs, the Optimal default result and the Strategy Lab's numbers.
- **The hot path stays allocation-free.** Wages and payroll tax are precomputed fields on `RetirementYear`, and the loop only reads them.
- **Federal tax only.** Payroll tax is separate from income tax; it never enters `OrdinaryTaxAmount`, the brackets or the conversion lines.
- **Free for every visitor.** No feature id, badge or lock.
- **English and Spanish** for every new string.

**Scale/Scope**: one job per scenario; two pages; about 25 files.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | How |
|---|---|---|
| I. The goal decides | Pass | No change to how the app picks the withdrawal order, conversion line or tax funding. Wages only change the income those choices stack on, and `AutomaticStrategy` measures them as it does today. The Strategy Lab's households have no job, so a lab rerun isn't needed to decide anything. A `--quick` run confirms the summary is unchanged. |
| II. One engine | Pass | Wages, their tax and payroll tax live in Core only. The Optimizer reads them through the template and its timeline. The Web maps the request and formats the output. |
| III. Tested before it ships | Pass | Tests pin payroll tax, paychecks, cash flow, who-paid sums, lean/full agreement, bit-identity, the start-age rule, the request contract, pages, links and Gordon, plus a browser check. |
| IV. English and Spanish | Pass | New `data-i18n` and `t()` keys with Spanish, and the review sheet regenerated. |
| V. Paid features in one place | Pass (n/a) | Free for every visitor, so there are no locks and no server refusals to add. |

Post-design re-check: still passes. The design adds no settings for the app's own choices, and no math outside Core.

## Project Structure

### Documentation (this feature)

```text
specs/004-employment/
├── spec.md
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1-R9
├── data-model.md        # Phase 1: Employment, RetirementYear/RunYearDetail fields, SpendOptimum.NotWeighed
├── quickstart.md        # Phase 1: how to check it end to end
├── contracts/
│   ├── employment-request.md   # /api/run and /api/optimal: the employment object and its errors
│   ├── optimal-result.md       # notWeighed in the result
│   └── links-and-handoff.md    # scenario link v3, hand-off employment
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── Employment.cs                  # new public record
├── PayrollTax.cs                  # new: the employee's FICA for a year
├── WageYear.cs                    # new: a year's wage step (tax, need, surplus)
├── SimulationParameters.cs        # + Employment?
├── RetirementTimeline.cs          # + WageMonths, WageIncome, PayrollTax per year
├── SocialSecurityYear.cs          # + baseIncome (default 0)
├── RunSimulator.cs                # wage step first; bases, deposits, Report
├── RunYearDetail.cs, RunSummary.cs  # new fields; lifetime taxes include payroll

MonteCarloSimulation.Optimizer/
├── SpendingOptimizer.cs           # AgesWeighed; TotalSteps and Plan use it; NotWeighed
├── SocialSecurityOptimizer.cs     # weighs AgesWeighed only
├── OptimizationModels.cs          # SpendOptimum.NotWeighed
├── PathSimulator.cs               # upper bound adds wages
├── AnnuityPurchase.cs             # after-tax sale estimate on top of year-0 wages
└── ParametersCopy.cs              # copies Employment

MonteCarloSimulation.StrategyLab/
├── Scenario.cs, PathRunner.cs     # copy Employment; upper bound adds wages

MonteCarloSimulation.Web/
├── EmploymentRequest.cs           # new: request, validation, ToEmployment
├── RunRequest.cs, OptimalRequest.cs, MoneyArrivalRequest.cs, AnnuityRequest.cs  # wiring and wording
├── FreeRunView.cs                 # WageTax is tax detail
└── wwwroot/
    ├── index.html, optimal.html   # Employment tab; Plan start date
    ├── inputs.js                  # initEmployment / readEmployment / setEmployment
    ├── app.js, optimal.js         # results, hand-off, Optimize, claiming table
    ├── scenario-link.js, run-story.js, gordon-script.js, gordon.js
    ├── styles.css
    └── i18n/en.json, es.json

Tests: Core.Tests (PayrollTaxTests, EmploymentTests, CashFlowTests, ComponentTests, LeanRunTests),
Optimizer.Tests, StrategyLab.Tests (copier), Web.Tests (Run/Optimal endpoint, Pages, FreeRunView),
tools/scenario-link, tools/gordon, tools/run-story, tools/i18n.
```

**Structure Decision**: the existing eight-project solution. No new projects. Core gains three small files; everything else extends existing files following their current patterns.

## Design

### Core (FR-006 to FR-012, FR-016)

- **`Employment`** (public record): `MonthlyGross` (today's dollars), `Start` and `End` (`DateOnly`). Paychecks fall on `Start`'s day of the month, from `Start` through `End` inclusive (R2).
- **`RetirementTimeline.Build`** adds to `RetirementYear`:
  - **`WageMonths`** = `SocialSecurityPayments(job.Start, start, min(stop, job.End.AddDays(1)))`, the existing monthly counter.
  - **`WageIncome`** = `MonthlyGross × InflationFactor × WageMonths`.
  - **`PayrollTax`** = `PayrollTax.For(WageIncome, inflationFactor, FilingStatus)`.
  - With no job, all three are 0.
- **`PayrollTax.For`** (R3):
  - 6.2% of wages up to the wage base, which is 184,500 for 2026 (confirmed against SSA's 2026 fact sheet during implementation) times `InflationFactor`;
  - plus 1.45% of all wages;
  - plus 0.9% of wages above 200,000 (single) or 250,000 (married), which are fixed and not inflated.
- **`WageYear(Gross, Tax, PayrollTax, Need, Surplus)`**: `Compute(wages, payrollTax, taxYear, need)` with `Tax = taxYear.OrdinaryTax(wages)`; `net = wages − Tax − payrollTax`. `None(need)` covers a year without wages.
- **`SocialSecurityYear.Compute(benefit, taxYear, spending, baseIncome = 0)`**: tax becomes `IncrementalOrdinaryTax(baseIncome, taxable)` when the base is above 0, and stays `OrdinaryTax(taxable)` otherwise (R4).
- **`RunSimulator.SimulateYear`**:
  - `wage = year.WageIncome > 0 ? WageYear.Compute(…, spending + irmaa) : WageYear.None(spending + irmaa)`.
  - Social Security takes `wage.Need` and `baseIncome: wage.Gross`.
  - The annuity's base becomes `wage.Gross + ss.Taxable`, the RMD's base adds `wage.Gross`, and `baseOrdinaryIncome` adds `wage.Gross`. MAGI and conversions follow from these.
  - `DepositBrokerageCash(wage.Surplus)` sits with the other surpluses.
  - `YearStep` carries `Wage`.
- **`Report`** sets `WageIncome`, `WageMonths`, `WageTax` and `PayrollTax`. `IncomeSurplusToBrokerage` adds `wage.Surplus`, and the blended rate's gross adds the wages. `RunSummary.LifetimeTaxesPaid` adds `PayrollTax`.
- **Without a job:**
  - each added wage term is `+ 0.0`, which leaves a double unchanged;
  - the Social Security tax takes its old path;
  - so runs are bit-identical. A baseline comparison checks it.

### Optimizer (FR-018, FR-023, FR-024)

- **`SpendingOptimizer.AgesWeighed(template)`**: the ages in `ClaimingAges` whose birthday is on or after `Employment.End`, or which are 67 or more (R6). Without a job it is `ClaimingAges` itself.
- **Searches use it:** `Plan`, `TotalSteps`, `ArrivalSteps` and `ScreenPurchases` use it in place of `ClaimingAges`.
- **`SpendOptimum.NotWeighed`** lists the skipped ages as `NotWeighedAge(Age, StartDate, MonthlyBenefit)` (R7). It is empty without a job.
- **`SocialSecurityOptimizer.BestClaim`** weighs `AgesWeighed` only. The entered claim is still measured, as today.
- **Other changes:**
  - `PathSimulator`'s first upper bound adds `Σ year.WageIncome`, and so does the Strategy Lab's `PathRunner`.
  - `AnnuityPurchase.AfterTaxAmounts` grosses up the Brokerage sale on top of year 0's wages (R8).
  - `ParametersCopy` and `Scenario.Copy` copy `Employment`.

### Web (FR-001 to FR-005, FR-013 to FR-025)

- **`EmploymentRequest`** (`monthlyGross`, `startDate`, `endDate`):
  - It is used by `RunRequest` (so `SocialSecurityRequest` and the runner's Optimize get it) and `OptimalRequest`.
  - `Validate` checks it per [contracts/employment-request.md](contracts/employment-request.md).
  - `ToEmployment()` returns null for 0 pay.
  - `ToParameters()` sets it and echoes `parameters.employment`. `OptimalRequest.ToInputs()` sets it on its template.
- **Free tax detail:** `FreeRunView.TaxDetailFields` adds `WageTax`; `PayrollTax` stays visible (R9).
- **Wording:**
  - `form.retireOn` becomes "Plan start date", and its tooltips change to match.
  - The money-arriving label and `MoneyArrivalRequest`'s message say "years after the plan starts". So do the matching `server.*` template and the test strings.
  - `AnnuityRequest`'s purchase-date message says "the plan start date".
- **Pages:**
  - **Placement:** the tab button `tab-employment` and panel `panel-employment` (`one-column`) go between Other Income and Annuity on both pages.
  - **Fields:** `employmentMonthlyGross` (money field, default 0, sized for 10,000), `employmentStartDate` and `employmentEndDate`.
  - **Hints:** a note on what the job does. The runner adds the earnings-test note (FR-022), shown when the Social Security start date is before both the end date and the 67th birthday. The Optimal page says early ages aren't weighed while working.
  - **Behaviour:** `Inputs.initEmployment` makes the start follow the plan start until edited (like `initSocialSecurityDefault`), and requires the end date while the pay is above 0 (custom validity).
- **Runner results (`app.js`):**
  - `yearWithdrawals` adds `wageIncome`;
  - `withdrawalBreakdown` adds a Wages line;
  - `taxesBreakdown` adds a Payroll tax line, and the total includes it;
  - `ordinaryTaxSourcesNote` adds the wage part;
  - the net note names wage surplus;
  - `employmentLine` in More detail;
  - `RunStory.yearShortfall` counts `wageIncome`.
- **Optimal page (`optimal.js`):**
  - `readRequest` sends `employment`;
  - `renderClaimingTable` merges `notWeighed` rows, showing the benefit and the "Not weighed" note;
  - `simulatorHandoff` adds `employment` when there's a job.
- **Hand-off and Optimize (`app.js`):**
  - `applySimulatorHandoff` fills it through `Inputs.setEmployment`;
  - `runRequest()` sends it, so Optimize and Optimize Social Security get it.
- **Links:** `scenario-link.js` version 3 = version 2's fields, then the job (pay, then start and end only when the pay is above 0). Versions 1 and 2 decode with no job ([contracts/links-and-handoff.md](contracts/links-and-handoff.md)).
- **Gordon:**
  - **New steps** `job`, then `jobEnd` when there is one, after the balances.
  - **Page actions** `setJobPay` and `setJobEnd`. The start date is the plan start.
  - **Plan-start question:** reworded to "When should your plan start? Usually today if you're still working, or the day you retire."
  - **Example household:** no job.

## Complexity Tracking

No constitution violations to justify.
