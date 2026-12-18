# Implementation Plan: No COLA annuity bought with Tax Deferred money before 59½

**Branch**: `feature/124-cola-tax-deferred-59` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/007-cola-tax-deferred-59/spec.md`

## Summary

A household may not have a COLA annuity bought with Tax Deferred money that starts paying before 59½ - a SPIA on its purchase date, a planned DIA on its first payment date (section 72(t): payments before 59½ must stay equal). One Core helper says when a household is 59½; the Optimizer leaves Tax Deferred COLA candidates out before that date, on the plan start date and in each Tax Deferred money-arriving stage; the server's annuity validation refuses such a planned purchase with a field error on `annuities[i].cola`; the Scenario runner shows the same message on the COLA box before sending. Everything else is unchanged; the Optimal page's default household (57½) gets a new recommendation without its Tax Deferred COLA purchase.

## Technical Context

**Language/Version**: C# / .NET 10 (Core, Optimizer, Web); vanilla JavaScript (wwwroot)

**Primary Dependencies**: none new

**Storage**: none

**Testing**: xUnit (`MonteCarloSimulation.Core.Tests`, `MonteCarloSimulation.Optimizer.Tests`, `MonteCarloSimulation.Web.Tests`), Node `node --test` (`tools/*/*.test.mjs`, `.github/scripts/*.test.mjs`), a browser check of the Scenario runner

**Target Platform**: Azure App Service (Linux), browsers

**Project Type**: web app + engine library

**Performance Goals**: no slower; the Optimizer screens fewer candidates for households under 59½

**Constraints**: results bit-identical for households 59½ or older on every purchase date and for runs weighing no purchase; no Strategy Lab change

**Scale/Scope**: about 9 source files, plus tests and docs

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
├── AnnuityRequest.cs               # Validate takes the birthdate (null when invalid); refuses a Tax Deferred COLA before 59½
├── RunRequest.cs                   # passes `retirementValid ? Birthdate : null` to AnnuityRequest.Validate
└── wwwroot/
    ├── app.js                      # fiftyNineAndAHalf, updateColaRule(row): custom validity and the row's hint
    ├── index.html                  # the `.annuity-cola-rule` hint in #annuity-row-template
    └── i18n/en.json, es.json       # the two new keys

tests: Core.Tests (a new AnnuityRuleTests.cs), Optimizer.Tests/OptimizerTests.cs, Web.Tests/RunEndpointTests.cs and
       RunOptimizeEndpointTests.cs (new); Web.Tests/OptimalEndpointTests.cs and TierAccessTests.cs (counts that change);
       docs/i18n-review.csv regenerated
docs: CLAUDE.md, README (both describe the purchase rules)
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
- `ArrivalOpportunity` gains `bool ColaAllowed = true` (last positional parameter, defaulted). The default keeps the five positional constructions in `OptimizerTests.cs` (the record-equality assertion in `ArrivalOpportunities_AreTheArrivalsThatCanBuy_InDateOrder_WithWhatsLeftOfEach`, and the `ApplyArrival` tests) compiling and equal: their template is born 1966-01-01, so every opportunity there is allowed. `ArrivalOpportunities` sets it to `funding == AnnuityFunding.AfterTax || Annuity.ColaAllowedFromTaxDeferred(template.Birthdate, date)`.
- `ArrivalCandidates(opportunity, options)`: COLA twins only when `options.ConsiderCola && opportunity.ColaAllowed`.
- `SpendingOptimizer.ArrivalSteps(candidates, options, ages)`: `candidates.Count == 0 ? 0 : 1 + ages * candidates.Select(c => c.Cola).Distinct().Count()` (the stage searches the best of each kind present), so `TotalSteps` matches what runs. `options` may become unused there; drop the parameter if so.
- `FinalistCount` already counts distinct (Funding, Cola) kinds among the candidates (whenever `ConsiderCola || ConsiderAfterTax`), and `BuyOnRetireOn` picks one finalist per kind present, so the plan-start stage's step count follows automatically. `BuyWithArrival` likewise picks one finalist per `Cola` kind present, which is why `ArrivalSteps` must count kinds, not read `options.ConsiderCola`: today a Tax Deferred arrival before 59½ would report 1 + 2 × ages steps but run 1 + ages. The cap path (`progress.Done(ArrivalSteps(stage, ...))` when the plan already holds three annuities) uses the same `stage`, so it stays exact.
- The Free teaser runs the same Retire On stage (`OptimizerPurchases` sets `ConsiderCola` and `ConsiderAfterTax`, and no arrival rates), so its step count follows too. Nothing else reads `ConsiderCola` as "COLA candidates exist": `OptimalTeaserEvent`, the hand-off and the decision records only read what was bought.
- For the Optimal page's default household (57½ on its plan start) the Retire On stage drops from four kinds to three (Tax Deferred level, after-tax level, after-tax COLA): 9 + 1 + 3 × 9 = 37 steps instead of 46, and with the after-tax $1M arriving in year 10 (bought on 2038-01-01, age 68, still level and COLA) 56 instead of 65.
- The decision records (`AnnuityPurchaseDecision.AmountsConsidered`) report the smaller candidate count; nothing else changes.
- Comments describing the candidate sets (top of `AnnuityPurchase`, `Candidates`, `ArrivalCandidates`, `OptimizationModels` on `ConsiderCola`, `SpendingOptimizer.Optimize`/`TotalSteps`) mention the rule.

### 3. The server (Web)

- Today's signature is `AnnuityRequest.Validate(rows, retirementDate, years, horizonValid, arrivals, errors)`. Add a `DateOnly? birthdate` parameter: null means the birthdate isn't valid, and then the rule isn't checked. This matters: `RunRequest.Validate` reports a bad birthdate and carries on, and `Annuity.FiftyNineAndAHalf` on a birthdate in the far future (say 9990-01-01) throws in `AddYears`, which would turn a 400 into a 500. `RunRequest.Validate` passes `retirementValid ? Birthdate : null` (`retirementValid` is only true once the birthdate passed its own check).
- Where: after the purchase-date block (every failing date or source check there ends in `continue`, so reaching it means `date` is known, or null for an arrival with negative years) and before the planned-DIA start check. For a planned row with `Cola` true, its money is Tax Deferred when `source == PurchaseSource.TaxDeferred`, or `source == PurchaseSource.MoneyArriving` and `arrivals[arrivalIndex].ParsedKind == MoneyKind.TaxDeferred` (as `ToAnnuity`'s `preTax`). The date judged is the first payment: `row.IsDia ? row.StartDate : date` (the owner's decision: a DIA by its first payment date). If `birthdate is DateOnly born && firstPayment is DateOnly paying && !Annuity.ColaAllowedFromTaxDeferred(born, paying)`, add the error (the Core helper's second parameter is `firstPayment`). Owned rows already `continue` earlier (`source is null`), so they're never checked.
- The message, in one statement so the i18n test (`tools/i18n/i18n.test.mjs`, which scans `errors[...] = $"..."` in `AnnuityRequest.cs` for a `server.*` template) checks it: `errors[$"annuities[{i}].cola"] = $"A COLA annuity bought with Tax Deferred money can't start paying before 59½: payments before 59½ must stay equal. Untick the COLA, pay with after-tax money, or have it start paying on or after {Annuity.FiftyNineAndAHalf(born).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}.";` The same English as the page's message (spec, User Story 2), so the two never read differently; the date stays `yyyy-MM-dd` (the Spanish page shows it as sent).
- Callers: `RunRequest.Validate` is the only one. `SocialSecurityRequest` inherits `RunRequest`, and `/api/run`, `/api/run/optimize` and `/api/run/optimize-social-security` all call `request.Validate()` first, so all three refuse it. `OptimalRequest` takes no annuities.
- Check the order of 400 vs 403 (`FreeTier.LockedAnnuity`): validation runs first, so a Free visitor's request with an annuity is still a 403 only after passing validation; no change.

### 4. The page (Scenario runner, `app.js`, `index.html`)

- `fiftyNineAndAHalf(birthdateIso)`: `addMonths(addYears(b, 59), 6)` with month-end clamping, in that order, matching `DateOnly.AddYears(59).AddMonths(6)` (add a small `addMonths` helper beside `addYears`, which already clamps February 29; there is none today). The order matters for a February 29 birthday: 1968-02-29 gives 2027-02-28 then 2027-08-28 on both sides.
- Custom validity alone isn't enough: the browser shows it only as a passing bubble when Run is pressed, but the spec wants the message on the row as soon as the combination exists (User Story 2, scenario 6: a birthdate change makes it appear without touching the row). So add `<p class="annuity-cola-rule subgroup-hint" aria-live="polite" hidden></p>` to `#annuity-row-template` in `index.html`, right after the COLA `label` (like the script-filled `.annuity-arrival-date` hint; no `data-i18n`, since the script sets its text).
- `updateColaRule(row)`: the rule fails when the row is planned with Tax Deferred money (`paidWith(row) === 'taxDeferred'`, or `arrivalSource(row) >= 0` and `Inputs.readMoneyArrivals(form)[arrival]?.kind === 'taxDeferred'`, as `updateAnnuityRow` already works out for `.annuity-tax-source`), the COLA box is ticked and not disabled, the birthdate is a full ISO date, and the first payment - `purchaseDateOf(row)` for a SPIA, the row's Payments start date for a DIA - is before `fiftyNineAndAHalf(birthdate)`. Failing: `cola.setCustomValidity(message)` and the hint shows `message`, where `message = t('runner.annuity.colaBefore59', { date: formatAsOf(fiftyNineAndAHalf(birthdate)) })` (`formatAsOf` gives "Jan 7, 2029"); otherwise `setCustomValidity('')` and the hint hides. A locked COLA box (Free) is disabled, so it's never checked, and a Free page holds no rows anyway.
- When it runs:
  - at the end of `updateAnnuityRow(row)`, which already runs on Paid with, type and purchase-date changes, from `fillAnnuityRow` (hand-off, shared link) after the COLA is set, and through `syncPaidWithOptions` on `arrivals:change` (money-arriving rows added, removed, or their amount, years or kind changed) and on `i18n:change` (so the message follows the language);
  - when the COLA box or a DIA's start date changes: add `annuityCola` and `annuityStartDate` to the `#annuity-rows` change delegate in `initAnnuity` (beside `annuityType`/`annuityPaidWith`), or give the box its own listener. Not inside `initAnnuityCola`'s handler after its early return (`if (cola.checked === (cola.dataset.priced === 'true')) return;`), which skips some changes;
  - for every row when the birthdate changes: add `'birthdate'` to the existing `for (const name of ['retirementDate', 'years'])` loop in `initAnnuity` that calls `updateAnnuityRow` on each row. Gordon's `setBirthdate` dispatches `change`, so it's covered; the hand-off and shared link set the birthdate before they add the rows.
- On Run: native validation stops the submit, `Inputs.initTabs`' capture-phase `invalid` handler opens the Annuity tab and `initCollapsibleInputs` opens the inputs, and the browser's bubble points at the COLA box (a checkbox inside a `label` shows it). The form has no `novalidate` and no custom error list for page-side checks; `errorList` only renders server 400s. Optimize (`form.reportValidity()`) and Optimize Social Security (`form.reportValidity()` too) are blocked the same way. A hand-off or shared link that holds the combination calls `form.requestSubmit()`, which stops the same way; its note stays (it says the scenario runs, which it then doesn't until fixed: acceptable for an edge case).
- The server's message: add a `server.annuityColaBefore59` template with the server's exact English and a `{date}` placeholder, so `I18n.translateServerMessage` translates it. The field label needs nothing new: `field.annuities.cola` ("COLA") and `field.row.annuities` already exist, so `I18n.fieldName('annuities[0].cola')` reads "Annuity 1, COLA".

### 5. Tests

- **Core** (`MonteCarloSimulation.Core.Tests`): `FiftyNineAndAHalf` for an ordinary date (1969-07-07 → 2029-01-07), month-end clamping (1967-08-31 → 2027-02-28; 1968-08-31 → 2028-02-29), a February 29 birthday (1968-02-29 → 2027-08-28), and `ColaAllowedFromTaxDeferred` on the day before (false) and the day itself (true).
- **Optimizer** (`OptimizerTests.cs`; its `Template` is born 1966-01-01 and retires 2026-01-01 at 60, so set `Birthdate` to make a household younger than 59½):
  - `Candidates` for a household under 59½ on the plan start date with `ConsiderCola` and `ConsiderAfterTax`: no candidate with `Funding == TaxDeferred && Cola`; Tax Deferred level, after-tax level and after-tax COLA present. At 59½ exactly on the plan start date: Tax Deferred COLA present.
  - `ArrivalOpportunities`/`ArrivalCandidates`: a Tax Deferred row whose purchase date is before 59½ → `ColaAllowed` false and only level candidates; one on or after → COLA too; an after-tax row before 59½ → COLA too.
  - `TotalSteps` equals the number of `StepDone` calls for a household under 59½ with both a Tax Deferred arrival before 59½ and Brokerage enough for after-tax sizes (listener count test, like `EachArrivalAddsAScreenAndTwoFinalists_OrOneWithoutTheCola_AndTheListenerHearsEveryStep`), and equals 9 + 1 + 3 × 9 + 1 + 9 there.
  - No existing Optimizer test pins the Optimal page's default household: every one uses the 1966 template (60 at its plan start), so their counts (`9 + 1 + 4 * 9`, the 65 in the arrival test) and results stay as they are.
- **Web** (`RunEndpointTests.cs`, `PlusAppFactory`; its `DefaultRequest` is born 1969-07-07 and starts 2027-01-01, so the 59½ date is 2029-01-07): a planned Tax Deferred SPIA with the COLA bought 2029-01-06 → 400 with `annuities[0].cola`; bought 2029-01-07 → 200; Brokerage-paid COLA bought 2027-01-01 → 200; an owned tax-deferred COLA → 200; a Tax Deferred money-arriving row (`Years = 0`, so it buys 2028-01-01) paying for a COLA → 400 on `annuities[0].cola`, and with `Years = 2` (2030-01-01) → 200; an after-tax arrival in year 0 with the COLA → 200; a Tax Deferred COLA DIA bought 2028-01-01 starting 2029-01-07 or later → 200, starting 2029-01-06 or earlier → 400; the bad row with a birthdate in the far future (9990-01-01) → 400 on `birthdate`, not a 500; `/api/run/optimize` with the bad row → 400 (in `RunOptimizeEndpointTests.cs`).
- **Existing Web tests that change** (the default households there are 57½ on their plan start, and today weigh a Tax Deferred COLA kind):
  - `OptimalEndpointTests.ValidRequest_StreamsStartProgressTheResultAndDone_MatchingTheOptimizer`: `Assert.Equal(9 + 1 + 4 * 9 + 1 + 2 * 9, total)` becomes `9 + 1 + 3 * 9 + 1 + 2 * 9` (56), and its comment says the Tax Deferred COLA kind isn't weighed before 59½. The rest compares with `SpendingOptimizer.Optimize` and follows by itself.
  - `TierAccessTests.AFreeVisitorsOptimizer_Streams_ATeaser_From167Markets_AndSocialSecurityAt67AloneWithSsaRules`: `ClaimingAges.Count * 5 + 1` becomes `* 4 + 1` (37). It also asserts `Assert.NotNull(expectedTeaser.AnnuityGainMonthly)`: check from the run that the best purchase without the Tax Deferred COLA still adds $100 a month or more; if not, change that assertion and say why.
  - `TierAccessTests.APlusVisitorsOptimizer_SaysWhatItDecidedAboutBuyingAnAnnuity`: `amountsConsidered` is `10 + 2 * AfterTaxAmounts(...).Count`, no longer `20 + 2 * ...`, and `Assert.True(... > 20)` fails (about 10 + 2 × 4 = 18): make it `> 10`, and update the comment ("each level and with the COLA").
  - Self-consistent tests that need no change: `RunOptimizeEndpointTests` (compare with `TotalSteps`/`Optimize`; their arrival is after-tax), `TierAccessTests.MoneyArriving_...` and `AFreeVisitorsOptimizer_WithAJob_...`, `OptimalEndpointTests.EachArrival_IsPricedAtTodaysRate_...`.
- **Node tests**: none pin the Optimizer's purchase (Gordon's tests use fake hand-offs; the scenario-link tests encode rows without validating them). They run unchanged.
- **i18n**: `node tools/i18n/review-sheet.mjs`; the i18n test passes (including its check that every server message in `AnnuityRequest.cs` has a `server.*` template).

### 6. Docs

- CLAUDE.md, the Optimizer's **Annuity purchase** paragraph: the candidates (no Tax Deferred COLA when the purchase date is before 59½, section 72(t), `Annuity.ColaAllowedFromTaxDeferred`; an arrival stage weighs a Tax Deferred row's COLA only from 59½); the step counts, which describe the default household and so change: "this stage is 46 steps on the Optimal page" (now 37: 46 for a household 59½ or older), "the Optimal page's defaults, with $1M arriving in year 10, take 65" (now 56), and **Results stream**'s "9 without purchases, 46 with, plus 19 per money-arriving row" (up to 46; plus 1 + 9 × 2, or 1 + 9 for a Tax Deferred row before 59½); the run-time sentence's "it buys a $1M COLA SPIA with Tax Deferred money, $8,893/mo against $8,604 for the best level one" (the new default from a Release run, durations re-measured, not guessed). Also the Scenario runner's Annuity tab paragraph (the refusal: `updateColaRule`, the `.annuity-cola-rule` hint, `runner.annuity.colaBefore59`) and the cash-flow **Annuities** paragraph (`AnnuityRequest.Validate` checks it, keyed `annuities[i].cola`).
- README: it does describe this, so update both places: the Annuity paragraph (around line 43: a planned annuity paid with Tax Deferred money can't have the COLA before 59½ on its purchase date) and the Optimizer paragraph (around line 52: "each size both level and with the 2% COLA" gets the 59½ exception for Tax Deferred money).

## Complexity Tracking

None.

## Review notes (2026-12-18)

A review against the code before implementation changed these:

- **`ArrivalOpportunity.ColaAllowed` is defaulted to `true`.** Five tests construct the record positionally; a required parameter would break their build. Their template is 60 at its plan start, so the default is also their right value.
- **Step counts, made concrete.** Confirmed that `FinalistCount`/`BuyOnRetireOn` follow the candidates' kinds by themselves and that `ArrivalSteps` must count `Cola` kinds (today it would over-count a Tax Deferred arrival before 59½). Added the default household's new figures (Retire On stage 46 → 37, defaults 65 → 56) and that the Free teaser and the cap path follow.
- **Tests that will break, named.** The plan said Optimizer tests pin the default result; none do (they all use a household of 60). Three Web tests do change: `OptimalEndpointTests.ValidRequest_StreamsStartProgressTheResultAndDone_MatchingTheOptimizer` (65 → 56), `TierAccessTests.AFreeVisitorsOptimizer_Streams_ATeaser_From167Markets_AndSocialSecurityAt67AloneWithSsaRules` (46 → 37, and its gain-not-null check to confirm) and `TierAccessTests.APlusVisitorsOptimizer_SaysWhatItDecidedAboutBuyingAnAnnuity` (`20 + 2n` → `10 + 2n`; its `> 20` fails).
- **The server check's birthdate is nullable.** `RunRequest.Validate` reports a bad birthdate and keeps going; `FiftyNineAndAHalf` on a far-future birthdate throws, which would be a 500. It now passes the birthdate only when `retirementValid`, with a test.
- **The real signature and placement** of `AnnuityRequest.Validate`, the arrival's `ParsedKind`, the only caller (`RunRequest.Validate`, shared by all three runner endpoints), and the message written so the i18n test's server-message scan checks it, in the same English as the page's message, with an invariant-culture date.
- **The page shows a visible hint on the row**, not only custom validity: the browser shows custom validity only as a bubble when Run is pressed, but spec scenario 6 wants the message to appear when the birthdate changes. Added the `.annuity-cola-rule` hint to the row template.
- **Where the page recomputes the rule:** the COLA change goes through the rows' change delegate, not after `initAnnuityCola`'s early return; the birthdate joins the existing `['retirementDate', 'years']` loop; `arrivals:change` and `i18n:change` already reach `updateAnnuityRow`.
- **`field.annuities.cola` already exists**, so no field-name key is needed; `formatAsOf` shows "Jan 7, 2029" (quickstart fixed).
- **README does describe the purchase rules** (the Annuity and Optimizer paragraphs), so it's updated, not "only if"; CLAUDE.md's step counts (46, 65) change with the default household.
- **Dependencies:** the Web tests whose counts change depend on the Optimizer change, so US2's T014 runs after US1.

Decided by the owner (2026-12-18), after this review had left it open: a planned DIA is judged by its **first payment date**, not its purchase date, since a DIA bought before 59½ whose payments start on or after it pays nothing before 59½. The server, the page and the tests follow it (a DIA bought 2028-01-01 starting 2029-07-01 is allowed, starting 2029-01-06 refused); the Optimizer buys only SPIAs, which pay from their purchase date, so it's unaffected.
