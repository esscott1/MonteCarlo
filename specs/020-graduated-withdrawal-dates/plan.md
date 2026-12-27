# Implementation Plan: Graduated withdrawals by date, changing mid-year (Plus)

**Branch**: `feature/153-graduated-withdrawal-dates` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/020-graduated-withdrawal-dates/spec.md`

## Summary

A withdrawal change becomes a **date** (always the first of a month) instead of a whole model year. Core's `WithdrawalChange(int Year, double Amount)` becomes `WithdrawalChange(DateOnly Date, double Amount)`. `RetirementTimeline.Build` works out, per model year, either the one amount in force for the whole year (as today) or, when a change starts strictly inside the year, a precomputed **split**: the share of the year at the starting Withdrawal and the share-weighted sum of the change amounts. `RunSimulator`'s planned spending reads the split when there is one and keeps today's exact expression when there isn't, so every run without a mid-year change is bit-identical (a change on January 1 is "in force for the whole year").

On the page, each Graduated Withdrawals row gains a date field beside its years field. `date-fields.js` gets the pure conversions (years after the plan start ↔ date, nearest and containing first of the month, 2-decimal display) and a range kind for the new field, so the sync is tested in Node. The request sends `date` instead of `year`; shared links move to version 5, and version 4 links decode their whole-year changes to January 1 dates. Optimize keeps its one scaling factor, which now also scales the split.

## Technical Context

**Language/Version**: C# 13 / .NET 10 (Core, Web, Optimizer, StrategyLab); vanilla JavaScript (ES2022) in `wwwroot/`, no build step

**Primary Dependencies**: ASP.NET Core minimal API; no new packages

**Storage**: N/A (nothing stored; shared links are the URL hash)

**Testing**: xUnit (`dotnet test MonteCarlo.sln`), `node --test` for `tools/*/*.test.mjs`

**Target Platform**: Azure App Service (Linux), evergreen browsers

**Project Type**: Web application (engine library + minimal API + static pages)

**Performance Goals**: no measurable change to `/api/run`, Optimize or `/api/optimal`; the per-year hot path stays allocation-free (one extra null check a year)

**Constraints**: bit-identical results with no changes and with changes dated January 1 (FR-008, SC-003); Strategy Lab and Model Info data unchanged

**Scale/Scope**: up to 5 changes per scenario; one Core record, the timeline, two call sites in `RunSimulator`, one request class, the runner's tab, the link format

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | How |
|---|---|---|
| I. The goal decides | Pass | No model choice's rule changes (order, conversion line, funding). The Strategy Lab's households have no withdrawal changes, so the lab isn't rerun; its `EngineFingerprint` is checked to be unchanged. |
| II. One engine | Pass | The split is computed once in Core (`RetirementTimeline`). The page only converts dates to year counts for display and lists which change starts when; it never computes spending. |
| III. Tested before it ships | Pass | Core tests pin the split, January 1 bit-identity against baseline hashes taken before the engine change, lean = full; Web tests pin validation and the Free lock; Node tests pin the date conversions and link version 5; browser check of the tab. |
| IV. English and Spanish | Pass | New and changed `runner.graduated.*`, `inputs.graduated.*`, `server.*` keys in `en.json`/`es.json`; review sheet regenerated. |
| V. Paid features in one place | Pass | `FreeTier.LockedWithdrawalChanges` is unchanged (a feature check); the tab stays `graduated-withdrawals`. |
| Records | Pass | No prices, secrets or personal data. |

Re-check after Phase 1: still passes; the design adds no project, dependency or tier check.

## Project Structure

### Documentation (this feature)

```text
specs/020-graduated-withdrawal-dates/
├── plan.md              # This file
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   ├── run-request.md       # withdrawalChanges[i].date, validation, echo
│   ├── scenario-link-v5.md  # link version 5, v4 → January 1
│   └── date-fields.md       # DateFields' new pure functions and range kind
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── WithdrawalChange.cs          # record (DateOnly Date, double Amount)
├── RetirementTimeline.cs        # per-year WithdrawalChange (whole year) + WithdrawalSplit (mid-year)
└── RunSimulator.cs              # PlannedSpending: split or today's expression (spending and BridgeNeed)

MonteCarloSimulation.Core.Tests/
├── WithdrawalChangeTests.cs     # split, January 1 baseline hashes, first/last year, two in a year, monotonicity
├── LeanRunTests.cs              # mid-year changes: lean = full
└── ComponentTests.cs            # timeline split values

MonteCarloSimulation.Optimizer/  # no code change expected (scale already applies); ParametersCopy unchanged
MonteCarloSimulation.Optimizer.Tests/GraduatedOptimizeTests.cs, OptimizerTests.cs   # dates
MonteCarloSimulation.StrategyLab.Tests/StrategyLabTests.cs                          # property-copy case uses dates

MonteCarloSimulation.Web/
├── WithdrawalChangeRequest.cs   # Date (DateOnly?) instead of Year; validation
└── wwwroot/
    ├── index.html               # row template: date field + decimal years field; intro text
    ├── date-fields.js           # yearsAfter, dateAfterYears, firstOfMonth, nearestFirstOfMonth, formatYears, KINDS += graduatedDate
    ├── app.js                   # row sync, read/set by date, More detail, year-table note, Optimize hand-off
    ├── scenario-link.js         # version 5; v4 changes → January 1 dates
    └── i18n/en.json, es.json

MonteCarloSimulation.Web.Tests/GraduatedWithdrawalsTests.cs, TierAccessTests.cs, PagesTests.cs
tools/date-fields/date-fields.test.mjs, tools/scenario-link/scenario-link.test.mjs
CLAUDE.md, docs/i18n-review.csv
```

**Structure Decision**: the existing projects and files; no new project or script file. The pure date conversions go into `date-fields.js` beside the app's other date arithmetic so they're covered by its Node test.

## Design

### Engine (Core)

- `WithdrawalChange(DateOnly Date, double Amount)`. `Date` is the first of a month, after the plan start and before the plan end (the web validates; Core doesn't re-check, as today).
- `RetirementYear` keeps `double? WithdrawalChange` (the amount in force for the whole year, or null for Withdrawal) and gains `WithdrawalSplit? WithdrawalSplit` (null unless a change starts strictly inside the year: `year.Start < date < year.End`).
- `WithdrawalSplit(double WithdrawalShare, double ChangeAmount)`: the year is cut at each change inside it into parts. Each part's share is its whole months ÷ 12, except one **remainder part**, which takes `Fraction − (the others' shares)` so the shares always sum to the year's day-based `Fraction`: the first part in model year 0, the last part in every other year. `WithdrawalShare` is the share of the part at Withdrawal (non-zero only before the plan's first change); `ChangeAmount` is the sum over the other parts of share × the change amount in force.
- `RunSimulator.PlannedSpending(parameters, year)`: `year.WithdrawalSplit is { } s ? (parameters.Withdrawal * s.WithdrawalShare + parameters.WithdrawalChangeScale * s.ChangeAmount) * year.InflationFactor : PlannedWithdrawal(parameters, year) * year.InflationFactor * year.Fraction`. Used for the year's spending and in `BridgeNeed`. Without a split the expression is today's character for character, so runs are bit-identical; a change on January 1 is in force at the year's start, so it never makes a split.
- Optimize: `PathSimulator.SetWithdrawal` already sets `Withdrawal` and `WithdrawalChangeScale`; both appear in the split, so one factor still scales the whole plan.

### Page

- Row: `graduatedAmount{i}` (unchanged), `graduatedDate{i}` (`type="date"`, kind `graduatedDate` in `DateFields.KINDS`: min the first 1st of a month after the plan start, max the last 1st of a month before the plan end), `graduatedYear{i}` (`type="number"`, `step="any"`, `min="0"`, required). The age line stays, as the age on the change date.
- Sync (FR-002): typing in the years field sets the date (through `Inputs.setDate`, which leaves a focused field alone) to `nearestFirstOfMonth(dateAfterYears(planStart, years))`; leaving it rewrites it to `formatYears(yearsAfter(planStart, date))`. Typing a plausible date sets the years field to the year count of `firstOfMonth(date)`; leaving the date field moves it to `firstOfMonth(date)`. A Plan start date change keeps each row's date and rewrites its year count.
- Validation: the shared date behaviour gives the range message; an `addDateRule` gives the duplicate-date message (`inputs.graduated.duplicate`, by date). The years field is only required.
- Request: `withdrawalChanges: [{ date, amount }]`. More detail lists date, year count and monthly amount. The year table adds a footnote on a year a change splits, naming each part's start and monthly amount in today's dollars (from the echoed parameters, no arithmetic beyond listing). Optimize's hand-off keeps each change's date.

### Links

Version 5 = version 4 with each change's `date` (yyyymmdd) in place of its `year`. Decoding version 4 maps each change's year N to January 1 of (plan start's year + N), so it opens on the date its change always started and runs identically.

## Complexity Tracking

No constitution violations.
