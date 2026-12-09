# Research: Roth IRA contributions from a job's pay in working years

## R1. The 2026 figures

- **Decision:**
  - IRA limit: $7,500 a person.
  - Catch-up: $1,100 a person, at 50 or older.
  - Roth phase-out by modified AGI: $153,000-$168,000 single, $242,000-$252,000 married filing jointly.
  - All in 2026 dollars, as constants beside the 2026 bracket tables.
- **Source:** IRS Notice 2025-67 and the IRS newsroom release "401(k) limit increases to $24,500 for 2026, IRA limit increases to $7,500". Publication 590-A agrees.
- **Indexing:** each year multiplies them by the year's `InflationFactor`, like the brackets (FR-003). The IRS rounds the limit to $500 steps and the catch-up to $100 steps; the model doesn't round, like its brackets. The 2027 figures the IRS has already announced aren't used: the model's 2026 base plus its inflation stands in for every later year.
- **Alternatives:** exact rounded IRS figures each year. That would need a table of future years, which doesn't exist, and the brackets aren't handled that way either.

## R2. Who may contribute, and how much

- **Decision:**
  - The year's limit is `people × (limit + catch-up if 50+)`, times the inflation factor:
    - `people` is 1 for single and 2 for married filing jointly (a spousal IRA funded by the one job's wages);
    - "50 or older" means the age reached in the calendar year (`CalendarYear − Birthdate.Year ≥ 50`), the rule the RMD age already uses;
    - both spouses are the household's age, as elsewhere in the model.
  - The contribution is capped at the year's wages: total compensation (IRS Pub. 590-A). With two IRAs, the two together are capped at the one job's wages.
  - The limit is annual, never prorated for a partial year; the wage cap handles short years.
- **Alternatives:** prorating for a partial first or last working year. The law doesn't prorate: a contribution needs only enough compensation in the year.

## R3. The phase-out

- **Decision:**
  - **Income measured:** the year's Roth MAGI is its ordinary income without the conversion (wages, taxable Social Security, the taxable annuity part, the RMD and the Tax Deferred draw) plus its realized gains, all measured before the contribution's own sale and before 0% harvesting.
  - **Reduction:** linear between the low and high ends: `limit × (high − MAGI) / (high − low)`, clamped to `[0, limit]`.
  - **Not modeled:** the IRS's rounding up to $10 and its $200 floor (immaterial at this scale).
- **Rationale:**
  - Roth MAGI is AGI less conversion income (Pub. 590-A, Worksheet 2-1), so a conversion never cuts the contribution.
  - Measuring before the contribution's own sale and the harvest avoids a circular solve: the sale's gains would raise MAGI, which lowers the limit, which shrinks the sale. Both are small next to the phase-out thresholds, and in practice their gains sit in the 0% band, far below them.
- **Alternatives:** a bisection on the circular limit. That's exact but adds a solve every working year, for a difference only households near $150k+ of income could see.

## R4. Where the money comes from and when

- **Decision:** after the year's withdrawals, conversion and any annuity purchase tax, and before 0% harvesting and the deposits:
  1. **From the surplus.** The contribution takes the year's income surplus first, in this order: wage, Social Security, annuity, RMD. That's cash that would otherwise be deposited to Brokerage as basis, so no gain is realized.
  2. **From Brokerage.** The rest comes from a Brokerage sale. Its net is capped by `TaxYear.BrokerageNetCapacity` and (the owner's follow-up, `ZeroRateSale`) by the 0% room left, `TaxYear.ZeroRateGainRoom ÷ gain fraction`, so the sale pays no tax. The lab's `AnySale` drops the 0% cap: its sale is grossed up by `TaxYear.GrossUpBrokerageSale` on top of the year's final ordinary income and every gain realized so far, the same way `PurchaseYear.PayGainsTax` and a conversion's tax sale are priced. The sale's gains join the year's realized gains, so its tax is in the year's capital gains tax and its gains count in MAGI (IRMAA two years on).
  3. **Harvesting.** It runs after, on whatever 0% room is left.
  4. **Deposits.** Each surplus is deposited less what went to Roth.
- **Skipped** in a year that already fails: a shortfall, a negative balance, or a purchase it couldn't pay.
- **Rationale:**
  - Cash first means no tax for the part the pay covers.
  - Selling before harvesting lets the sale's gains use the 0% band before the harvest does.
  - Pricing the sale on top of everything else keeps every other step's tax exact, which is the convention every later step in the year follows.
- **Alternatives:**
  - Depositing all cash and then selling Brokerage proportionally. Average-cost basis would realize gains on cash that was just deposited.
  - Contributing before the withdrawal plan. The plan's need would then have to include the contribution, which changes the strategies.

## R5. The rule switch and the Strategy Lab

- **Decision:**
  - **Switch.** A new `SimulationParameters.RothContributions` (`RothContributionRule`: `ZeroRateSale`, the default, `None`, or the lab's `AnySale` and `SurplusOnly`) turns the step off. It isn't a user input; like `ConversionTaxFunding`, `/api/run` and `/api/optimal` never set it.
  - **Lab set.** A new candidate set, `--set contributions`:
    - the app's eight (order, line) pairs (`Candidates.AppPolicies` × W1/W2), each with contributions off and on: 16 combinations;
    - the baseline is W2+C1 with contributions off.
  - **Households.** They're the main set's, each given a job drawn from its own seeded `Random`, so the main, funding and schedules sets are unchanged:
    - gross pay of $3,000-$20,000 a month, log-uniform;
    - starting on the plan start, lasting 1-15 years, and never past the plan's end.
  - **Comparison.** Per household, the best 82.5% spend of the eight pairs with contributions against the best without them, which is the per-household pick the app makes. The lab reports:
    - the mean change, with its 95% interval (the lab's existing interval helper);
    - the share of households lowered by more than 0.5%;
    - the share raised.
  - **The bar (FR-006).** More than 5% of households lowered by more than 0.5% means the rule must become a per-household choice.
- **Rationale:** a separate set keeps the published main numbers bit-identical (FR-008), and the households are the same people with a job added, so the comparison is paired.
- **Alternatives:**
  - Adding jobs to the main set's households. That changes every published number.
  - Comparing under W2+C1 only. That's not what the app does: it picks a pair per household.

## R6. Publishing to Model Info

- **Decision:**
  - `--set contributions --publish` writes only a new `Summary.Contributions` section into the published `wwwroot/model-info/strategy-lab.json`. It reads the file, sets that one property, writes it back, and keeps everything else as it is.
  - The main set's `--publish` keeps a published `Contributions` section when it has no contributions run of its own.
  - Model Info shows a new section from it.
- **Rationale:** the main, funding and schedules numbers don't change (no job, so bit-identical). Rerunning all of them, over an hour of runs, only to add one section would republish identical numbers. The lab test that deserializes the published file into the current `Summary` still holds, since the new property is nullable.
- **Alternatives:** a full republish after running every set. That's correct but costly, and the main `--publish` path stays available for when an engine change needs it.

## R7. If the bar fails

- **Decision:** stop and report to the owner before building the fallback.
- **What the fallback would be:** a per-household choice in `AutomaticStrategy` and `SpendingOptimizer.BestCandidate`. It doubles their candidates for households with a job, and it changes the app's speed and its search.
- **Rationale:** that's a new decision about speed and design, so it belongs with the owner. The tasks list it as a conditional phase.
