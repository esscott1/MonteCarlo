# Implementation Plan: Graduated withdrawals, the monthly withdrawal changing at later years (Plus)

**Branch**: `feature/146-graduated-withdrawals` | **Date**: 2026-12-25 | **Spec**: [spec.md](spec.md)

**Input**: the approved spec, `specs/017-graduated-withdrawals/spec.md` (owner approved 2026-12-25), and the code as of `master` 47656a2.

## Summary

Core gains a list of withdrawal changes on `SimulationParameters`: each is a model year and an annual amount in today's dollars. `RetirementTimeline.Build` puts the amount in force on each `RetirementYear`, or null before the first change. `RunSimulator` computes each year's spending from that amount instead of `Withdrawal` when it isn't null, then inflates and prorates it as today. A run with no changes takes exactly today's expression, so it is bit-identical.

For Optimize, each changed amount is multiplied by an internal `WithdrawalChangeScale` (1 by default). `PathSimulator.Probe(annual)` already sets `Withdrawal` to the spend it tries. It now also sets the scale to `annual ÷ the template's Withdrawal`, so every probe tries the whole plan scaled by one factor. No other Optimizer code changes, and the 82.5% spend it reports stays a starting amount. A template withdrawal of 0 leaves the scale at 1 (the spec's $0 edge case).

On the web:
- `RunRequest` takes the rows and validates them.
- A new `graduated-withdrawals` feature (Plus and Pro) gates them, through `FreeTier.LockedWithdrawalChanges` beside `LockedAnnuity` on the three runner endpoints.
- The Scenario runner gets a seventh tab before Annuity.
- Optimize's hand-off scales the rows by the same factor as the starting amount.
- Shared links get version 4.

## Technical Context

**Language/Version**: C# / .NET 10 (Core, Optimizer, Web), plain JavaScript (no framework, no build step), HTML/CSS

**Primary Dependencies**: none new

**Storage**: none (the rows live in the form, the request, the echoed parameters and a shared link's hash)

**Testing**:
- xUnit: `MonteCarloSimulation.Core.Tests` (component and engine), `MonteCarloSimulation.Optimizer.Tests`, `MonteCarloSimulation.Web.Tests` (endpoints, pages), `MonteCarloSimulation.StrategyLab.Tests` (the copy test).
- Node: `tools/scenario-link/scenario-link.test.mjs`, `tools/i18n/i18n.test.mjs`.
- A browser check (quickstart.md).

**Target Platform**: Azure App Service (Linux), current desktop and mobile browsers

**Project Type**: web app with a separate engine library

**Performance Goals**: the Optimizer's hot path stays allocation-free. One nullable read per simulated year and one multiply per probe; the default Optimal result and run time are unchanged (checked before and after).

**Constraints**:
- No rows → bit-identical engine, Optimizer and Strategy Lab results (FR-006, SC-003). Check seeded engine runs, the Optimal default result and `EngineFingerprint` before and after (CLAUDE.md, "Engine components").
- `ParametersCopy` and the lab's `Scenario.Copy` copy every `SimulationParameters` property. Their tests set a value per property type, so the new list type needs a case in both.
- `PagesTests` pins "six tabs on each page". The runner becomes seven and the Optimal page stays six.
- Shared-link versions never change order. Version 4 is version 3 plus the rows, and old links still decode (CLAUDE.md, "Shared links").
- Files: CRLF; keep each file's BOM state (most `.cs` none, `.csproj` and `styles.css` with BOM).

**Scale/Scope**:
- One Core record and three Core edits (parameters, timeline, simulator).
- One Optimizer edit (`PathSimulator`).
- Web: a request class, a lock, a feature constant and config.
- Pages: one tab in `index.html`, row code in `app.js`, `scenario-link.js` v4, i18n keys.
- Tests and CLAUDE.md.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|-----------|-------|--------|
| I. The goal decides | No model choice's rule changes: order, conversion line and tax funding are picked as today, now with the plan's actual spending. The Strategy Lab's households have no rows, so it isn't rerun (spec Assumptions). | Pass |
| II. One engine | The schedule is applied in Core only (`RunSimulator`). The Optimizer only sets the scale, and the page only scales the input rows it sends back. | Pass |
| III. Tested before it ships | Core, Optimizer, Web and Node tests pin the new behaviour. A browser check covers the tab, locks, Optimize and links. | Pass |
| IV. English and Spanish | Every new string gets `en.json`/`es.json` or `data-i18n` keys, and the review sheet is regenerated. | Pass |
| V. Paid features in one place | A new feature in `Features.cs` and `Tiers` config, checked with `FeatureAccess`. The server refuses Free rows with a 403 on every runner endpoint. | Pass |
| Records | No prices, secrets or personal data. | Pass |

Post-design re-check (after Phase 1): unchanged, all pass.

## Project Structure

### Documentation (this feature)

```text
specs/017-graduated-withdrawals/
├── spec.md
├── plan.md              # this file
├── research.md          # decisions R1-R8
├── data-model.md        # the Core and request shapes
├── quickstart.md        # tests and the browser check
├── contracts/
│   ├── run-request.md   # withdrawalChanges on /api/run, /api/run/optimize, /api/run/optimize-social-security
│   └── scenario-link-v4.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── WithdrawalChange.cs            # new: record (Year, Amount) + MaxChanges = 5
├── SimulationParameters.cs        # WithdrawalChanges (public), WithdrawalChangeScale (internal)
├── RetirementTimeline.cs          # RetirementYear.WithdrawalChange (double?), set in Build
└── RunSimulator.cs                # spending and BridgeNeed via PlannedWithdrawal(parameters, year)
MonteCarloSimulation.Optimizer/
├── PathSimulator.cs               # remember the template's Withdrawal; Probe and SurvivesViaEngine set the scale
└── ParametersCopy.cs              # copy both new properties
MonteCarloSimulation.StrategyLab/
└── Scenario.cs                    # Scenario.Copy copies WithdrawalChanges
MonteCarloSimulation.Web/
├── WithdrawalChangeRequest.cs     # new: rows, ToChanges, Validate
├── RunRequest.cs                  # WithdrawalChanges list, ToParameters, Validate
├── FreeTier.cs                    # LockedWithdrawalChanges
├── Features.cs                    # GraduatedWithdrawals = "graduated-withdrawals"
├── Program.cs                     # the lock on /api/run, /api/run/optimize, /api/run/optimize-social-security
├── appsettings.json               # Plus and Pro feature lists
└── wwwroot/
    ├── index.html                 # tab + panel + row template, before Annuity
    ├── app.js                     # rows: init/add/remove/read/set/validity, payload, More detail, Optimize scaling, lock clearing
    ├── scenario-link.js           # version 4, featuresNeeded
    └── i18n/en.json, es.json
tools/scenario-link/scenario-link.test.mjs
docs/i18n-review.csv               # regenerated
CLAUDE.md                          # engine, runner tab list, Optimize, shared links, paid features
```

Tests:
- `MonteCarloSimulation.Core.Tests`: `WithdrawalChangeTests.cs` (new), plus the existing bit-identical and lean-run suites.
- `MonteCarloSimulation.Optimizer.Tests`: `GraduatedOptimizeTests.cs` (new) and the `ParametersCopy` test case.
- `MonteCarloSimulation.Web.Tests`: `GraduatedWithdrawalsTests.cs` (new) and `PagesTests.cs`.
- `MonteCarloSimulation.StrategyLab.Tests`: the `Scenario.Copy` case.

**Structure Decision**: existing projects only, following how money-arriving rows (`MoneyArrivalRequest`, `inputs.js`) and annuity rows (`AnnuityRequest`, `FreeTier.LockedAnnuity`, `app.js`) are built. The rows are runner-only, so their page code goes in `app.js`, not the shared `inputs.js`.

## Phases

1. **Core** (R1, R2): the record, the parameters, the timeline and the simulator. Tests come first: amounts in force per year, inflation and proration, BridgeNeed, bit-identical with none, lean equals full with rows, and monotonic survival on fixed paths.
2. **Optimizer** (R3): `PathSimulator` scale. Tests: a probe at `a` equals a direct run with every row multiplied by `a ÷ W0`; base 0 leaves rows as entered; the Optimal default result is unchanged.
3. **Web API** (R4, R5): the feature, the request rows and validation, and the lock on the three endpoints. Tests: 400s keyed `withdrawalChanges[i].year`/`.amount`, Free 403, Plus accepted and echoed, Optimize streams with rows.
4. **Page** (R6, R7): the tab, the rows, validity, payload, More detail, lock clearing, Optimize scaling and its note, the hand-off and shared-link fill.
5. **Shared link v4** (R8) and its tests.
6. **i18n, CLAUDE.md, full tests, browser check.**

## Complexity Tracking

No constitution violations.
