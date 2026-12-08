# Implementation Plan: Money arriving later, and several owned annuities

**Branch**: `feature/114-money-arrivals` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-money-arrivals-and-owned-annuities/spec.md` (issue #114)

## Summary

Two lists replace two single values. They are on `SimulationParameters` and flow through the request types, the pages, shared links, the hand-off and Gordon:
- **`MoneyArrivals`** replaces `NewMoney`/`YearNewMoney`: 0–3 arrivals, each After-tax or Tax Deferred.
- **`Annuities`** replaces `Annuity`: 0–3 owned annuities.

**Core.** `RetirementTimeline.Build` turns both lists into per-year sums:
- annuity income and its taxable part;
- the arrivals into each account;
- the per-annuity income kept for the year table.

`RunSimulator.SimulateYear` reads those sums the same way it reads today's single annuity and the inheritance. The one new action is a Tax Deferred deposit. One after-tax arrival and at most one annuity give the same floating-point operations as today, so their results are bit-identical.

**Web.** The request types, Free-tier rules and pages change from single fields to rows. Shared links get version 2 (version 1 still decodes), and the Optimal page's hand-off gets version 3 (version 2 still accepted).

The Optimizer's purchase search is untouched apart from reading the lists. Buying from arrivals is #115.

## Technical Context

**Language/Version**: C# on .NET 10 (`net10.0`); browser JavaScript (ES2020, no framework, no build step); Node 22 for the JS tests

**Primary Dependencies**: ASP.NET Core minimal API, `Microsoft.FeatureManagement` (existing). No new packages.

**Storage**: N/A. Nothing new is stored. Shared links live in the URL hash; the hand-off lives in `sessionStorage`.

**Testing**: xUnit (`dotnet test MonteCarlo.sln`); `node --test` for `tools/*/*.test.mjs` and `.github/scripts/*.test.mjs`; a browser check of both pages

**Target Platform**: Azure App Service (Linux, .NET 10); current desktop and mobile browsers

**Project Type**: Web app (minimal API + static pages) over a simulation library, an optimizer library and a research console (the Strategy Lab)

**Performance Goals**:
- The engine's per-year hot path stays allocation-free. The new per-year values are field reads of precomputed `RetirementYear` data.
- The Optimal page's default request takes at most 5% longer (SC-006).

**Constraints**:
- **Bit-identical results** (FR-017): for one after-tax arrival and at most one annuity, the engine, the Optimizer and the Strategy Lab must give the same numbers as today.
- **Untouched engine logic**: no change to withdrawal ordering, taxes or conversions.
- **English and Spanish** for every new string.
- **Server-enforced Free locks.**

**Scale/Scope**:
- 3 arrivals and 3 annuities at most.
- About 35 files: Core, Optimizer and Lab edits for the lists; Web request types; `app.js`, `inputs.js`, `optimal.js`, `scenario-link.js`, `gordon.js`, `gordon-script.js`; both HTML pages; i18n; tests.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan meets it | Status |
|---|---|---|
| I. The goal decides | No account-order, conversion or tax-funding choice changes. A Tax Deferred arrival is drawn by the existing strategies. No Strategy Lab rerun is needed for a decision; the lab must only stay numerically unchanged. | Pass |
| II. One engine | Arrivals and several annuities are modelled in Core once. The Web only validates and formats. The rule for the last model year that a row may arrive in (FR-015) lives in Core (`MoneyArrival.LastYear`), tested against `RetirementTimeline.Build`, and the Web calls it. Bit-identity checks are part of the plan. | Pass |
| III. Tested before it ships | New Core, Web and JS tests (see Testing). `dotnet test` and the Node tests run before the PR is ready. Both pages are checked in a browser. | Pass |
| IV. English and Spanish | New labels go in the HTML with `data-i18n` keys, and script text goes through `t()` with `en.json` and `es.json`. The review sheet is regenerated. | Pass |
| V. Paid features in one place | The `inheritance`, `annuity` and `annuity-cola` checks stay in `FreeTier`/`FeatureAccess`, extended to the rows. The pages lock what the server refuses. | Pass |
| Records | No prices, secrets or ids in committed files. | Pass |
| Workflow | Spec Kit runs in its own worktree on `feature/114-money-arrivals`, and the owner merges. | Pass |

Post-design re-check: still passes. The design adds no project, no dependency and no duplicated math.

## Project Structure

### Documentation (this feature)

```text
specs/002-money-arrivals-and-owned-annuities/
├── spec.md
├── plan.md              # this file
├── research.md          # decisions and rationale
├── data-model.md        # entities, fields, validation
├── quickstart.md        # how to check it end to end
├── contracts/
│   ├── api-requests.md  # /api/run, /api/optimal, /api/run/optimize* request and response changes
│   ├── scenario-link-v2.md
│   └── handoff-v3.md
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── MoneyArrival.cs            # new: MoneyArrival record, MoneyKind enum, LastYear(retirementDate, years)
├── SimulationParameters.cs    # MoneyArrivals, Annuities replace NewMoney/YearNewMoney, Annuity
├── RetirementTimeline.cs      # sums per year: annuity income/taxable, AnnuityIncomeEach, ArrivalAfterTax/ArrivalTaxDeferred
├── RunSimulator.cs            # gate on AnnuityIncome > 0; deposit both arrival kinds; Report the new fields
├── Accounts.cs                # DepositTaxable
└── RunYearDetail.cs           # MoneyArrivedAfterTax, MoneyArrivedTaxDeferred, AnnuityIncomeEach
MonteCarloSimulation.Core.Tests/   # AnnuityTests, CashFlowTests, LeanRunTests, ComponentTests, MonteCarloEngineTests, new MoneyArrivalTests

MonteCarloSimulation.Optimizer/
├── ParametersCopy.cs          # copy both lists
├── AnnuityPurchase.cs         # "owns an annuity" = Annuities.Count > 0; Apply sets Annuities = [bought]
└── PathSimulator.cs           # upper bound sums every arrival
MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs

MonteCarloSimulation.StrategyLab/  # Scenario.Copy, ScenarioGenerator, PageDefault, LabCsv, Analysis, PathRunner, OptimalDefaults: one after-tax arrival
MonteCarloSimulation.StrategyLab.Tests/StrategyLabTests.cs

MonteCarloSimulation.Web/
├── MoneyArrivalRequest.cs, AnnuityRequest.cs   # new row types with validation and mapping
├── RunRequest.cs, OptimalRequest.cs, SocialSecurityRequest.cs, FreeTier.cs (IPlanInputs), Program.cs
└── wwwroot/
    ├── index.html, optimal.html     # money-arriving rows; runner's annuity rows
    ├── inputs.js                    # shared money-arriving rows (initMoneyArrivals, readMoneyArrivals, setMoneyArrivals)
    ├── app.js                       # annuity rows, results, hand-off v3, shared link v2, applyOptimized
    ├── optimal.js                   # sends moneyArrivals; hand-off v3
    ├── scenario-link.js             # version 2; version 1 decode mapped
    ├── gordon.js, gordon-script.js  # setInheritance → first row; wording
    └── i18n/en.json, es.json
MonteCarloSimulation.Web.Tests/    # RunEndpointTests, TierAccessTests, PagesTests, RunOptimizeEndpointTests, OptimalEndpointTests
tools/scenario-link/, tools/gordon/, tools/i18n/   # JS tests, review sheet
CLAUDE.md, README.md               # architecture and Plus list
```

**Structure Decision**: No new projects. Two small new files in Core (`MoneyArrival.cs`) and Web (the row request types). Everything else changes in place.

## Implementation phases

1. **Baseline capture (before any change).** Save to the scratchpad:
   - seeded engine outputs (the Core test households, the page default);
   - the Optimal default result (`OptimalDefaults`);
   - a Strategy Lab `--quick` `summary.json`.
   
   These are the bit-identity references.
2. **Core lists**:
   - `MoneyArrival`/`MoneyKind`/`LastYear`;
   - the `SimulationParameters` lists;
   - the `RetirementTimeline` sums;
   - `Accounts.DepositTaxable`;
   - the `SimulateYear` deposits;
   - the `RunYearDetail` fields.
   
   Then update every constructor of `SimulationParameters` (tests, Optimizer, Lab, Web) mechanically, and make sure the baseline reproduces exactly.
3. **Core tests**: two annuities, a Tax Deferred arrival, two arrivals in one year, `LastYear` against the timeline, plus `CashFlowTests`/`LeanRunTests`/`ComponentTests` with the new cases.
4. **Web API**:
   - the row request types;
   - `RunRequest`/`OptimalRequest` lists and validation (per-row error keys, the horizon bound);
   - the `FreeTier` rules;
   - `ToParameters` echoing both lists;
   - `/api/run/optimize` weighing no purchase when `Annuities` isn't empty.
   
   Web tests follow.
5. **Shared inputs and pages**:
   - money-arriving rows in `inputs.js` and both HTML pages;
   - the runner's annuity rows with per-row COLA pricing, SPIA rate, DIA date and footnotes;
   - the Free lock (one locked row, locked **Add annuity**).
6. **Results**:
   - per-annuity lines ("Annuity 1/2/3", plain "Annuity" when there's one);
   - arrival notes in the year table;
   - the summary naming arrivals and annuities whatever the outcome.
7. **Links, hand-off and Gordon**: scenario link v2 with v1 mapping; hand-off v3 with v2 accepted; `applyOptimized`; Gordon's `setInheritance` and wording.
8. **i18n, docs and verification**: Spanish, the review sheet, CLAUDE.md and README, the full tests, a Lab `--quick` comparison, a browser check, and timing the Optimal default.

## Testing

- **Bit-identity** (FR-017, SC-002): engine runs for the existing seeded households, the Optimal default result, and the Lab `--quick` summary all match the phase-1 baseline exactly.
- **Core**:
  - two annuities sum and stack correctly, and a DIA pays nothing before its date;
  - a Tax Deferred arrival adds exactly its amount to Tax Deferred with no basis, at the end of its year, and is then gated, RMD'd and taxed like the rest;
  - `LastYear` equals `RetirementTimeline.Build(...).Count − 1` for retirements on Jan 1 and mid-year;
  - `CashFlowTests` and `EveryYear_OrdinaryTaxSources_SumToOrdinaryTax` pass with several annuities and both kinds of arrival;
  - `LeanRunTests` adds a household with two annuities and a Tax Deferred arrival.
- **Optimizer and Lab**:
  - the copy tests get list cases;
  - `WithoutSizesToTry_TheResultIsExactlyTheSearchWithoutPurchases` and the purchase tests still pass;
  - "owns an annuity" uses the list.
- **Web**:
  - validation: counts, negative amounts, the horizon bound, kinds, each annuity's rules, and per-row error keys;
  - Free 403s for a non-zero arrival, any annuity and a COLA;
  - `/api/run` echoes both lists;
  - `/api/run/optimize` weighs no purchase with an owned annuity;
  - `PagesTests` covers the new rows, Free values and badges;
  - `PagesTests` still pins the COLA constants.
- **JS**:
  - scenario-link v2 round-trips 0–3 of each kind;
  - v1 links (with and without an annuity) decode to one row each;
  - `featuresNeeded` covers the rows;
  - Gordon conversations fill row 1;
  - the i18n coverage tests pass.

## Complexity Tracking

No constitution violations to justify.
