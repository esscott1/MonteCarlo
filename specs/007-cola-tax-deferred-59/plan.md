# Implementation Plan: No COLA annuity bought with Tax Deferred money before 59½

**Branch**: `feature/124-cola-tax-deferred-59` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/007-cola-tax-deferred-59/spec.md`

## Summary

A household may not have a COLA annuity bought with Tax Deferred money before 59½ on its purchase date (section 72(t): payments before 59½ must stay equal). One Core helper says when a household is 59½; the Optimizer leaves Tax Deferred COLA candidates out before that date, on the plan start date and in each Tax Deferred money-arriving stage; the server's annuity validation refuses such a planned purchase with a field error on `annuities[i].cola`; the Scenario runner shows the same message on the COLA box before sending. Everything else is unchanged; the Optimal page's default household (57½) gets a new recommendation without its Tax Deferred COLA purchase.

## Technical Context

**Language/Version**: C# / .NET 10 (Core, Optimizer, Web); vanilla JavaScript (wwwroot)

**Primary Dependencies**: none new

**Storage**: none

**Testing**: xUnit (`MonteCarloSimulation.Core.Tests`, `MonteCarloSimulation.Optimizer.Tests`, `MonteCarloSimulation.Web.Tests`), Node `node --test` (`tools/*/*.test.mjs`, `.github/scripts/*.test.mjs`), a browser check of the Scenario runner

**Target Platform**: Azure App Service (Linux), browsers

**Project Type**: web app + engine library

**Performance Goals**: no slower; the Optimizer screens fewer candidates for households under 59½

**Constraints**: results bit-identical for households 59½ or older on every purchase date and for runs weighing no purchase; no Strategy Lab change

**Scale/Scope**: about 8 source files, plus tests and docs

## Constitution Check

| Principle | How this plan meets it |
|---|---|
| I. The goal decides | Not a choice of which account pays: it's a legal limit on what may be bought. No lab rerun: the Strategy Lab never buys annuities and Model Info's Optimal-defaults comparison passes no purchase options. |
| II. One engine | The 59½ date lives once in Core (`Annuity.ColaAllowedFromTaxDeferred`), called by the Optimizer and the server's validation. The page's copy of the date rule is presentation only (the server enforces it), like the page's other date checks. |
| III. Tested before it ships | Core, Optimizer and Web tests pin the rule; the full .NET and Node suites run; the runner is checked in a browser. |
| IV. English and Spanish | One new message key (`runner.annuity.colaBefore59`) and one server template (`server.annuityColaBefore59`) in `en.json` and `es.json`; the review sheet is regenerated. |
| V. Paid features in one place | No feature check changes: planning annuities is already the `annuity`/`annuity-cola` features. The server enforces what the page shows. |

Gate: passes.

## Project Structure

### Documentation (this feature)

```text
specs/007-cola-tax-deferred-59/
├── spec.md
├── plan.md          # this file
├── quickstart.md
├── tasks.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Core/
└── Annuity.cs                      # FiftyNineAndAHalf(birthdate), ColaAllowedFromTaxDeferred(birthdate, purchaseDate)

MonteCarloSimulation.Optimizer/
├── AnnuityPurchase.cs              # Candidates: no Tax Deferred COLA before 59½ on the plan start date;
│                                   # ArrivalOpportunities: each opportunity's ColaAllowed; ArrivalCandidates honours it
├── OptimizationModels.cs           # ArrivalOpportunity gains `bool ColaAllowed`
└── SpendingOptimizer.cs            # ArrivalSteps counts the candidates' kinds, not options.ConsiderCola

MonteCarloSimulation.Web/
├── AnnuityRequest.cs               # Validate takes the birthdate; refuses a Tax Deferred COLA before 59½
├── RunRequest.cs                   # passes Birthdate to AnnuityRequest.Validate
└── wwwroot/
    ├── app.js                      # updateColaRule(row): custom validity on the COLA box
    └── i18n/en.json, es.json       # the two new keys

tests: Core.Tests (AnnuityTests or ComponentTests), Optimizer.Tests/OptimizerTests.cs, Web.Tests/RunEndpointTests.cs,
       Web.Tests (i18n/pages tests as they already run); docs/i18n-review.csv regenerated
docs: CLAUDE.md, README (if it describes the purchase rules)
```

**Structure Decision**: existing projects only; no new project or file beyond tests.

## Design

### 1. The 59½ date (Core)

In `Annuity.cs` (public static, beside `ColaIncrease`):

- `public static DateOnly FiftyNineAndAHalf(DateOnly birthdate) => birthdate.AddYears(59).AddMonths(6);` (`DateOnly.AddMonths` clamps to the month's last day: August 31, 1967 gives February 28, 2027; August 31, 1968 gives February 29, 2028.)
- `public static bool ColaAllowedFromTaxDeferred(DateOnly birthdate, DateOnly purchaseDate) => purchaseDate >= FiftyNineAndAHalf(birthdate);`

Comment: section 72(t) (payments from a Tax Deferred account before 59½ avoid the 10% penalty only as substantially equal periodic payments; a level life annuity qualifies, a COLA's rising payments don't); a non-qualified immediate annuity is exempt under 72(q)(2)(I), so after-tax purchases aren't limited. The engine's own 59½ gate (`RetirementYear.AgeEligible`, days ÷ 365.25 at a model year's start) is a different, yearly approximation and is not changed.

### 2. The Optimizer

- `AnnuityPurchase.Candidates(template, options)`: the Tax Deferred sizes get COLA twins only when `options.ConsiderCola && Annuity.ColaAllowedFromTaxDeferred(template.Birthdate, template.RetirementDate)`; after-tax sizes keep `options.ConsiderCola` alone. Refactor `Add(amounts, funding)` to take a `bool cola` flag.
- `ArrivalOpportunity` gains `bool ColaAllowed` (last positional parameter). `ArrivalOpportunities` sets it to `funding == AnnuityFunding.AfterTax || Annuity.ColaAllowedFromTaxDeferred(template.Birthdate, date)`.
- `ArrivalCandidates(opportunity, options)`: COLA twins only when `options.ConsiderCola && opportunity.ColaAllowed`.
- `SpendingOptimizer.ArrivalSteps(candidates, options, ages)`: `candidates.Count == 0 ? 0 : 1 + ages * candidates.Select(c => c.Cola).Distinct().Count()` (the stage searches the best of each kind present), so `TotalSteps` matches what runs. `options` may become unused there; drop the parameter if so.
- `FinalistCount` already counts distinct (Funding, Cola) kinds among the candidates, so the plan-start stage's step count follows automatically.
- The decision records (`AnnuityPurchaseDecision.AmountsConsidered`) report the smaller candidate count; nothing else changes.
- Comments describing the candidate sets (top of `AnnuityPurchase`, `Candidates`, `ArrivalCandidates`, `OptimizationModels` on `ConsiderCola`, `SpendingOptimizer.Optimize`/`TotalSteps`) mention the rule.

### 3. The server (Web)

- `AnnuityRequest.Validate(rows, birthdate, retirementDate, years, retirementValid, arrivals, errors)`: new `DateOnly birthdate` parameter (pass `default`-safe: only check when the purchase date is known). For each planned row with `Cola` true, find its money: `source == PurchaseSource.TaxDeferred`, or `source == PurchaseSource.MoneyArriving` with that arrival's kind Tax Deferred (`MoneyArrivalRequest` kind field). With the purchase date the row validation already works out (`date`: the entered date, or `ArrivalPurchaseDate` for an arrival), if `!Annuity.ColaAllowedFromTaxDeferred(birthdate, date)`, add `errors[$"annuities[{i}].cola"] = $"A COLA annuity bought with Tax Deferred money before 59½ isn't allowed. Buy it on or after {FiftyNineAndAHalf:yyyy-MM-dd}, untick the COLA, or pay with after-tax money."` Only when no other error already concerns that row's date/source (skip when `date` is null).
- `RunRequest.Validate` passes `Birthdate`. Check that `/api/run/optimize` and `/api/run/optimize-social-security` use `RunRequest.Validate` (they do, per CLAUDE.md), so they refuse it too. Check any other caller of `AnnuityRequest.Validate` and update it.
- Check the order of 400 vs 403 (`FreeTier.LockedAnnuity`): validation runs first, so a Free visitor's request with an annuity is still a 403 only after passing validation; no change.

### 4. The page (Scenario runner, `app.js`)

- `fiftyNineAndAHalf(birthdateIso)`: `addMonths(addYears(b, 59), 6)` with month-end clamping, matching `DateOnly.AddMonths` (add a small `addMonths` helper if there isn't one; reuse `addYears`).
- `updateColaRule(row)`: when the row is planned with Tax Deferred money (`paidWith(row) === 'taxDeferred'`, or an arrival source whose row's kind is `taxDeferred`), the COLA box is ticked, and the purchase date (`purchaseDateOf(row)`) is before the household's 59½ date, `cola.setCustomValidity(t('runner.annuity.colaBefore59', { date: formatAsOf(fiftyNineAndAHalf(birthdate)) }))`; otherwise `''`. A locked COLA box (Free) is never ticked, so it stays valid.
- Call it at the end of `updateAnnuityRow(row)` (which already runs on Paid with, type, purchase date and arrival changes) and from the COLA box's change handler in `initAnnuityCola`, and for every row when the birthdate or the Plan start date changes (find the existing listener on `retirementDate` that refreshes annuity rows, and add `birthdate` beside it).
- The existing invalid-field handling (`Inputs.initTabs`: a field failing validation on a hidden tab opens that tab) shows it on Run; `reportValidity` shows the message. Check that the COLA checkbox, inside a `label`, shows the bubble; if the form uses a custom error list, make sure the message appears there.
- The server's message: add a `server.annuityColaBefore59` template matching the English server message (with its `{date}` placeholder) so `I18n.translateServerMessage` translates it, and map the field key `annuities[i].cola` like the other `annuities[i].*` keys (check how `field.*` names are resolved for indexed keys and follow it).

### 5. Tests

- **Core** (`MonteCarloSimulation.Core.Tests`): `FiftyNineAndAHalf` for an ordinary date (1969-07-07 → 2029-01-07), month-end clamping (1967-08-31 → 2027-02-28; 1968-08-31 → 2028-02-29), and `ColaAllowedFromTaxDeferred` on the day before (false) and the day itself (true).
- **Optimizer** (`OptimizerTests.cs`):
  - `Candidates` for a household under 59½ on the plan start date with `ConsiderCola` and `ConsiderAfterTax`: no candidate with `Funding == TaxDeferred && Cola`; Tax Deferred level, after-tax level and after-tax COLA present. At 59½ exactly on the plan start date: Tax Deferred COLA present.
  - `ArrivalOpportunities`/`ArrivalCandidates`: a Tax Deferred row whose purchase date is before 59½ → `ColaAllowed` false and only level candidates; one after → COLA too; an after-tax row before 59½ → COLA too.
  - `TotalSteps` equals the number of `StepDone` calls for a household under 59½ with a Tax Deferred arrival before 59½ (listener count test, like the existing progress test).
  - Existing tests that pin the Optimal page's default result (the Tax Deferred COLA purchase of $1M) are updated to the new result, with a comment saying why (the default household is 57½). Run the default once in Release to read the new figures; don't guess them.
- **Web** (`RunEndpointTests.cs`): a planned Tax Deferred COLA purchase before 59½ → 400 with `annuities[0].cola`; the same on the 59½ date → 200; Brokerage-paid COLA before 59½ → 200; owned tax-deferred COLA → 200; a Tax Deferred money-arriving row with a COLA purchase before 59½ → 400 on `annuities[0].cola`; `/api/run/optimize` with the bad row → 400. Use the `PlusAppFactory` like the existing annuity tests.
- Any Web test pinning the Optimizer's default purchase (`OptimalEndpointTests`, hand-off or teaser tests reading `annuityGainMonthly`) is updated from a real run.
- **i18n**: `node tools/i18n/review-sheet.mjs`; the i18n test passes.

### 6. Docs

- CLAUDE.md: the Optimizer's **Annuity purchase** paragraph (candidates: no Tax Deferred COLA before 59½ on the purchase date, section 72(t)), its run-time sentence about the default buying "a $1M COLA SPIA with Tax Deferred money" (replace with the new default from the Release run; keep durations as measured, and re-measure the default's run time), the Scenario runner's Annuity tab paragraph (the COLA refusal), and the cash-flow **Annuities** paragraph (`AnnuityRequest.Validate` checks it).
- README: only if it states what the Optimizer may buy.

## Complexity Tracking

None.
