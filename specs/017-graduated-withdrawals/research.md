# Research: Graduated withdrawals

Every decision below was checked against `master` 47656a2.

## R1. Where the schedule lives in Core

- **Decision**: `SimulationParameters.WithdrawalChanges`, an `IReadOnlyList<WithdrawalChange>` (default empty), where `WithdrawalChange(int Year, double Amount)` holds an annual amount in today's dollars. `RetirementTimeline.Build` sets `RetirementYear.WithdrawalChange` (a `double?`) to the amount of the latest change whose `Year` is at or before the year's index, else null.
- **Rationale**: Core uses `Withdrawal` in two places only: `RunSimulator.SimulateYear` (`parameters.Withdrawal * year.InflationFactor * year.Fraction`) and `BridgeNeed`. The timeline already holds per-year, market-independent figures (money arriving, annuity income, wages), so the amount in force belongs there, computed once per build. Index-based years match `MoneyArrival.Year` (FR-003).
- **Alternatives**: computing the amount in force inside the year loop. Rejected: it repeats work per simulated year, and the timeline is where per-year figures go.

## R2. Bit-identical with no rows

- **Decision**: `RunSimulator.PlannedWithdrawal(parameters, year)` returns `year.WithdrawalChange is double a ? a * parameters.WithdrawalChangeScale : parameters.Withdrawal`. Spending stays `PlannedWithdrawal(...) * year.InflationFactor * year.Fraction`, and `BridgeNeed` does the same per year.
- **Rationale**: with no changes the expression is exactly today's `parameters.Withdrawal * InflationFactor * Fraction`, the same operands in the same order, so results are bit-identical (FR-006). A nullable `double` doesn't allocate, so the hot path stays allocation-free.
- **Alternatives**: a per-year factor relative to `Withdrawal` (`W × f`). Rejected: it can't express rows when the starting amount is 0, and `W × (A ÷ W)` isn't exactly `A`, so a direct run wouldn't spend exactly what was entered.

## R3. Optimize scales the whole plan (FR-011)

- **Decision**: an `internal double WithdrawalChangeScale { get; set; } = 1` on `SimulationParameters`. `PathSimulator` records the template's `Withdrawal` (`W0`) when built. `Probe(annual)` sets `Withdrawal = annual` as today, and `WithdrawalChangeScale = W0 > 0 ? annual / W0 : 1`. `SurvivesViaEngine` does the same.
- **Rationale**:
  - Every Optimizer search (the break-even bisection, candidate screens, the purchase and mix stages, `SocialSecurityOptimizer.BestClaim`, the verified and fresh survival checks) goes through `PathSimulator.Probe`. Grep: the Optimizer sets `Withdrawal` only at `PathSimulator.cs:69` and `:128`.
  - Scaling there makes every stage try the plan scaled by one factor, and the reported spends (`SpendAt85`/`SpendAtMidpoint`/`SpendAt80`) stay starting amounts.
  - A probe at `W0` gives a scale of exactly 1 (`x / x == 1`), so Optimize Social Security (FR-012), which holds the entered spend, uses the rows exactly as entered.
  - `W0 = 0` leaves the scale at 1: Optimize changes only the starting amount and keeps the rows as entered.
- **Alternatives**:
  - Searching on a scale factor instead of `Withdrawal`. Rejected: it rewrites the Optimizer's bounds, precision and reporting.
  - Building scaled row lists per probe. Rejected: it allocates on the hot path.
- **Spec note**: analyze corrected the spec's $0 edge case to match this decision: Optimize finds only the starting amount, with the rows in force as entered.

## R4. Request shape and validation (FR-008)

- **Decision**: `RunRequest.WithdrawalChanges`, a `List<WithdrawalChangeRequest>` with `Year` (int) and `Amount` (annual dollars, like `RunRequest.Withdrawal`, which the page sends as monthly × 12). `WithdrawalChangeRequest.Validate` follows `MoneyArrivalRequest.Validate`. Errors are keyed `withdrawalChanges[i].year` and `.amount`, and `withdrawalChanges` for too many rows:
  - at most `WithdrawalChange.MaxChanges` (5) rows;
  - a null row is an error;
  - `Amount` at least 0;
  - `Year` from 1 to `MoneyArrival.LastYear(retirementDate, years)`, checked once the date and horizon are valid;
  - no repeated year (each repeat keyed on its own row).

  `ToChanges` sorts by year.
- **Rationale**: the same shape, units and keys as the money-arriving rows, so the page's server-message translation (`server.*`, `field.*`) works the same way.
- **Alternatives**: monthly amounts in the API. Rejected: every amount `/api/run` takes is annual.

## R5. The paid lock (FR-007, FR-008)

- **Decision**: `Features.GraduatedWithdrawals = "graduated-withdrawals"`, added to `Tiers:Plus:Features` and `Tiers:Pro:Features` in `appsettings.json`. `FreeTier.LockedWithdrawalChanges(request, access)` returns `withdrawalChanges[i]` → "Graduated withdrawals are a Plus feature." for every row when `!access.Can(feature)`. It is added after `LockedAnnuity` at all three `Program.cs` call sites (`/api/run`, `/api/run/optimize`, `/api/run/optimize-social-security`: lines 110, 170, 198).
- **Rationale**: the same structure as `LockedAnnuity`, which is also runner-only and outside `IPlanInputs`.
- **Alternatives**: putting it in `LockedInputs`. Rejected: that's shared with `/api/optimal`, which has no rows.

## R6. The tab (FR-001, FR-002, FR-007, FR-009)

- **Decision**:
  - In `index.html`, a `tab-graduated` button and `panel-graduated` panel between Employment and Annuity, with the display-only badge `<span class="paid-badge tab-badge" data-feature="graduated-withdrawals" data-display-only hidden>` like Annuity's.
  - The panel holds a short explanation, a `#graduated-none` line, `#graduated-rows`, a `<template id="graduated-row-template">` (a `fieldset.graduated-row` titled "Change 1", "Change 2", …, with Monthly amount, Year of retirement and Remove), and `#graduated-add` with `data-requires="graduated-withdrawals"`, hidden at 5.
  - A visible badge spot that stays when enabled sits on the panel's heading (PagesTests requires every paid feature to have one).
  - In `app.js`: `initGraduatedWithdrawals`, `addWithdrawalChangeRow`, `renumberWithdrawalChanges` (names by place: `graduatedAmount0`, `graduatedYear0`), `readWithdrawalChanges` (annual = monthly × 12, rows in page order; the server sorts), `setWithdrawalChanges`, `clearWithdrawalChanges`, and `updateWithdrawalChangeValidity` (custom validity for the year range, `Inputs`' last-year helper, duplicates and required fields).
  - Validity reruns on horizon and plan-start changes. Invalid rows open the tab through the existing `initTabs` behaviour.
  - A lock drop (`paywall:change` without the feature) clears the rows, as `dropWhenLocked` does for annuities (`app.js:274`).
- **Rationale**: it reuses the annuity rows' pattern for clone, renumber, read, lock and clear, and the money rows' year validity.

## R7. Results and Optimize on the page (FR-010, FR-011)

- **Decision**:
  - More detail gets `graduatedLine(parameters)` from the echoed `parameters.withdrawalChanges`: "Withdrawal changes: $8,000/mo from year 5 (2031), $6,500/mo from year 20 (2046)", in today's dollars.
  - Optimize's hand-off (`app.js` around line 1858, `kind: 'optimized'`) computes `factor = new monthly ÷ the optimized request's monthly` when that is above 0. It sets each row to `round(row monthly × factor)` (years kept) and adds `runner.handoff.scaled` ("Your withdrawal changes were scaled by the same {percent}."), or `runner.handoff.startOnly` when the starting amount was 0.
  - The teaser (`optimizedTeaser`, Free) has no rows, so it is unchanged.
- **Rationale**: the server's spend is the starting amount (R3), so the rows' factor is exactly the starting amount's. The page only rewrites its inputs, as Optimize already does for the spend and Social Security.

## R8. Shared link version 4 (FR-013)

- **Decision**: version 4 is version 3's fields in order, then the number of withdrawal changes and, for each, its monthly amount (whole dollars) and year (`WITHDRAWAL_CHANGE_FIELDS`). `encode` writes version 4. `decode` reads 1 to 4, and versions before 4 give no rows. `featuresNeeded` adds `graduated-withdrawals` when there are rows. Opening one fills the rows through `setWithdrawalChanges` unless locked (a Free visitor's continue-without-code run gets none).
- **Rationale**: CLAUDE.md requires a new version for a new input and permanent decoding of old ones. `scenario-link.test.mjs` pins one link per version.
