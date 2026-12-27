# Implementation Plan: Every annuity is a funded, dated purchase, and Optimize never spends its money twice

**Branch**: `feature/151-optimize-planned-purchase` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/019-optimize-planned-purchase/spec.md`. The owner approved it at gate 2 on 2026-12-27, accepting the recommended answers to O1-O13.

## Summary

Optimize on the Scenario runner sizes its own annuity purchases against whole balances, so a planned purchase can be starved. Its own plan-start purchase comes back as "Already owned", which hides where the money went. The owner's fix removes Already owned from the app and has Optimize judge every planned purchase.

The work comes in this order:

1. **A failing test first** (FR-001): an endpoint test of the owner's scenario. It's run on today's code to see it fail, recorded, committed alone and pushed (research R1).
2. **Already owned goes** (FR-002 to FR-006, O1, O12, R8):
   - the request accepts only Tax Deferred, Brokerage or Roth with a purchase date;
   - the Annuity tab loses the owned option, line, footnote and tax box;
   - old links and hand-offs drop an owned row with a note;
   - Core keeps its internal support (O2, R9).
3. **Optimize's own plan-start purchase becomes a planned purchase** from one account, measured exactly as the engine runs it (O3, O4, R2). The up-front Brokerage tax estimate goes.
4. **Money set aside** (Q1, Q2, R3): Optimize's own purchases, on the plan start date and after money arrives, use only money the planned purchases need not.
5. **A judge stage** (O5-O8, R4, R5): before Optimize's own purchases, each planned purchase is kept, removed, or changed in date or amount. A change is kept only on a strictly higher midpoint spend. The result reports changes in `plannedChanges`.
6. **The hand-back** (Q5, O9, R7): a new DOM-free `handoff-annuities.js` works out the runner's rows (kept, changed in place, removed, added). Balances stay as entered, and the note says what changed. The Optimal page shows and hands over its purchase the same way (O13).
7. **Measured, not assumed**:
   - byte-identity hashes before and after (FR-015, R11);
   - the Optimal page's default result before and after, since O3 changes results with a purchase;
   - run time against O11;
   - CLAUDE.md's figures re-measured.

## Technical Context

**Language/Version**: C# 13 on .NET 10 (Optimizer, Web, tests). Vanilla JavaScript in the browser, with no build step. Node's test runner for page scripts.

**Primary Dependencies**:
- `MonteCarloSimulation.Core`: no logic change, three comments only.
- `MonteCarloSimulation.Optimizer`: `AnnuityPurchase`, `SpendingOptimizer`, `OptimizationModels`.
- `MonteCarloSimulation.Web`: `AnnuityRequest`, `RunRequest`, `OptimalRequest`, `OptimizerPurchases`, `Program.cs`, and `wwwroot` (`index.html`, `app.js`, `date-fields.js`, `scenario-link.js`, `optimal.js`, `optimal.html`, `inputs.js`, `styles.css`, `i18n/*.json`).
- xUnit with `WebApplicationFactory`, and `node:test`.

**Storage**: N/A

**Testing**:
- `dotnet test MonteCarlo.sln`, chiefly `MonteCarloSimulation.Optimizer.Tests` (`OptimizerTests`) and `MonteCarloSimulation.Web.Tests` (`RunOptimizeEndpointTests`, `RunEndpointTests`, `OptimalEndpointTests`, `TierAccessTests`, `PagesTests`, `TranslationTests`).
- The Node tests from Git Bash: `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. A new `tools/handoff-annuities/handoff-annuities.test.mjs` joins them, and `scenario-link`, `date-fields`, `i18n` and `gordon` change or are rechecked.

**Target Platform**: Azure Linux web app (local development on Windows)

**Project Type**: A web service with static pages. The Optimizer is a library the web service calls.

**Performance Goals** (O11):
- Without planned purchases: the same steps (see "Needs the owner") and about the same time.
- With planned purchases: at most 2× the time on the same scenario. The judge stage adds `1 + 2 × ages` steps per planned purchase, so at most 3 × 19 with 9 ages.

**Constraints**:
- Core's math is unchanged (FR-013).
- `TotalSteps` is known before the run (R6).
- No `/api/run` change for scenarios without annuities (FR-015).
- Results that buy nothing for scenarios without annuities are byte-identical, apart from the point under "Needs the owner".

**Scale/Scope**: At most 3 annuities per scenario. About 3 Optimizer files, 6 server files, 9 page files and 1 new page script change, plus tests, i18n keys, README and CLAUDE.md.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status |
|---|---|
| I. The goal decides | Pass. Every judgment of a planned purchase and every purchase of Optimize's own is kept only when it raises the midpoint spend, the goal's own measure. No withdrawal-order, conversion-line or tax-funding rule changes. The Strategy Lab never passes purchase options and uses no annuities, so it isn't rerun (R10). |
| II. One engine | Pass. Core's logic is unchanged. Optimize now measures its plan-start purchase *through* the engine (a planned purchase) instead of estimating its Brokerage tax itself, which removes a calculation outside Core (R2). |
| III. Tested before it ships | Pass. FR-001's test comes first, committed alone and pushed. Each story's tests are written and seen failing before its code. Every suite runs before (T001) and after. The page is checked in a browser. |
| IV. English and Spanish | Pass. New and changed strings go through `data-i18n`/`t()` with Spanish, and the review sheet is regenerated. Removed keys are removed from both files. |
| V. Paid features in one place | Pass. Annuities stay behind the `annuity` feature (`FreeTier.LockedAnnuity`, unchanged). The new 400s apply to every tier. No new feature or lock. |
| Records | Pass. Committed text has no prices, dollar costs or spend figures. Scenario amounts are model inputs. CLAUDE.md's re-measured figures follow its existing convention of documenting model outputs; see "Needs the owner". |

Post-design re-check: still passes. No new project, no engine change, no new feature flag.

## Project Structure

### Documentation (this feature)

```text
specs/019-optimize-planned-purchase/
├── spec.md
├── plan.md              # This file
├── research.md          # R1-R11: decisions and alternatives
├── data-model.md        # Request, Optimizer and page shapes
├── quickstart.md        # Run the test, the suites, the browser check, the timing
├── contracts/
│   ├── annuity-request.md     # What the runner's endpoints accept and refuse
│   ├── optimize-result.md     # plannedChanges and account in the result event
│   └── handoff-annuities.md   # window.HandoffAnnuities and the note keys
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
├── Annuity.cs, PlannedPurchase.cs, RetirementTimeline.cs   # comments only (R9)

MonteCarloSimulation.Optimizer/
├── AnnuityPurchase.cs      # Apply as a planned purchase from one account; per-account sizes with the Brokerage tax room;
│                           #   SetAside; PlannedChoices; ArrivalOpportunities net of set-aside; Source removed
├── SpendingOptimizer.cs    # JudgePlanned stage; PlanSteps' upper bound and early reporting; generic screen
└── OptimizationModels.cs   # AnnuityCandidate.Account; AnnuityPurchaseOptions.PlannedRates; PlannedPurchaseChange;
                            #   SpendOptimum.PlannedChanges; AnnuityPurchaseDecision.Account

MonteCarloSimulation.Web/
├── AnnuityRequest.cs       # only the three accounts; purchase date always; owned branch and rule removed
├── RunRequest.cs           # comments; planned dates for PlannedRates
├── OptimalRequest.cs       # PurchaseOptionsAt(..., plannedDates)
├── OptimizerPurchases.cs, Program.cs   # pass the planned dates
└── wwwroot/
    ├── handoff-annuities.js   # new (R7)
    ├── index.html             # Annuity tab without Already owned; loads handoff-annuities.js
    ├── app.js                 # rows default (O12); owned branches out; applyOptimized via HandoffAnnuities; notes; O1 notes
    ├── date-fields.js         # owned DIA bounds out
    ├── scenario-link.js       # drops owned rows, droppedOwned
    ├── optimal.js, optimal.html  # balances as entered; account and date on the Annuity tab; planned hand-off (O13)
    ├── inputs.js              # purchaseTaken removed (if nothing else uses it)
    ├── styles.css             # .annuity-owned out
    └── i18n/en.json, es.json  # keys added, reworded, removed

MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs     # judge stage; sizes beside planned purchases; Apply as planned;
                                                           #   arrivals net of set-aside; up-front-model tests rewritten (R10)
MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs # FR-001 test; owned → planned; changes through the endpoint
MonteCarloSimulation.Web.Tests/RunEndpointTests.cs         # 400s for owned/undated; owned fixtures → planned
MonteCarloSimulation.Web.Tests/TierAccessTests.cs, OptimalEndpointTests.cs, PagesTests.cs
tools/handoff-annuities/handoff-annuities.test.mjs         # new
tools/scenario-link/scenario-link.test.mjs, tools/date-fields/date-fields.test.mjs, tools/gordon/*.test.mjs (rechecked)
docs/i18n-review.csv        # regenerated (tracked)
README.md, CLAUDE.md        # Already owned, the Optimizer's purchases, the hand-off, the re-measured figures
```

**Structure Decision**: No new project. Purchase logic stays in `AnnuityPurchase` and `SpendingOptimizer`. The page's row logic moves into one DOM-free script like `run-sort.js`, so Node can test it (Q5).

## Design

### 1. Already owned goes (FR-002 to FR-006; R8, R9)

- **Server**: `AnnuityRequest.ParsedPaidWith` returns valid only for `taxDeferred`/`brokerage`/`roth`. `Validate` refuses anything else on `annuities[i].paidWith` before the purchase checks, which then run for every row. `ToAnnuity` always builds a `PlannedPurchase`. `EarliestDiaStart` and the owned DIA rule go, along with the `server.annuityStart`/`server.annuityInvestment` messages, which are no longer produced (contracts/annuity-request.md).
- **Annuity tab**:
  - `index.html` loses the `owned` option, the owned footnote and the `.annuity-tax-owned` label. The intro line is reworded (`runner.annuity.owned` → `runner.annuity.intro`, "Annuities you plan to buy, each from one account on its purchase date"). The Paid with title and the DIA start title lose their owned clauses.
  - `app.js`: `paidWith` defaults to `taxDeferred`. `addAnnuityRow` dates the row at the plan start (following it until edited, like the employment start) and a DIA's start 2 years after it. `updateAnnuityRow`, the COLA rule, `fillAnnuityRow` and the SPIA-rate lookup lose their owned branches. `annuityLine` loses `runner.annuityLine`/`.numbered`.
  - `date-fields.js` loses the owned bounds. `styles.css` loses `.annuity-owned`.
- **Links and hand-offs (O1)**: `ScenarioLink.decode` drops owned rows and reports `droppedOwned`. `applySharedScenario` and `applySimulatorHandoff` add `runner.shared.ownedDropped`/`runner.handoff.ownedDropped` to the note.
- **Core (O2)**: three comments.

### 2. Optimize's own purchase as a planned purchase (FR-009; O3, O4; R2)

- `AnnuityCandidate(Amount, Cola, Account)`; `Funding` is derived.
- `Candidates` lists:
  - Tax Deferred sizes (level, and COLA from 59½);
  - Brokerage sizes;
  - Roth sizes (level and COLA, when `ConsiderAfterTax`).

  Each is sized from the free money (§3). Brokerage sizes stop at `Brokerage × (1 − 0.2 × gainFraction)`; Roth sizes at what's eligible on the plan start date.
- `Apply(template, options, amount, cola, account)` appends a planned annuity on `RetirementDate` from `account` and changes no balance.
- `Source`, `AfterTaxAmounts`' combined capacity and the wage-aware sale estimate go. The decision's `Source` has funding and zero amounts, and `Account` is set when bought.
- Finalists remain one per `(Funding, Cola)` kind, so `FinalistCount` and the steps formula are unchanged.

### 3. Money set aside (FR-008; Q1, Q2; R3)

`SetAside(template)` per data-model.md. The free plan-start money per account is the balance less its plan-start set-aside, floored at 0. `ArrivalOpportunities` uses each row's amount less its set-aside, dropping a row with less than one step. The rule is computed on the template as judged (§4), so a removed or lowered planned purchase frees its money.

### 4. The judge stage (FR-007, FR-010, FR-012; O5-O8; R4, R5)

`Purchases(...)` becomes:

1. `JudgePlanned`. For each planned annuity, by date then index:
   - `PlannedChoices` (dates, amounts, removal);
   - screen them (generic `ScreenPurchases<T>`; today's call sites pass `AnnuityCandidate`, so their behaviour is unchanged);
   - search the top 2 in full;
   - keep the best if its spend is strictly higher;
   - record a `PlannedPurchaseChange`.
2. `BuyOnRetireOn` on the judged template, from free money, while it holds fewer than 3 annuities.
3. Each `BuyWithArrival` stage, from the row's free amount, while under the cap.

`SpendOptimum.PlannedChanges` holds the changes, null when none. Each change's `SpendWithout`/`SpendWith` are the plan's midpoint spends before and after it. `AnnuityPurchaseDecision.SpendWithout` for Optimize's own purchase is the judged plan's spend, so the card's "without and with" still compares like with like.

`PlannedRates` (R5): `RunRequest`'s Optimize path asks `OptimizerPurchases.ForAsync` for rates on the plan start date and every January 1 in the plan when the request holds a planned SPIA. `OptimalRequest.PurchaseOptionsAt(..., plannedDates)` builds the dictionary from the same `SpiaPayoutModel`.

### 5. Steps (O11; R6)

`PlanSteps` adds `1 + 2 × ages` per planned annuity and counts the own and arrival stages on the upper-bound view (no set-aside, cap without planned annuities). At run time, absent kinds, finalists and stages report their steps at once. `ChooseMix` keeps `progress.Done(PlanSteps(inputs) - ages)`. Without planned purchases, `PlanSteps` is computed exactly as the candidates give it.

### 6. The hand-back and the Optimal page (FR-011; Q5, O9, O13; R7, R8)

- **Runner**: `applyOptimized` calls `HandoffAnnuities.rows(request.annuities, optimum, request.retirementDate)`, clears the rows, fills them in order (`fillAnnuityRow`), and lowers no balance. The note (`handoffText`) writes the `notes` with the keys in contracts/handoff-annuities.md and keeps `runner.handoff.futureRate`. `handoff.annuity` keeps `investment`, `monthlyPayment`, `cola` and `taxDeferred` for Gordon.
- **Optimal page**:
  - `applyPurchase` shows the purchase on the Annuity tab with its account and the plan start date (`optimal.annuity.boughtFrom`) and changes no balance field. The balance notes, `SOURCE_FIELDS`' lowering, and `readRequest`'s add-back go.
  - `removePurchase` clears the display only.
  - The hand-off item gets `paidWith`, `purchaseDate` and `type`, and drops `saleTax`.
  - `Inputs.purchaseTaken` goes if no other caller remains.

### 7. What O3 changes elsewhere (R10)

- **CLAUDE.md**:
  - re-measure and update the Optimal page's documented default outcome and steps (the "Annuity purchase" and "Buying after money arrives" passages and the run-time sentences);
  - remove the Brokerage sale's estimated-tax example and the `saleTax` notes;
  - rewrite the Annuity, hand-off, Optimize and shared-link passages for "every annuity is a purchase", the judge stage and `plannedChanges`.
- **README.md:39**: reworded.
- **Tests pinning the up-front model** (listed in R10): rewritten to the planned-purchase model. No test pins CLAUDE.md's dollar figures. Step-count tests are rechecked.
- **Model Info and the Strategy Lab**: unaffected. No rerun (R10).

## Needs the owner (found while planning; not decided here)

1. **O4/O3 against FR-015's "byte-identical when it buys none" and O11's "same steps".** For a scenario without annuities, Optimize (which always weighs purchases for Plus) still weighs after-tax sizes. Under O4 they're counted per account, and under O3 Brokerage keeps its tax room. So a run that buys nothing can still report a different `amountsConsidered`. In edge cases (for example a little Brokerage and a little Roth that together make one step today), an after-tax kind can appear or vanish, so the step count and the screen differ too. The spends, claiming ages and every other field of a run that buys nothing are unaffected.
   - **This plan's reading**: FR-015/SC-006's byte identity is checked on runs that weigh no purchase (`considerAnnuities: false`, or no size possible) and on `/api/run`. Runs that buy nothing are checked field by field, with `amountsConsidered` (and, in such edge cases, `totalSteps`) allowed to differ.
   - If the owner wants strict identity there, O4/O3 sizing would apply only beside planned purchases, which the owner's O3 answer rules out. Please confirm the reading.
2. **CLAUDE.md's dollar figures.** CLAUDE.md already documents model outputs, such as the default household's spends and purchase sizes. The repo rule is no prices or dollar costs; these are model outputs, not costs. Until the owner says otherwise, T043 describes a changed outcome without new dollar figures and removes figures that no longer hold. The owner may prefer the re-measured figures written in, as the existing convention does.

## Complexity Tracking

No constitution violations to justify.
