# Implementation Plan: Graduated withdrawals on the Optimizer, as monthly changes

**Branch**: `feature/156-optimizer-graduated-withdrawals` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/022-optimizer-graduated-withdrawals/spec.md`

## Summary

The Optimizer page gets a Plus Graduated Withdrawals tab whose rows are signed monthly changes that build on each other. The engine gains one internal switch: when it's on, each withdrawal change is a cumulative offset from the starting amount (`max(0, Withdrawal + offset)`) instead of a total. The Optimizer already sets `Withdrawal` to every spend it tries, so with the switch on, each change stays at its exact dollars through the whole search, with no change to the search itself. The Optimizer turns the switch on (`WithdrawalOffsets.Apply`) when `/api/optimal` receives changes. The page shows each row's running change and, after a result, its amount; the card lists the plan; the hand-off gives the runner monthly totals. The Scenario runner's tab, request and Optimize are untouched.

## Technical Context

**Language/Version**: C# / .NET 10; plain JavaScript (no build step)

**Primary Dependencies**: ASP.NET Core minimal API; xUnit; `node --test`

**Storage**: N/A (the hand-off is `sessionStorage`, as today)

**Testing**: `dotnet test MonteCarlo.sln` (Core, Optimizer, Web, Strategy Lab tests); `node --test tools/*/*.test.mjs`

**Target Platform**: Azure App Service (Linux), modern browsers

**Project Type**: web app over a simulation library

**Performance Goals**: the Optimizer with changes within 5% of the same inputs without them (SC-004)

**Constraints**: bit-identical results with no changes (constitution II; SC-005); the hot path stays allocation-free; the runner doesn't change (owner)

**Scale/Scope**: up to 5 changes; one new tab, one small engine switch, one request field

## Constitution Check

| Principle | Status |
|---|---|
| I. The goal decides | Pass. No choice about which account pays changes; the spend is still the range's midpoint spend. No lab rerun. |
| II. One engine | Pass. The offset rule lives in Core's `RunSimulator.PlannedWithdrawal`; the page's arithmetic only displays and hands over what that rule implies (pinned by tests to agree). Without changes, bit-identical. |
| III. Tested before it ships | Pass. Core, Optimizer, Web, Pages and Node tests below; browser check in quickstart. |
| IV. English and Spanish | Pass. Every new string has `en.json`/`es.json` keys; review sheet regenerated. |
| V. Paid features in one place | Pass. `graduated-withdrawals` feature; `/api/optimal` refuses Free changes (`FreeTier.LockedWithdrawalChanges`). |

Post-design re-check: still passes; no violations to track.

## Project Structure

### Documentation (this feature)

```text
specs/022-optimizer-graduated-withdrawals/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/optimal-request.md
├── checklists/requirements.md
└── tasks.md            (next: /speckit-tasks)
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── SimulationParameters.cs        # internal WithdrawalChangesAreOffsets
└── RunSimulator.cs                # PlannedWithdrawal: offsets → max(0, Withdrawal + a)
MonteCarloSimulation.Optimizer/
├── WithdrawalOffsets.cs           # new: Apply(template, changes) → cumulative offsets + switch
├── ParametersCopy.cs              # copy the switch
└── PathSimulator.cs               # comment only (SetWithdrawal's scale is unused with offsets)
MonteCarloSimulation.Web/
├── OptimalRequest.cs              # WithdrawalChanges; Validate; ToInputs
├── WithdrawalChangeRequest.cs     # Validate(..., allowNegative)
├── FreeTier.cs                    # LockedWithdrawalChanges(rows, access) overload
├── Program.cs                     # /api/optimal: the Free lock
└── wwwroot/
    ├── optimal.html               # the tab, its row template, script tag for graduated-plan.js
    ├── optimal.js                 # the tab's behaviour, readRequest, card lines, row amounts, hand-off
    ├── graduated-plan.js          # new: GraduatedPlan.running / amounts / totals
    ├── app.js                     # hand-off: setWithdrawalChanges(h.withdrawalChanges ?? [])
    ├── styles.css                 # only if the new lines need it
    └── i18n/en.json, es.json      # optimal.graduated.* keys
tools/graduated-plan/graduated-plan.test.mjs   # new
docs/i18n-review.csv               # regenerated
Tests:
├── MonteCarloSimulation.Core.Tests/WithdrawalChangeTests.cs, LeanRunTests.cs
├── MonteCarloSimulation.Optimizer.Tests/WithdrawalOffsetsTests.cs (new), OptimizerTests.cs
└── MonteCarloSimulation.Web.Tests/OptimalGraduatedTests.cs (new), PagesTests.cs
CLAUDE.md                          # Optimizer, page and engine sections
```

**Structure Decision**: the existing projects; one new Optimizer file, one new page script with its Node test.

## Approach by layer

1. **Core** (R1): add the switch and the offset branch in `PlannedWithdrawal`; `BridgeNeed` already uses `PlannedWithdrawal`. Tests: an offset plan's yearly spending equals `max(0, W + offset) × inflation × fraction`; floored years spend 0; lean = full for each order, conversion target and funding rule; switch off unchanged.
2. **Optimizer** (R2): `WithdrawalOffsets.Apply`; `ParametersCopy` copies the switch (test). Tests: cumulative offsets from out-of-order deltas; `Optimize` with savings gives a midpoint spend ≥ without, with costs ≤; every year of the recommended plan run through the engine spends start + changes; result unchanged without changes.
3. **Web API** (R3): request field, validation with `allowNegative`, `ToInputs`, the Free lock in `/api/optimal`. Tests: Plus stream with changes (start, progress, result, done); negative amounts accepted; year errors keyed; Free 403 keyed `withdrawalChanges[i]`; no changes byte-identical (existing).
4. **Page** (R4, R5): `graduated-plan.js` with Node tests; the tab in `optimal.html` (between Employment and Annuity, Plus badge, `data-requires`), `optimal.js` row behaviour, `readRequest` (`withdrawalChanges` only with the feature), row lines, card lines and the below-$0 message, stale amounts hidden after edits, rows cleared when the feature is lost. `PagesTests`: seven tabs, panel contents, script order.
5. **Hand-off** (R6): `simulatorHandoff` adds `withdrawalChanges`; `app.js` fills the runner's rows from it.
6. **Docs and checks** (R7, R8): CLAUDE.md; i18n keys and review sheet; byte-for-byte checks; run-time measurement.

## Complexity Tracking

None.
