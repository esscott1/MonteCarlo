# Implementation Plan: Optimize keeps or replaces a planned annuity purchase, and never hands back one it starved

**Branch**: `feature/151-optimize-planned-purchase` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: `specs/019-optimize-planned-purchase/spec.md`, approved by the owner on 2026-12-27 (gate 2) with QA-QD as recommended.

## Summary

Today Optimize sizes its own annuity purchases against whole balances, so it can starve a planned purchase in the runner's scenario. The fix reuses Optimize's existing purchase search (`Purchases`: the plan-start screen and `ArrivalOpportunities`) and adds only keep or replace:

1. **The failing test first** (FR-001): an endpoint test of the owner's scenario. It's run on today's code to see it fail, recorded, then committed alone and pushed.
2. **Keep = money set aside.** Before Optimize sizes its own purchases, each planned purchase's price is taken off a copy of the balances. Money arriving into that account before the purchase date counts toward the price first (Q1). Optimize's plan-start sizes, the accounts its after-tax purchase draws on, and each arrival's `Available` are computed from what's left (QA). The real balances still pay the planned purchases in the engine.
3. **Replace = the same search without the row.** For each planned purchase, by date (QC), Optimize runs its existing search again on the scenario without that purchase. It keeps the plan with the higher midpoint spend; a tie keeps the planned purchase (QB). A replacement may buy nothing (QD).
4. **Reporting and hand-back.**
   - The result adds `replacedPurchases`, written only when one was replaced, so other results serialize as before.
   - The runner removes those rows and adds Optimize's purchases as today.
   - The note says what was replaced, in English and Spanish.
   - A tiny DOM-free helper holds the row and note logic so Node can test it (Q5).
5. **Unchanged without planned purchases.** Nothing is set aside and nothing is replaced, so results, streams and step counts are byte-identical (FR-006). Before and after hashes check it.

## Technical Context

**Language/Version**: C# 13 on .NET 10. Vanilla JavaScript (no build step). Node's test runner.

**Primary Dependencies**:
- `MonteCarloSimulation.Optimizer`: `AnnuityPurchase`, `SpendingOptimizer`, `OptimizationModels`.
- `MonteCarloSimulation.Web/wwwroot`: `app.js`, `index.html`, `i18n/*.json`.
- Core is unchanged.

**Storage**: N/A

**Testing**:
- `dotnet test MonteCarlo.sln`: `OptimizerTests`, `RunOptimizeEndpointTests`, `PagesTests`.
- The Node tests from Git Bash (`node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`), plus a new `tools/handoff-annuities/handoff-annuities.test.mjs`.

**Target Platform**: Azure Linux web app (development on Windows)

**Project Type**: A web service with static pages. The Optimizer is a library.

**Performance Goals** (SC-005): with one planned purchase, at most 2× today's time on the same scenario. A replace check costs one plan search plus one purchase search, about one more Optimize. The keep search is cheaper than today's, since its sizes are smaller.

**Constraints**:
- Byte-identical without planned purchases (FR-006).
- Core's math is unchanged.
- `TotalSteps` is known before the run.

**Scale/Scope**: At most 3 annuities. Three Optimizer files, `app.js`, one new small script, `index.html` and two i18n files change, plus tests and CLAUDE.md.

## Constitution Check

| Principle | Status |
|---|---|
| I. The goal decides | Pass. Keep or replace is decided by the midpoint spend, the goal's measure. No order, conversion or tax-funding rule changes. The Strategy Lab passes no purchase options, so there's no rerun. |
| II. One engine | Pass. Core is unchanged. Both outcomes are plans the engine runs. The set-aside only limits sizes. |
| III. Tested before it ships | Pass. FR-001's test comes first, committed alone and pushed. Each later test is seen failing before its code. Every suite runs before and after, and the browser is checked. |
| IV. English and Spanish | Pass. The note's new sentences go in `en.json` and `es.json`, and the review sheet is regenerated. |
| V. Paid features in one place | Pass. Planned purchases already need `annuity` (`FreeTier.LockedAnnuity`). Nothing new. |
| Records | Pass. No prices or dollar costs. Scenario amounts are model inputs. |

Re-check after design: still passes.

## Project Structure

### Documentation (this feature)

```text
specs/019-optimize-planned-purchase/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/optimize-result.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code

```text
MonteCarloSimulation.Optimizer/
├── AnnuityPurchase.cs      # SetAside; sizes, Source and ArrivalOpportunities read the balances left after it
├── SpendingOptimizer.cs    # Purchases (keep or replace) around BuyAll, today's purchase search; steps counted for it
└── OptimizationModels.cs   # ReplacedPurchase; SpendOptimum.ReplacedPurchases (JsonIgnore WhenWritingNull)

MonteCarloSimulation.Web/wwwroot/
├── handoff-annuities.js    # new, DOM-free: which entered rows stay, and the note facts
├── index.html              # loads it before app.js
├── app.js                  # applyOptimized removes replaced rows; handoffText adds the sentences
└── i18n/en.json, es.json   # runner.handoff.replaced, runner.handoff.removed

MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs
MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs, PagesTests.cs
tools/handoff-annuities/handoff-annuities.test.mjs
docs/i18n-review.csv, CLAUDE.md
```

**Structure Decision**: No new project. The purchase logic stays in `AnnuityPurchase`/`SpendingOptimizer`. One small DOM-free script lets Node test the hand-back (Q5).

## Design

### Keep: money set aside (FR-002, FR-005; Q1, QA)

`AnnuityPurchase.SetAside(template)` goes through the planned purchases (annuities with `Purchase`) by date. Each takes its price first from money arriving into its account with `MoneyArrival.PurchaseDate` on or before its date (after-tax rows land in Brokerage, Tax Deferred rows in Tax Deferred), then from the account's balance. It returns:
- `Free`, a copy of the template with those amounts off the balances, each floored at 0. Brokerage loses basis and gain in proportion. Roth loses basis first before 59½ on the planned date, and gains first after.
- What's taken from each money-arriving row.

Then:
- `Amounts`, `AfterTaxAmounts` and `Source` read `Free`, so a size and the accounts it draws on come from money not set aside. `Apply` still changes the real template.
- `ArrivalOpportunities` uses each row's amount less its set-aside. This replaces spec 008's "not subtracted" rule and its test (`OptimizerTests.cs:1021-1033`).
- With no planned purchase, `Free` is the template itself, and every size is today's.

### Replace: today's search without the row (FR-002, FR-003; QB-QD)

Today's `Purchases(inputs, template, without, ...)` is renamed `BuyAll`, unchanged inside. A new `Purchases` wraps it:

```
kept   = BuyAll(template)                                   # keep every planned purchase
for each planned annuity i, by purchase date (QC):
    trial = current template without annuity i
    plan  = Plan(trial) then BuyAll(trial)                  # Optimize's best without it (may buy nothing: QD)
    if plan's midpoint spend > kept's (strictly: QB): kept = plan; record ReplacedPurchase(i)
```

`ChooseMix` already calls `Purchases`, so it gets keep or replace too. `ReplacedPurchase(AnnuityIndex, SpendIfKept, SpendIfReplaced)` is listed in `SpendOptimum.ReplacedPurchases`, null when none was replaced. Indexes are those of the request's `annuities`. "What it bought instead" is the optimum's existing `Purchase`/`ArrivalPurchases`.

### Steps (TotalSteps known before the run)

Without planned purchases, `PlanSteps` is today's formula. With them, it adds, per planned purchase, `ages` + the purchase steps of the template with **no** planned purchases (the most sizes, kinds and free slots any trial can have). The keep search is also counted on that upper bound. Any steps a search doesn't use are reported at once (`progress.Done(n)`), as the cap already does.

### Hand-back and note (FR-004; Q5)

- `HandoffAnnuities.kept(entered, optimum)` returns the indexes of the entered rows to keep and, for each replaced one, `{ n, price, date, account }`.
- `applyOptimized` removes the replaced rows (then renumbers, as Remove does) before adding Optimize's purchases as today.
- `handoffText` adds one sentence per replaced row:
  - `runner.handoff.replaced`: "Replaced your {price} annuity planned for {date} with {bought}." Here {bought} lists Optimize's own purchases ("a {amount} annuity bought now", "a {amount} annuity bought on {date}").
  - `runner.handoff.removed`: "Removed your {price} annuity planned for {date}: the plan spends more without it." Used when Optimize bought nothing (QD).

## Risks

- **SC-005's 2× limit is tight:** one replace check is about a second Optimize. If the measurement is over, report it to the owner rather than change the rule.
- **The Brokerage and Roth set-aside** follows `Source`'s own Brokerage-then-Roth order. A planned Brokerage purchase's tax isn't set aside (Q1: price as entered), so in some markets it can still buy only in part (Q4).

## Complexity Tracking

None.
