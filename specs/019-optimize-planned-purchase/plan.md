# Implementation Plan: Optimize never spends money a planned annuity purchase will use

**Branch**: `feature/151-optimize-planned-purchase` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/019-optimize-planned-purchase/spec.md` (approved by the owner at gate 2, 2026-12-27, with Q5-Q10 as recommended)

## Summary

On the Scenario runner, Optimize sizes its own annuity purchases against whole balances. It ignores what the scenario's planned purchases will take, so a planned purchase can be starved. It also never considers moving a planned purchase, so it buys a second annuity instead.

The fix:
1. **A failing test first** of the owner's scenario: run on today's code to see it fail, recorded, and committed alone (FR-001).
2. **Money set aside.** The Optimizer works out, per account, what the scenario's planned purchases need. Money arriving into that account before a planned date counts toward that purchase first. Optimize then sizes its own purchases only from what is left, on the plan start date and after money arrives (FR-002 to FR-005).
3. **A move stage.** A new stage, before Optimize's own plan-start purchase, weighs moving each planned purchase to the plan start date. It keeps a move only when that strictly raises the midpoint spend (FR-006, FR-007). The result reports each move in a new `movedPurchases` list, written only when something moved (FR-008).
4. **A new hand-back script.** `handoff-annuities.js` works out the runner's rows with no page access. It updates a moved row in place, keeps every planned row planned, and adds Optimize's own purchases as today. The hand-off note gets a sentence per moved purchase, in English and Spanish (FR-009, FR-010).
5. **Nothing else changes.** The engine is untouched (FR-014). Scenarios without planned purchases give byte-identical results and streams, checked by hashes taken before and after (FR-013).

## Technical Context

**Language/Version**: C# 13 on .NET 10 (Optimizer, Web, tests). Vanilla JavaScript in the browser, with no build step. Node's test runner for page scripts.

**Primary Dependencies**:
- `MonteCarloSimulation.Core`, unchanged.
- `MonteCarloSimulation.Optimizer`: `AnnuityPurchase`, `SpendingOptimizer`, `OptimizationModels`.
- `MonteCarloSimulation.Web`: `RunRequest.ToOptimizerInputs`, `OptimalStream`, `wwwroot/app.js`.
- xUnit 2.9 with `WebApplicationFactory`, and `node:test`.

**Storage**: N/A

**Testing**:
- `dotnet test MonteCarlo.sln`, chiefly `MonteCarloSimulation.Optimizer.Tests` (`OptimizerTests`) and `MonteCarloSimulation.Web.Tests` (`RunOptimizeEndpointTests`, `PagesTests`).
- The Node tests, run from Git Bash: `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. A new `tools/handoff-annuities/handoff-annuities.test.mjs` joins them.

**Target Platform**: Azure Linux web app (local development on Windows)

**Project Type**: A web service with static pages. The Optimizer is a library the web service calls.

**Performance Goals**:
- A scenario without planned purchases runs exactly as before.
- With planned purchases, Optimize adds one full plan search for each planned purchase it can move: one step per claiming age weighed, at most 3 × 9 steps. The added run time is measured and recorded.

**Constraints**:
- Byte-identical results, streams and step counts without planned purchases (FR-013).
- `TotalSteps` must still be known before the run.
- Core's math doesn't change (FR-014).

**Scale/Scope**: At most 3 annuities per scenario. The change touches about 3 Optimizer files, 2 web files and 1 new page script, plus tests, i18n keys and CLAUDE.md.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status |
|---|---|
| I. The goal decides | Pass. A move is kept only when it raises the midpoint spend, the goal's own measure. No withdrawal-order, conversion or tax-funding rule changes. The Strategy Lab never passes purchase options, so it isn't rerun. |
| II. One engine | Pass. Core is unchanged. The Optimizer only builds different templates (a planned purchase moved, sizes limited) and runs Core on them. The set-aside is a sizing rule, not a copy of the engine's math. |
| III. Tested before it ships | Pass. FR-001's test comes first and tasks.md orders it that way. Each story's tests come before its code, and every suite runs before and after. The hand-back is also checked in a browser. |
| IV. English and Spanish | Pass. One new hand-off sentence, `runner.handoff.movedAnnuity`, goes in `en.json` and `es.json`, and the review sheet is regenerated. |
| V. Paid features in one place | Pass. Planned purchases need the `annuity` feature, which `FreeTier.LockedAnnuity` already enforces. No new feature or lock. |
| Records | Pass. Committed text has no prices, dollar costs or spend figures. Scenario amounts are model inputs. |

Post-design re-check: still passes. The design adds no project, no engine change and no feature flag.

## Project Structure

### Documentation (this feature)

```text
specs/019-optimize-planned-purchase/
├── spec.md
├── plan.md              # This file
├── research.md          # Decisions and alternatives
├── data-model.md        # Set-aside, moves, the new result record, the hand-back rows
├── quickstart.md        # Reproduce, run the tests, check the hand-back
├── contracts/
│   ├── optimize-result.md     # SpendOptimum.movedPurchases in the result event
│   └── handoff-annuities.md   # window.HandoffAnnuities: input and output
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Optimizer/
├── AnnuityPurchase.cs        # SetAside, FreeView; Amounts/AfterTaxAmounts/Source on the free view; ArrivalOpportunities
│                             #   net of set-aside; MovableAnnuities; Move
├── SpendingOptimizer.cs      # the MovePlanned stage before BuyOnRetireOn; PlanSteps counts it; shrunk stages report at once
└── OptimizationModels.cs     # PlannedPurchaseMove; SpendOptimum.MovedPurchases (JsonIgnore WhenWritingNull)

MonteCarloSimulation.Web/wwwroot/
├── handoff-annuities.js      # new: window.HandoffAnnuities.rows(entered, optimum) - no DOM, no text
├── index.html                # loads it after run-sort.js, before app.js
├── app.js                    # applyOptimized uses it; handoffText's moved sentence
└── i18n/en.json, es.json     # runner.handoff.movedAnnuity

MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs     # set-aside sizes, arrivals, moves made/kept/not weighed, never owned
MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs # the FR-001 regression test; endpoint cases
MonteCarloSimulation.Web.Tests/PagesTests.cs               # the new script's load order and no-DOM rule
tools/handoff-annuities/handoff-annuities.test.mjs         # the hand-back rows
docs/i18n-review.csv                                       # regenerated (tracked)
CLAUDE.md                                                  # the Optimizer's purchase rules, TotalSteps, the hand-back
```

`RunRequest.cs` doesn't change: `AnnuityRequest.ToAnnuities` keeps row order, so an annuity's index in the template is its row's index on the page.

**Structure Decision**: No new project. All purchase logic stays in `AnnuityPurchase` and `SpendingOptimizer`. The page's row logic moves into one small DOM-free script, like `run-sort.js`, so Node can test it (Q5).

## Design

### 1. Money set aside (FR-002 to FR-005, FR-011)

**`AnnuityPurchase.SetAside(template)`** goes through the planned purchases (annuities with `Purchase`) by date, then by list order. Each draws from:
1. money arriving into its account, latest arrival first, up to what that arrival has left. An arrival counts when its `MoneyArrival.PurchaseDate` is on or before the planned date. After-tax rows land in Brokerage, Tax Deferred rows in Tax Deferred, and nothing lands in Roth.
2. the account's plan-start balance, for the rest.

It returns, per account, the amount set aside from the plan-start balance and from each money-arriving row. Growth, withdrawals and conversions aren't predicted (Q1). A planned purchase that needs more than is there takes all of it; the engine then buys the share the account can pay, as Core does today (Q1, FR-011, Q4).

**`AnnuityPurchase.FreeView(template)`** is a copy with the set-aside taken off the plan-start balances:
- Tax Deferred: off `InitialTaxableBalance`.
- Brokerage: off basis and gain in proportion, as a sale would.
- Roth: off gains first when the planned date is at or after 59½, otherwise off basis first, then the other. The engine pays a Roth purchase only from what is eligible on its date.

**Sizing.**
- `Amounts`, `AfterTaxAmounts` and `Source` read the free view. Free Brokerage pays first and Roth pays the rest.
- `Apply` still subtracts from the real template, so the planned purchases find their money in the engine.
- `ArrivalOpportunities` caps each row's `Available` at its amount less what is set aside from that row. A row that is fully spoken for gives no opportunity (FR-005). This replaces spec 008's "not subtracted" rule, so its comment and `OptimizerTests.cs:1021-1033` change.
- A template with no planned purchases sets aside nothing, so every size, opportunity and `Source` is computed exactly as today (FR-013).

### 2. Moving a planned purchase (FR-006 to FR-008, FR-010)

**`AnnuityPurchase.MovableAnnuities(template, options)`** gives, in list order, the indexes of the planned purchases that:
- are dated after the plan start;
- can be priced (`options.MonthlyPer100k > 0`);
- would still keep the rules on the plan start date: a Tax Deferred COLA purchase only when `Annuity.ColaAllowedFromTaxDeferred(birthdate, RetirementDate)`;
- is a SPIA: its `FirstPayment` equals its `Purchase.Date`. A planned DIA (first payment after its purchase date) is never movable, the owner's gate 3 decision.

**`AnnuityPurchase.Move(template, options, index)`** returns a copy in which that annuity changes as follows:

| Field | Value after the move |
|---|---|
| `Purchase.Date` | `RetirementDate` |
| `FirstPayment` | `RetirementDate` (only SPIAs move) |
| `Purchase.Price` | its price, or the most its account can pay on the plan start date if that's less: the free view's balance plus this purchase's own set-aside, keeping the room the engine keeps for a Brokerage sale's tax |
| `MonthlyPayment` | `MonthlyPayment(options.MonthlyPer100k, price, cola)`: today's rate for the age on the plan start date, the rate Optimize's own plan-start purchase uses |
| `Purchase.Source`, type, COLA, `Basis` rule | unchanged |

It stays a planned purchase (`Purchase` kept), so the engine takes its price on that date in each market, exactly as the runner will (Q8).

**`SpendingOptimizer.MovePlanned`** runs inside `Purchases`, after the plan without purchases is searched and before `BuyOnRetireOn`. Because it's inside `Purchases`, choosing the mix (`ChooseMix`) runs it at the chosen mix too and counts it in `PlanSteps`. It runs even when the plan already holds three annuities, since a move takes no slot:
- For each movable annuity, in date order, it searches `Move(current, …)` in full, one step per claiming age.
- It keeps the move only when the midpoint spend is strictly higher than the best so far (Q7).
- Each kept move becomes the base for the next one and for every later stage.
- A moved purchase is the same annuity, so it takes no slot in the cap of three (Q9).
- `BuyOnRetireOn` and the arrival stages then run on the moved template and size from its free view.

**What the result records.**
- Each kept move is a `PlannedPurchaseMove(AnnuityIndex, From, To, Price, MonthlyPayment, MonthlyPer100k, RateAsOf, AnnualIncrease, Funding, SpendBefore, SpendAfter)`.
- `SpendOptimum.MovedPurchases` lists them. It is null when nothing moved and then not written (`[JsonIgnore(Condition = WhenWritingNull)]`, like `OptimizationResult.Mix`), so a result without moves serializes exactly as today.
- The Retire On decision's `SpendWithout` is the plan after moves, the plan Optimize's own purchase is weighed against.

**Steps.**
- `PlanSteps` adds `ages` for each movable annuity, counted from the template as entered.
- A kept move can shrink a later stage. For example, a moved purchase no longer draws on money arriving, so the free Tax Deferred can drop a kind of size. The steps that stage no longer has are reported at once (`progress.Done(n)`), as the cap of three does today. So `totalSteps` is still known before the run.

### 3. Never Already owned, and the hand-back (FR-008, FR-009)

**In the Optimizer.** It never turns a planned purchase into an owned one: `Move` keeps `Purchase`, and nothing removes it. A test checks every tested optimized template: every annuity that had a `Purchase` still has one.

**`wwwroot/handoff-annuities.js`** exposes `window.HandoffAnnuities.rows(entered, optimum)`, with no DOM and no text (Q5). It returns:
- `updates`: for each entry in `optimum.movedPurchases`, `{ index, purchaseDate, monthlyPayment, investment }` for the row at `annuityIndex`. Paid with is kept.
- `added`: Optimize's own purchases, built as `applyOptimized` builds them today. The plan-start one has no `paidWith`, so it comes back Already owned with the balances lowered (Q8). Those after money arrives are planned from their account.
- No entered planned row (one whose `paidWith` is a balance) ever comes back with `paidWith` missing or `owned`.

**In the page.**
- `applyOptimized` (`app.js`, from line 1988) calls the script. It updates the moved rows in place (purchase date, Return (monthly $), investment), then calls `addHandoffAnnuities(added)` as today. It never touches other rows.
- `handoffText` adds `runner.handoff.movedAnnuity` for each moved purchase: the row number, the account, the old and new dates, the price, and the payment with the COLA wording. `runner.handoff.futureRate` follows once (Q10).
- PagesTests pins the script's load order (after `run-sort.js`, before `app.js`) and that it has no `document`, `I18n` or `t(`.
- Gordon is out of scope (the owner's gate 3 decision): its message keeps listing Optimize's own purchases (the hand-off's `annuities`) and isn't extended to moved purchases.

### 4. Byte-identical without planned purchases (FR-013)

**Before any product change** (a task right after the regression test), a throwaway harness writes SHA-256 hashes of:
- the serialized `OptimizationResult` from `SpendingOptimizer.Optimize`;
- the full NDJSON stream bytes from `POST /api/run/optimize` and `POST /api/optimal`, as a Plus visitor with `TestSpiaRates`.

The harness is a scratchpad test project referencing the solution, never committed.

**Scenarios**, none with planned purchases:
- the Optimal page's defaults;
- the same with `considerAnnuities: false`;
- the same with `optimizeMix: true`;
- the runner's defaults through Optimize;
- the runner's defaults with an owned SPIA;
- the runner's defaults with a job;
- the runner's defaults with three owned annuities.

It also records `TotalSteps` for each.

**After the fix**, the final verification task runs the same harness again. Every hash and step count must match, and tasks.md records both lists. This is how #130 checked its unticked results. Paths are seeded and the test SPIA clock is fixed, so the bytes are deterministic.

### 5. The regression test (FR-001)

**The test.** `RunOptimizeEndpointTests.Optimize_NeverSpendsTaxDeferredMoneyAPlannedPurchaseWillUse` posts the runner's defaults (Tax Deferred 1,000,000) plus a planned SPIA of 400,000 from Tax Deferred, dated three years after the plan start. It reads the `result` event. It asserts that the Tax Deferred taken by Optimize's own plan-start purchase (`purchase.source.fromTaxDeferred`), plus the planned price (on whichever date it ends up), is at most 1,000,000.

**Why it fails today.** Optimize takes 1,000,000, as the 2026-12-27 reproduction showed. The test fails with a message naming both figures.

**Recording.** It is committed alone. The failing run's output is pasted into tasks.md and the PR description.

## Complexity Tracking

No constitution violations.
