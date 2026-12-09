# Contract: shared links (version 3) and the Optimizer hand-off

## Shared scenario links (`scenario-link.js`)

- **Version 3** writes exactly what version 2 writes (its `FIELDS`, the money-arriving rows and the annuity rows), then the job:
  - its monthly gross pay, a whole number;
  - then, only when the pay is above 0, its start date and end date as `yyyymmdd`.
- **The prefix** is `s=3.`.
- **Older links:**
  - `decode` accepts versions 1, 2 and 3;
  - versions 1 and 2 decode with no job (`employment` absent);
  - a link of any other version decodes to `null`, as before.
- **`featuresNeeded`** is unchanged: the job needs no paid feature.
- **Tests** pin a version 3 link with a job, keep the pinned version 1 and 2 links, and check that `s=4.` is refused.

## Optimizer → Scenario runner hand-off (`simulatorHandoff`, sessionStorage)

- **The version stays 3.** It adds an optional `employment: { monthlyGross, startDate, endDate }`, present only when the Optimizer's request had a job.
- **A hand-off without it** (from before this feature, or with no job) means no job.
- **`applySimulatorHandoff`** fills the Employment tab through `Inputs.setEmployment(h.employment ?? null)`. Null sets the pay to 0 and the start to the plan start, and clears the end.

## The runner's own requests

`runRequest()` adds `employment` (from `Inputs.readEmployment`), so Run, Optimize and Optimize Social Security all send it.
