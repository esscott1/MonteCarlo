# Implementation Plan: Annuities are always bought from the user's money

**Branch**: `feature/159-annuities-always-purchased` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/023-annuities-always-purchased/spec.md`

## Summary

Every annuity becomes a purchase: a date, a price and the money that pays for it, which is one of two kinds. **Tax Deferred** money buys a pre-tax annuity. **After-tax** money comes from Brokerage first and Roth for the rest, and buys an annuity whose price is its basis. Already owned goes away from the engine, the server, both pages, the Optimizer, shared links and Gordon.

The approach has five parts:

1. **Core.**
   - `PurchaseSource` becomes `TaxDeferred` / `AfterTax`.
   - `PurchaseYear.Buy` pays an `AfterTax` purchase from Brokerage first (keeping its 20% gain room, as today) and then from eligible Roth.
   - `Annuity.Purchase` becomes required.
   - `RetirementTimeline` loses its owned-annuity path: every annuity's income runs through `PlannedYear` and the run's `shares`.
2. **Optimizer.**
   - `AnnuityPurchase.Apply` stops lowering balances. It adds a `PlannedPurchase` on the Retire On date, `TaxDeferred` or `AfterTax`, exactly as `ApplyArrival` does for money arriving, and `ApplyArrival` uses `AfterTax` for after-tax money.
   - `AfterTaxAmounts` sizes candidates by what the engine can pay (Brokerage less its gain room, plus reachable Roth).
   - `SetAside` takes an `AfterTax` purchase from Brokerage, then Roth.
   - The decision's per-account `AnnuitySource` gives way to its `Funding`.
3. **Web server.**
   - `AnnuityRequest.PaidWith` must be `taxDeferred` or `afterTax`, and the purchase date is required.
   - The owned-only `TaxDeferred` box and the 2-years-from-today DIA rule go away.
4. **Pages.**
   - The runner's Paid with offers Tax Deferred and After-tax only.
   - The Optimal page and both hand-offs stop lowering balances and hand over a planned purchase on the plan start date.
   - Gordon, shared links (`t`/`a`) and the date fields follow.
5. **Records.** Re-measure the Optimal page's default result and run time, then update CLAUDE.md, README and the i18n files.

## Technical Context

**Language/Version**: C# on .NET 10 (Core, Optimizer, Web); plain JavaScript (ES2020) in `wwwroot/`, no build step

**Primary Dependencies**: ASP.NET Core minimal API, xUnit, `WebApplicationFactory`; Node's built-in test runner for the page scripts

**Storage**: None (requests are stateless; the hand-off is `sessionStorage`, shared links are the URL hash)

**Testing**: `dotnet test MonteCarlo.sln` (Core, Optimizer, Web, StrategyLab tests); `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs` from Git Bash

**Target Platform**: Azure App Service (Linux), modern browsers

**Project Type**: Web application, with the simulation engine and the Optimizer as separate libraries

**Performance Goals**: The Optimizer weighs no new kinds of purchase, so the Optimal page's defaults should take about as long as today (2.7 s through the local web app). Run time is measured and reported at gate 4, with no separate ceiling (spec, Assumptions).

**Constraints**:
- Runs without an annuity stay bit-identical: checked with seeded engine runs and the Strategy Lab's `EngineFingerprint`. The Strategy Lab has no annuities, so its published data doesn't change.
- Runs with a Tax Deferred planned purchase stay bit-identical.
- The engine's hot path stays allocation-free.

**Scale/Scope**: About 25 source files and about 100 test sites that build annuities; 4 Node test files; en/es i18n keys

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. The goal decides | Which money pays for an annuity is the owner's decision in this spec (Tax Deferred, or after-tax with Brokerage first and Roth for the rest). That's the order the Optimizer already uses for after-tax purchases. The Strategy Lab has no annuities, so there is nothing to rerun. The Optimizer still decides whether to buy, how much and with which kind of money, to raise the 82.5% spend. | Pass (owner's decision, recorded in the spec's Clarifications) |
| II. One engine | The purchase is made by Core's `PurchaseYear` in both the Scenario runner and the Optimizer, so the Optimizer no longer does its own up-front accounting (`AnnuityPurchase.Source`, its estimated Brokerage sale tax). This removes duplicated math. | Pass |
| III. Tested before it ships | New and changed .NET and Node tests (see Phase 1 and quickstart.md); the runner and Optimal page are checked in a browser. | Pass |
| IV. English and Spanish | Changed wording goes through `en.json`/`es.json` and `data-i18n`, with the review sheet regenerated. | Pass |
| V. Paid features in one place | Annuities stay behind the `annuity` feature (`FreeTier.LockedAnnuity`), with no tier checks added. | Pass |
| Records | No prices or dollar costs in commits. Run time is reported as a duration. | Pass |

Re-check after Phase 1: unchanged, all pass.

## Project Structure

### Documentation (this feature)

```text
specs/023-annuities-always-purchased/
├── plan.md              # This file
├── research.md          # Phase 0: decisions and their reasons
├── data-model.md        # Phase 1: the changed types and rules
├── quickstart.md        # Phase 1: how to check it works
├── contracts/
│   ├── run-request-annuity.md     # /api/run, /api/run/optimize, /api/run/optimize-social-security: annuities[]
│   ├── optimizer-decision.md      # /api/optimal and /api/run/optimize: the purchase decision's shape
│   └── handoff-and-links.md       # simulatorHandoff annuities, the runner's Optimize fill, shared-link letters
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── Annuity.cs                 # Purchase required; comments
├── PlannedPurchase.cs         # PurchaseSource { TaxDeferred, AfterTax }
├── PurchaseYear.cs            # AfterTax: Brokerage (gain room kept) then eligible Roth; FromRoth reported
├── RetirementTimeline.cs      # no owned path: every annuity's income in PlannedYear; RetirementYear's owned-only fields removed
├── RunSimulator.cs            # shares whenever there are annuities; Purchases.For simplified
└── RunYearDetail.cs           # AnnuityPurchaseFromRoth (the Roth part of after-tax purchases)

MonteCarloSimulation.Optimizer/
├── AnnuityPurchase.cs         # Apply = planned purchase on the Retire On date; AfterTaxAmounts; SetAside; Source removed
├── OptimizationModels.cs      # AnnuityPurchaseDecision.Funding replaces Source; AnnuitySource removed
├── SpendingOptimizer.cs       # decisions carry Funding; WithoutPlanned = no annuities; comments
└── SocialSecurityOptimizer.cs # comment

MonteCarloSimulation.Web/
├── AnnuityRequest.cs          # PaidWith taxDeferred|afterTax required; TaxDeferred box and owned DIA rule removed
├── RunRequest.cs              # comments
└── wwwroot/
    ├── index.html             # Paid with options; owned checkbox and wording removed
    ├── app.js                 # rows, request, results wording, both hand-offs without lowering balances
    ├── optimal.html, optimal.js  # no balance lowering or notes; the Annuity tab names the money and date; hand-off
    ├── inputs.js              # purchaseTaken / PURCHASE_FIELDS removed
    ├── date-fields.js         # owned DIA range removed
    ├── scenario-link.js       # paidWith letters t/a; o/1-3 dropped
    ├── handoff-annuities.js   # account names
    ├── gordon-script.js       # messages
    └── i18n/en.json, es.json  # wording

Tests: MonteCarloSimulation.Core.Tests (AnnuityTests, CashFlowTests, ComponentTests, LeanRunTests,
PlannedPurchaseTests), MonteCarloSimulation.Optimizer.Tests (OptimizerTests), MonteCarloSimulation.Web.Tests
(RunEndpointTests, RunOptimizeEndpointTests, TierAccessTests, PagesTests), tools/scenario-link, tools/handoff-annuities,
tools/gordon, tools/date-fields, tools/i18n.

Docs: CLAUDE.md, README.md (Model Info has no annuity text, so it doesn't change).
```

**Structure Decision**: The existing eight-project solution is kept, with no new projects. The change runs top to bottom through the layers that already exist: Core first, so the Optimizer and the server build on the new types, then the pages, then the records.

## Phase order (for tasks)

1. **Core** (foundational, blocks everything): the `PurchaseSource` rename, the `AfterTax` purchase, `Purchase` required, the owned path removed, then the Core tests rewritten. Before and after, check that seeded runs without an annuity and with a Tax Deferred planned purchase stay bit-identical.
2. **Optimizer**: `Apply` as a planned purchase, `AfterTaxAmounts`, `SetAside`, `ApplyArrival`, the decision's `Funding`; the Optimizer tests, plus the engine-agreement test (SC-003).
3. **Web server**: `AnnuityRequest`, then the endpoint tests (the refusals, US1 #6 and FR-005).
4. **Pages** (US1, US2, US3): the runner's rows and results, the Optimal page, both hand-offs, links, the date fields, Gordon, i18n; the Node tests and `PagesTests`.
5. **Records**: measure the Optimal defaults (result and run time, Release build, local web app, Plus visitor, fastest of 12 runs alternated with `master`), then update CLAUDE.md and README; a browser check following quickstart.md.

## Complexity Tracking

No violations.
