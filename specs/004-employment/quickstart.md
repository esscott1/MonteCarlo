# Quickstart: checking the Employment tab end to end

## Before changing anything

Save the baselines, so step 3 can show that results without a job are unchanged.
- Seeded engine outputs: the full year detail of a few households, each order and conversion target.
- The Optimal page's default result (`SpendingOptimizer.Optimize` on the page's defaults).

Save them to the session scratchpad, not the repo.

## Automated checks

1. `dotnet test MonteCarlo.sln -c Release`. The suites are Core, Strategy Lab, Optimizer and Web, all passing. They pin:
   - payroll tax, paychecks, cash flow, who-paid sums and lean/full agreement with a job;
   - the start-age rule and `notWeighed`;
   - the request contract ([contracts/employment-request.md](contracts/employment-request.md));
   - the six tabs on each page, and the Free view.
2. From Git Bash: `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. This covers i18n, scenario links (v1, v2 and v3), Gordon and run-story.
3. Compare the baselines without a job: they must be identical.
4. Time the Optimal page's default request in Release on 12 cores, with and without a job, and report the durations.
5. Optional: `dotnet run -c Release --project MonteCarloSimulation.StrategyLab -- --quick`. The summary's numbers match the last published ones; only the fingerprint folder is new.

## In a browser

Run `dotnet run --project MonteCarloSimulation.Web` and open http://localhost:5091.

**1. A Scenario runner run with a job.** As a Free visitor (no code), go to the Employment tab and enter 10,000 a month, start = the plan start date, end 4 years later. Run, and check:
- the working years show **Wages**, **Payroll tax** and the surplus saved to Brokerage;
- their account withdrawals are 0;
- later years draw on the larger Brokerage;
- More detail names the job.

**2. Field checks.**
- Pay above 0 with the end date cleared: the page flags the end date.
- An end date before the start date: flagged.
- Pay of 0: the dates are ignored.

**3. Earnings-test note.** Set Social Security to start at 62, before the job ends. The Employment tab shows the note that the earnings test isn't modeled.

**4. Optimal page.** Unlock Plus with a code on `/access.html`, then use the same job.
- Find optimal: the 82.5% spend is higher than without the job.
- The claiming-age table shows the ages before the job's end and before 67 as "Not weighed".
- Run in Scenario runner: the runner's Employment tab holds the job.

**5. Runner's Optimize and Optimize Social Security.** With the job, neither recommends a start age before the job ends and before 67.

**6. Links.** Press Share scenario and open the link in a new tab: the job is filled in. An old version 2 link still opens, with no job.

**7. Gordon.**
- Answer "still working" with a pay and an end date: the tab is filled.
- Answer "no": the pay stays 0.

**8. Spanish.** Switch to Español: the tab, notes and table lines are translated.

**9. Plan start date.** The Demographics label reads "Plan start date" on both pages.
