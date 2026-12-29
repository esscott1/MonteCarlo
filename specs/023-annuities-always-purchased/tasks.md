# Tasks: Annuities are always bought from the user's money

**Input**: Design documents from `specs/023-annuities-always-purchased/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Required. SC-004 and constitution principle III ask for tests that pin the new behaviour.

**Organization**: Making `Annuity.Purchase` required changes types that the Optimizer and the server compile against. So Core, the Optimizer's model and the server's request rules are one foundational phase that keeps the solution building. The user stories are then mostly the pages, plus the tests that prove each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on unfinished tasks)
- **[Story]**: US1-US4 from spec.md

---

## Phase 1: Setup (baselines)

**Purpose**: Record today's numbers before anything changes, so the bit-identical and before/after claims can be checked.

- [X] T001 In a temporary checkout of `master` at 2a7afcc (in the scratchpad, never committed), write a temporary test in its `MonteCarloSimulation.Core.Tests`, which can reach the engine's internal seeded overload. It saves the full JSON of seeded `MonteCarloEngine.Run(parameters, new Random(seed))` outputs for three scenarios: no annuity; one Tax Deferred planned purchase (SPIA, $300,000, purchase date the plan start); one money-arrival scenario. Save them to the scratchpad for T012.
- [X] T002 [P] Record `master`'s Optimal page default result: POST `/api/optimal` with the page's default request as a Plus visitor (the `result` event: the purchase, arrival purchases and 82.5% spends). Also record its run time: Release build, local web app, fastest of 12. Save both to the scratchpad for T040.

---

## Phase 2: Foundational (blocks every story)

**Purpose**: Every annuity in the engine is a purchase; After-tax means Brokerage, then Roth; the Optimizer buys at the plan start as a planned purchase; the server accepts only the two kinds of money.

### Core

- [X] T003 In `MonteCarloSimulation.Core/PlannedPurchase.cs`, change `PurchaseSource` to `{ TaxDeferred, AfterTax }`. Rewrite the comments: After-tax pays "from Brokerage first, then Roth".
- [X] T004 In `MonteCarloSimulation.Core/Annuity.cs`, make `Purchase` a `required PlannedPurchase` (non-nullable). Rewrite the class comment: every annuity is bought on its purchase date, with Tax Deferred money (`Basis` 0) or after-tax money (`Basis` = price).
- [X] T005 Change `PurchaseYear.Buy` in `MonteCarloSimulation.Core/PurchaseYear.cs` for `AfterTax` (research R1):
  - Brokerage pays first, up to `accounts.Brokerage * (1 - TopGainsRate * gainFraction)`.
  - Eligible Roth (`accounts.EligibleRoth(ageEligible)`) pays the rest.
  - `share = (fromBrokerage + fromRoth) / needed`, clamped 0-1.
  - Gains come from the Brokerage part only.
  - Record the Roth part in a new `FromRoth` field on the struct. `TaxDeferred` is unchanged.
- [X] T006 Change `MonteCarloSimulation.Core/RetirementTimeline.cs` (research R2):
  - Remove the owned branch in `Build`: with any annuity, `Planned` is set and every annuity goes into `PlannedYear.Income`.
  - Remove `RetirementYear`'s `AnnuityPayments`, `AnnuityIncome`, `AnnuityTaxable` and `AnnuityIncomeEach`, and update the comments.
- [X] T007 Change `MonteCarloSimulation.Core/RunSimulator.cs`:
  - Allocate `shares` whenever `parameters.Annuities.Count > 0`.
  - Compute annuity income from `Planned.Income × shares` only.
  - Build `Purchases.For` from `Planned` alone.
  - Report `AnnuityPurchaseFromRoth`.
  - Keep the year allocation-free.
- [X] T008 [P] In `MonteCarloSimulation.Core/RunYearDetail.cs`, add `public required double AnnuityPurchaseFromRoth { get; init; }`, commented: "the part of this year's After-tax purchases Roth paid; not a withdrawal".
- [X] T009 In `MonteCarloSimulation.Core.Tests/AnnuityTests.cs`, `CashFlowTests.cs`, `ComponentTests.cs`, `LeanRunTests.cs` and `PlannedPurchaseTests.cs`, rewrite every `new Annuity` without a `Purchase` as a purchase:
  - a Tax Deferred or After-tax `PlannedPurchase` dated the retirement date, or the case's own date;
  - with the price added to the paying balance where the test needs the same money left afterwards.
  Update pinned values only where the purchase's timing changes them, and say why in each test's comment. Replace `PurchaseSource.Brokerage`/`Roth` with `AfterTax`.
- [X] T010 [P] In `MonteCarloSimulation.Core.Tests/PlannedPurchaseTests.cs`, add tests:
  - (a) an After-tax purchase Brokerage covers takes it all from Brokerage, the same as before the change;
  - (b) Brokerage short → Roth pays the rest, `AnnuityPurchaseFromRoth` equals it, and only the Brokerage part's gains are taxed;
  - (c) before 59½, Roth pays only from its basis;
  - (d) both short → the share bought equals (Brokerage room + eligible Roth) ÷ needed, and payments scale by it.
- [X] T011 [P] Check that `LeanRunTests` (`MonteCarloSimulation.Core.Tests/LeanRunTests.cs`) has an After-tax purchase case where Roth pays part, with lean and full runs agreeing exactly.
- [X] T012 Compare the baselines from T001 against the new build: the no-annuity and Tax Deferred-purchase scenarios must be byte-identical. Run the StrategyLab tests (`EngineFingerprint`) and confirm they pass without changes.

### Optimizer

- [X] T013 Change `AnnuityPurchase.Apply` in `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs` (research R3):
  - The balances are unchanged.
  - It adds `new Annuity { MonthlyPayment, FirstPayment = template.RetirementDate, Basis = funding == AfterTax ? amount : 0, AnnualIncrease, Purchase = new PlannedPurchase(template.RetirementDate, funding == TaxDeferred ? PurchaseSource.TaxDeferred : PurchaseSource.AfterTax, amount) }`.
  - Remove `Source` and its up-front sale-tax estimate.
  - Rewrite the class comment.
- [X] T014 Make three more changes in `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs`:
  - `ApplyArrival` maps after-tax money to `PurchaseSource.AfterTax`.
  - `AfterTaxAmounts` capacity = `Brokerage × (1 − 0.20 × gainFraction) + Roth basis + (Roth gains when year 0 is AgeEligible)`, from `SetAside(...).Free` (R4).
  - `SetAside` handles `AfterTax`: after-tax arrivals on or before its date, then Brokerage (basis and gain in proportion), then Roth (basis first before 59½ on the purchase date, gains first after) (R5).
- [X] T015 In `MonteCarloSimulation.Optimizer/OptimizationModels.cs`, remove `AnnuitySource`. Replace `AnnuityPurchaseDecision.Source` with `AnnuityFunding Funding`, and update the comments (contracts/optimizer-decision.md).
- [X] T016 In `MonteCarloSimulation.Optimizer/SpendingOptimizer.cs`:
  - `BuyOnRetireOn` and `BuyWithArrival` fill `Funding` instead of `Source`.
  - `WithoutPlanned` returns the template with no annuities.
  - Update the comments that mention owned annuities.
  In `MonteCarloSimulation.Optimizer/SocialSecurityOptimizer.cs`, update its comment.
- [X] T017 Update `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`:
  - Rewrite the owned-annuity templates as purchases.
  - Replace `Source` assertions with `Funding`.
  - Change tests that asserted lowered balances after `Apply` to assert unchanged balances plus a planned purchase on the Retire On date with the right `PurchaseSource` and `Basis`.
  - Add an `AfterTaxAmounts` capacity test (Brokerage room + Roth) and a `SetAside` After-tax test (Brokerage then Roth).

### Web server

- [X] T018 Change `MonteCarloSimulation.Web/AnnuityRequest.cs` (contracts/run-request-annuity.md):
  - `ParsedPaidWith` accepts only `taxdeferred` and `afterTax` (case-insensitive). Missing and every other value are invalid, with the message "Must be Tax Deferred or After-tax."
  - Remove the `TaxDeferred` property, `EarliestDiaStart` and the owned branches of `ToAnnuity` and `Validate`.
  - Every row needs `investment > 0` and a `purchaseDate` from the plan start to before the plan ends.
  - The DIA start rule is the planned one.
  - The COLA-before-59½ rule applies to every Tax Deferred row.
  Update `MonteCarloSimulation.Web/RunRequest.cs`'s comments.
- [X] T019 Change `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`: `server.annuityPaidWith` becomes "Must be Tax Deferred or After-tax." (with its Spanish), and remove the server template for the owned DIA rule if one exists.
- [X] T020 Update the annuity requests in `MonteCarloSimulation.Web.Tests/RunEndpointTests.cs`, `RunOptimizeEndpointTests.cs` and `TierAccessTests.cs` to send `paidWith` (`taxDeferred`/`afterTax`) and `purchaseDate`. Change assertions that relied on owned annuities or on `purchase.source`.

**Checkpoint**: `dotnet build MonteCarlo.sln` and `dotnet test MonteCarlo.sln` pass.

---

## Phase 3: User Story 1 - Every annuity on the Scenario runner is a purchase (P1) 🎯 MVP

**Goal**: The runner's Paid with offers Tax Deferred and After-tax only, every row has a purchase date, and the server refuses anything else.

**Independent Test**: Add an annuity on the runner, run, and see the purchase in the year table. POST an owned/brokerage/roth/missing `paidWith` and get a 400.

### Tests for User Story 1

- [X] T021 [P] [US1] Add `/api/run` tests in `MonteCarloSimulation.Web.Tests/RunEndpointTests.cs`:
  - `paidWith` missing, `owned`, `brokerage`, `roth` and `arrival1` → 400 keyed `annuities[0].paidWith`;
  - `afterTax` without `purchaseDate` → 400 keyed `annuities[0].purchaseDate`;
  - an `afterTax` row runs, and its echoed `purchase.source` is `AfterTax`;
  - a Tax Deferred COLA SPIA bought before 59½ → 400 on `annuities[0].cola`.
- [X] T022 [P] [US1] Update `MonteCarloSimulation.Web.Tests/PagesTests.cs`:
  - `index.html`'s `annuityPaidWith` select has exactly the options `taxDeferred` (selected) and `afterTax`;
  - there is no `.annuity-tax-owned` element;
  - the annuity heading no longer says "own".
- [X] T023 [P] [US1] Update `tools/date-fields/date-fields.test.mjs`: there is no `owned` fact, and an annuity DIA's range is the planned one.

### Implementation for User Story 1

- [X] T024 [US1] Change `MonteCarloSimulation.Web/wwwroot/index.html`:
  - The Paid with select offers `taxDeferred` (selected, "Tax Deferred") and `afterTax` ("After-tax"), with its title explaining "After-tax money comes from Brokerage first, then Roth".
  - Remove the `.annuity-tax-owned` label and checkbox.
  - The `p.annuity-owned` line reads "Annuities you plan to buy", with its footnote reworded: each is bought on its purchase date; Tax Deferred money buys it in a tax-deferred account; after-tax money comes from Brokerage, then Roth, and its price comes back tax-free.
  - Update the `data-i18n` keys.
- [X] T025 [US1] Change `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `paidWith` defaults to `taxDeferred`.
  - Remove `owned` from `purchaseDateOf`, `annuityDateFacts`, `updateAnnuityRow` (the purchase date always shows; the tax box follows the money), `updateColaRule`, `fillAnnuityRow` (an unknown or missing `paidWith` becomes `taxDeferred`, a missing `purchaseDate` the plan start) and `annuityRequest` (always sends `paidWith` and `purchaseDate`; no `taxDeferred`).
  - The SPIA rate uses the purchase date's age.
- [X] T026 [US1] Change the results text in `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `annuityLine` describes every annuity as bought, with Tax Deferred or after-tax money, on its date (new `runner.annuityLine*` wording).
  - The year table's purchase note names "Tax Deferred" or "after-tax money" and, when `annuityPurchaseFromRoth > 0`, how much Roth paid (`runner.purchase.*` keys).
  - Remove the Brokerage/Roth source names that no longer apply.
- [X] T027 [P] [US1] In `MonteCarloSimulation.Web/wwwroot/date-fields.js`, remove the owned DIA range (`facts.owned`) and update the comments.
- [X] T028 [US1] Add and change the keys used by T024-T026 in `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`, and remove keys nothing uses any more (`runner.annuity.paidWith.owned`, the brokerage/roth options, `runner.annuityLine.numbered`'s owned wording, the owned footnote).

**Checkpoint**: US1's tests pass. In a browser (Plus code), a new row shows Tax Deferred / After-tax and the plan start date, and runs.

---

## Phase 4: User Story 2 - The Optimizer's plan-start annuity arrives as a purchase (P1)

**Goal**: Run in Scenario runner and the runner's Optimize keep the balances and add the plan-start annuity as a planned purchase.

**Independent Test**: Optimal defaults → Run in Scenario runner. The runner's balances equal the Optimal page's, and Annuity 1 is Tax Deferred on the plan start date.

### Tests for User Story 2

- [X] T029 [P] [US2] Update `tools/handoff-annuities/handoff-annuities.test.mjs` for `funding`/`paidWith` `taxDeferred`/`afterTax` (no `brokerage`/`roth` account names), and add a case where a replaced row was a former "owned"-style Tax Deferred row.
- [X] T030 [P] [US2] Update `tools/gordon/gordon-script.test.mjs`: Optimize's report names an annuity bought "on <plan start date>" with Tax Deferred or after-tax money, and the example's report no longer says the balances shrank.
- [X] T031 [P] [US2] In `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`:
  - assert that the streamed `result` for a household that buys at the plan start carries `purchase.funding` and no `purchase.source`;
  - add the replace check now covering every annuity (spec Edge Cases): a Tax Deferred row on the plan start date with ample money is kept (not in `replacedPurchases`), and a row whose money can't buy it in full in most markets is replaced.

### Implementation for User Story 2

- [X] T032 [US2] In `MonteCarloSimulation.Web/wwwroot/optimal.js`, the hand-off's `annuities[0]` sends `paidWith` (from `purchase.funding`: `taxDeferred`/`afterTax`) and `purchaseDate` (the request's `retirementDate`). Drop `taxDeferred` and `saleTax`; arrival purchases send `paidWith` from `funding` (contracts/handoff-and-links.md).
- [X] T033 [US2] In `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `applySimulatorHandoff` and the runner's Optimize fill (around `Inputs.purchaseTaken`) no longer lower any balance field.
  - `addHandoffAnnuities` passes `paidWith`/`purchaseDate` through.
  - `arrivalHandoffAnnuities` reads `purchase.funding`.
  - The hand-off note names the plan-start purchase's money and date (`runner.handoff.*`) and drops the sale-tax sentence (`runner.handoff.saleTax`).
- [X] T034 [P] [US2] In `MonteCarloSimulation.Web/wwwroot/handoff-annuities.js`, update account handling to `taxDeferred`/`afterTax`, with comments.
- [X] T035 [P] [US2] In `MonteCarloSimulation.Web/wwwroot/gordon-script.js`:
  - `gordon.optimized.annuity`/`annuityAfterTax`/`arrivalAnnuity` name the money and date (`afterTax` → "after-tax money").
  - Remove the "paid from the balances, so the form shows less" handling in the example's report.
- [X] T036 [US2] Change the hand-off and Gordon keys used by T033-T035 in `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`, and remove `runner.handoff.saleTax` if unused.

**Checkpoint**: US2's tests pass. The browser check in quickstart.md steps 4-5 holds.

---

## Phase 5: User Story 3 - The Optimal page shows the purchase without lowering the balances (P2)

**Goal**: The Optimal page's balance fields stay as entered, and the Annuity tab names the money and date.

**Independent Test**: Optimal defaults. Tax Deferred shows its entered amount with no note, and the Annuity tab says Tax Deferred and the plan start date.

### Tests for User Story 3

- [X] T037 [P] [US3] Update `MonteCarloSimulation.Web.Tests/PagesTests.cs` for `optimal.html`:
  - no `#td-purchase-note`, `#brokerage-purchase-note` or `#roth-purchase-note`;
  - the Annuity tab has the Paid with and purchase date display fields (read-only `.display-only`);
  - `#annuity-remove` is still there.

### Implementation for User Story 3

- [X] T038 [US3] Change `MonteCarloSimulation.Web/wwwroot/optimal.html` and `optimal.js`:
  - Remove the three balance notes, `SOURCE_FIELDS`, the balance changes in `applyPurchase`, and `bought`/`taken`'s add-back in `readRequest`.
  - `applyPurchase` fills the Annuity tab's Paid with ("Tax Deferred" / "After-tax") and purchase date (the plan start date) display fields.
  - `removePurchase` clears the tab only.
  Then in `MonteCarloSimulation.Web/wwwroot/inputs.js`, remove `purchaseTaken`/`PURCHASE_FIELDS`, which are no longer used.
- [X] T039 [US3] Change the Optimal page's keys in `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json` (add the tab's Paid with and date labels; remove the balance-note keys and `optimal.annuity.removed`'s mention of balances).

**Checkpoint**: US3's tests pass. Quickstart step 4's first half holds.

---

## Phase 6: User Story 4 - The Optimizer and the runner agree (P2)

**Goal**: A plan the Optimizer chose runs in the engine exactly as the Optimizer measured it.

**Independent Test**: The new Optimizer test below.

- [X] T040 [US4] In `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`, add `PlanStartPurchase_EngineRunOfChosenPlan_MatchesOptimizerSurvivors` (SC-003):
  - For the Optimal defaults with purchase options (it buys at the plan start), take the winning plan's template (the planned purchase included), its recommended claiming age, order, conversion line and midpoint spend.
  - Run every one of the search's paths through `PathSimulator.RunViaEngine`.
  - Assert the survivors equal `VerifiedSurvivalRate × paths` exactly.
  Add a second case with an after-tax purchase (a household with $200k Tax Deferred and $1M Brokerage).
- [X] T041 [US4] Compare the new Optimal default result with the T002 baseline. Record the new decision (amounts, payments, the 82.5% spend without and with each purchase) and the run time (Release, local web app, Plus visitor, fastest of 12 alternated with `master`) for CLAUDE.md and the gate 4 report.

**Checkpoint**: The whole .NET suite passes.

---

## Phase 7: Shared links, polish and records

- [X] T042 [P] In `MonteCarloSimulation.Web/wwwroot/scenario-link.js`:
  - `PAID_WITH` becomes `{ taxDeferred: 't', afterTax: 'a' }`; decoding reads `b`/`r` as `afterTax` and drops an annuity coded `o` or `1`-`3`.
  - Versions 1-3 drop any annuity that would be Already owned, and `encode` always writes `purchaseDate`.
  - Update the comments (contracts/handoff-and-links.md).
- [X] T043 [P] Update `tools/scenario-link/scenario-link.test.mjs`: the pinned links keep decoding, with owned annuities now dropped and `b`/`r` read as After-tax. Add an After-tax round trip.
- [X] T044 Run `node tools/i18n/review-sheet.mjs` (from Git Bash) and `node --test tools/i18n/i18n.test.mjs`. Check that every new key has Spanish.
- [X] T045 [P] In `README.md`, rewrite the Annuity tab and Optimizer paragraphs: every annuity is bought with Tax Deferred or after-tax money (Brokerage, then Roth) on its date; the Optimizer's plan-start purchase is a planned purchase; Run in Scenario runner keeps the balances.
- [X] T046 Update `CLAUDE.md`:
  - every mention of already owned annuities;
  - `PurchaseSource`; the After-tax rule;
  - `AnnuityPurchase.Apply`/`Source`/`AfterTaxAmounts`/`SetAside`;
  - the decision's `Funding`;
  - `AnnuityRequest`; the runner's Annuity tab;
  - the Optimal page's `applyPurchase`/notes/`bought`/`taken`/Remove;
  - the hand-off;
  - Gordon;
  - shared-link letters;
  - the engine's annuity paragraph (no owned path);
  - `RunYearDetail.AnnuityPurchaseFromRoth`.
  Replace the Optimal default figures and run times with T041's.
- [X] T047 Run `dotnet test MonteCarlo.sln` and, from Git Bash, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. All must pass.
- [X] T048 Do the browser check in `specs/023-annuities-always-purchased/quickstart.md` (steps 1-7, English and Spanish), using the `run` skill or `dotnet run --project MonteCarloSimulation.Web`. Check SC-002 there: after Run in Scenario runner, every runner balance field equals the Optimal page's to the cent.

---

## Dependencies and execution order

- **Phase 1** first (baselines come from `master`'s code).
- **Phase 2** blocks everything: T003-T008 in order (T008 [P] alongside), then T009-T011, T012. T013-T016 need T003-T004. T017 needs T013-T016. T018-T020 need T003-T004.
- **US1 (Phase 3)** needs Phase 2.
- **US2 (Phase 4)** needs Phase 2. It shares `app.js` and the i18n files with US1, so do it after US1 (sequential edits to the same files).
- **US3 (Phase 5)** needs Phase 2 (`funding` in the decision). It touches `optimal.*` and `inputs.js` (after T033 stops using `purchaseTaken`).
- **US4 (Phase 6)** needs Phase 2 (T013) and can run alongside US1-US3. T041 needs everything in the Optimizer settled.
- **Phase 7** last; T046 needs T041.

## Parallel examples

- Phase 2: T008 alongside T005-T007. T010 and T011 alongside each other once T009 is done.
- US1: T021, T022 and T023 together, then T027 alongside T024-T026.
- US2: T029, T030 and T031 together; T034 and T035 alongside T033.
- Phase 7: T042, T043 and T045 together.

## Implementation strategy

- **MVP**: Phases 1-3. The engine, Optimizer and server already work with purchases only, and the runner offers only the two kinds of money. The Optimal page's hand-off would still be wrong until US2, so the MVP isn't shipped alone: all phases go in one PR.
- Commit in logical steps: Core, Optimizer, server, runner page, hand-offs and Gordon, Optimal page, links, docs. Each commit message starts `#159`.
