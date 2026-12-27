# Feature Specification: Every annuity is a funded, dated purchase, and Optimize never spends its money twice

**Issue**: #151 (https://github.com/esscott1/MonteCarlo/issues/151)

**Feature Branch**: `feature/151-optimize-planned-purchase`

**Created**: 2026-12-27 (rewritten the same day after the owner changed the scope)

**Status**: Approved by the owner (gate 2, 2026-12-27)

**Input**: The owner's request (2026-12-27), filed as bug #151 and approved by them directly.
- **The bug.** On the Scenario runner, a scenario holds an annuity planned to be bought with Tax Deferred money on a date after the plan start (for example 3 years later). Pressing **Optimize** buys a new annuity right away, on the plan start date, with the Tax Deferred balance, and hands the scenario back with what looks like the future annuity already purchased. The same Tax Deferred money is used twice.
- **What the owner wants.** The spec validates this scenario. Testing is improved so that a test checks this situation and fails on today's code. Then the code is changed so the test passes. **The test MUST be written first and fail before any code change is made to fix it.**
- **The scope change (2026-12-27).** The owner stopped the build of the first design and simplified it: "there should not be an already owned Annuity paid with. let's remove this option from the application. all Annuities need a funding source and a date that the annuity was paid for. this should remove the confusion about how much money is available and when the money is available for the Optimizer". Optimize, in turn, "should consider if the scheduled annuity is actually optimal. if it is not then the optimizer should either remove the scheduled purchase or modify it by date or amount."

## Validation: what happens today

Reproduced on 2026-12-27 against `master` (1fe4c33) with a throwaway test (not committed). It ran the Optimizer on exactly the inputs Optimize (`POST /api/run/optimize`) builds for a Plus visitor from the runner's own defaults, with one more input: a planned SPIA of 400,000 paid with Tax Deferred money, bought on January 1, 2030 (3 years after the plan start of January 1, 2027). The Tax Deferred balance is 1,000,000. Merging PR #150 (the shared date fields) into this branch changed none of the Optimizer or engine code involved.

- **Optimize buys with the whole Tax Deferred balance.** The Tax Deferred sizes it weighs on the plan start date run in 100,000 steps up to 1,000,000, the whole balance, and it bought 1,000,000. The 400,000 the planned purchase will need is not set aside. With a planned Tax Deferred purchase of 800,000 it again bought 1,000,000, and its spend with the purchase was identical to the 400,000 case, because the planned annuity no longer contributed anything.
- **The planned purchase is starved.** Running the plan Optimize hands back (Tax Deferred lowered by the purchase, the planned row kept) on 300 random markets at Optimize's spend, the planned 400,000 purchase was bought in full in **0 of 300** runs: by 2030 Tax Deferred is empty, so the engine buys a 0% share of it. The same scenario without Optimize's purchase, at the visitor's own spend, buys it in full in **300 of 300** runs.
- **The page hands it back as an "Already owned" row.** The annuity Optimize bought on the plan start date comes back as a new row marked Already owned in a tax-deferred account, with Tax Deferred lowered by its price. The planned row stays a planned purchase from Tax Deferred on its date. To the visitor, the scenario now shows an owned annuity bought with the Tax Deferred money, plus a planned annuity that the following run's results say was bought in 0 of its runs. The Tax Deferred money looks spent twice. This matches the owner's report.
- **The after-tax sizes have the same gap.** The after-tax sizes Optimize weighs on the plan start date (Brokerage, then Roth) are measured against the whole balances, ignoring planned Brokerage and Roth purchases. In the reproduction Optimize happened to buy with Tax Deferred money instead, so the gap didn't show. Nothing prevents it.
- **Buying after money arrives has a related gap.** When Optimize weighs buying after a money-arriving row lands, it weighs sizes up to the row's whole amount and doesn't subtract the scenario's own planned purchases from that account (spec 008's deliberate rule, pinned by a test). A scenario purchase dated after Optimize's is starved, like the Tax Deferred case above.
- **Optimize never judges a planned purchase.** It only adds purchases beside the scenario's own annuities. It never asks whether a planned purchase is worth making, at that date or at that price.
- **"Already owned" hides where money comes from.** An owned annuity takes nothing from any balance, so the money that bought it is outside the plan, and the Optimizer's own plan-start purchase is returned the same way. That's the confusion the owner wants removed.

Where in the code (on this branch after merging `master` at 63405f9, PR #150):
- `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs:31-32` (`Amounts`): the Tax Deferred sizes are every step up to `template.InitialTaxableBalance`, the whole balance. Planned purchases (`Annuity.Purchase`) only count toward the three-annuity cap (`Steps`, lines 45-49).
- `AnnuityPurchase.cs:35-43` (`AfterTaxAmounts`): the after-tax sizes are measured against the whole Brokerage and Roth balances.
- `AnnuityPurchase.cs:62-74` (`Candidates`) builds the screen from those two lists. `SpendingOptimizer.cs:83` and `:152` use it, and `:301`/`:313` apply each candidate.
- `AnnuityPurchase.cs:172-203` (`Apply`): a Tax Deferred purchase lowers `InitialTaxableBalance` by its price on the plan start date, ahead of every planned purchase; an after-tax one lowers Brokerage (with an up-front estimate of its sale's tax) and then Roth. Lines 194-201 add it as an annuity without a purchase (owned) after the scenario's annuities.
- `MonteCarloSimulation.Core/PurchaseYear.cs:32-38,54` (`Buy`): on the planned date the engine buys the share the account can pay (`available / needed`, 0 to 1). So the engine never spends a dollar twice, but the planned purchase silently shrinks, here to nothing.
- `AnnuityPurchase.cs:79-81,83-101` (`ArrivalOpportunities`): planned purchases from the same account aren't subtracted, by design. `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs:1021-1033` pins that rule.
- `MonteCarloSimulation.Web/wwwroot/app.js:1998-2019` (in `applyOptimized`, from line 1988) lowers the balances (`Inputs.purchaseTaken`) and adds the plan-start purchase without a `paidWith`. `fillAnnuityRow` (`app.js:469-470`) opens a row without one as Already owned. `optimal.js:626-632` sends the Optimal page's plan-start purchase to the runner the same way.
- Only one test runs Optimize with a planned purchase in the scenario: `RunOptimizeEndpointTests.AScenarioThatOwnsAnAnnuity_StillWeighsBuyingMore_AddedBesideIt`. It checks only how many annuities there are, not where the money comes from.

### Where "Already owned" is used today

Found at `84c0f2a`. Each place changes or goes with this feature (FR-002 to FR-006).

- **Annuity tab markup** (`MonteCarloSimulation.Web/wwwroot/index.html`): `:290` the `p.annuity-owned` line, "Annuities you own or plan to buy" (`runner.annuity.owned`), and its footnote; `:303` the template comment; `:314` the Paid with title ("Already owned, or bought later..."); `:315` the `owned` option, selected by default (`runner.annuity.paidWith.owned`); `:334` the DIA start title ("at least 2 years from today for an annuity you own"); `:339` the `.annuity-tax-owned` checkbox (`annuityTaxDeferred`), shown only for an owned row.
- **Annuity rows** (`app.js`): `:80-81` comments; `:91` `paidWith` defaults to `'owned'`; `:93-96` `purchaseDateOf` (an owned row's date is the plan start); `:101-103` the row facts' `owned` flag; `:107`, `:115` and `:199` `earliestDiaStart` (2 years from today); `:141-148` `updateAnnuityRow`'s `planned = source !== 'owned'`; `:154` the owned tax box; `:163` the owned DIA date note; `:175` the COLA rule ("an annuity already owned is never limited"); `:458-460`, `:469-470` and `:479` `fillAnnuityRow` (a row without `paidWith` opens owned; an owned DIA's passed start date is moved); `:518` the SPIA rate comment; `:1998-2019` Optimize's hand-back.
- **Shared date fields** (`date-fields.js`): `:66` and `:91`, an owned DIA's start bounds (2 years from today).
- **Shared inputs** (`inputs.js:382`).
- **Summary line** (`app.js:1103`, `en.json:203-204`): `runner.annuityLine`/`.numbered`, "An annuity you already own pays...", and their Spanish.
- **Shared links** (`scenario-link.js`): `:35`, `:41` `PAID_WITH` (`owned: 'o'`); `:43-44` `WRITABLE`; `:121`, `:188`; `:197` `mapArrivalPurchase` (a missing money-arriving row maps to owned); `:213-214` a version 1 annuity opens owned.
- **The Optimal page's hand-off** (`optimal.js:620-639`): the plan-start purchase has no `paidWith`, with balances lowered and `saleTax`.
- **Gordon** (`gordon-script.js:564-600`) reads the hand-off's annuities to report Optimize's purchase.
- **Server** (`MonteCarloSimulation.Web/AnnuityRequest.cs`): `:10-17` comments; `:33-37` `ParsedPaidWith` (missing, empty or `owned` means owned); `:44-46` `EarliestDiaStart`; `:49-61` `ToAnnuity`'s owned branch; `:91`, `:105` the message "Must be Already owned, Tax Deferred, Brokerage or Roth." (`server.annuityPaidWith`, `en.json:415`); `:108-113` the owned DIA rule. `RunRequest.cs:28`, `:73` comments. `FreeTier.cs:59-71` (`LockedAnnuity`, feature check only, unchanged).
- **Optimizer** (`AnnuityPurchase.cs:26`, `:30`, `:194-201`; `SocialSecurityOptimizer.cs:5`).
- **Core** (`Annuity.cs:42`, "Null: already owned"; `PlannedPurchase.cs:13`; `RetirementTimeline.cs:59`).
- **Styles** (`styles.css:453-455`, `.annuity-owned`).
- **Tests**: `tools/date-fields/date-fields.test.mjs:90-105` (owned DIA bounds); `tools/scenario-link/scenario-link.test.mjs:50, 55, 185-199, 231-233, 249`; in `MonteCarloSimulation.Web.Tests`, `RunOptimizeEndpointTests` (`AScenarioThatOwnsAnAnnuity_StillWeighsBuyingMore_AddedBesideIt`, `OptimizeSocialSecurity_KeepsAnOwnedAnnuityAsIncome`, `AScenarioWithThreeAnnuities_WeighsNoPurchase`), `RunEndpointTests` and `PagesTests`; Core's `ComponentTests`, `CashFlowTests`, `LeanRunTests` and `PlannedPurchaseTests` build annuities without a purchase.

## Clarifications

### Session 2026-12-27: the first round (answers that still stand)

- Q1: How much of an account counts as already spoken for by a planned purchase? → A (the owner): "price as entered, if there isn't enough money then purchase as much as possible." The planned price as entered is set aside from the account, less any money arriving into that account before the purchase's date. Growth, withdrawals and conversions before the date aren't predicted. When the account can't cover the purchase on its date, it buys as much as the account can pay (a partial share), as the engine does today.
- Q2: Should Optimize's purchases after money arrives also leave the scenario's planned purchases from that account untouched, replacing spec 008's rule? → A (the owner): Yes, whatever their dates.
- Q3 (the parts that still stand): "the optimize should know that a future purchase is planned and should take that into account ... future purchases should never be considered already owned. additionally, the optimizer should never return an annuity as "already owned" if it is a future planned purchase." With Already owned removed from the app, no annuity is ever returned as owned.
- Q4: Must a planned purchase be bought in full in every simulated market? → A (the owner): "no the planned purchase does not have to be purchased in every market." Market losses and the app's Roth conversions before its date can shrink the account; it then buys as much as possible.
- Q5: How is the page's hand-back tested, with no browser tests yet (#145)? → A (accepted by the owner): the hand-back's annuity rows are worked out by a small script with no page access, tested with the Node tests like `run-sort.js`, plus the browser check the constitution requires.
- Gate 3 decisions on the first design (2026-12-27), which the owner's scope change keeps: "don't move DIAs" (a planned DIA's date is never changed, since the app has only SPIA rates to price one) and "leave Gordon out" (Gordon's messages are out of scope).
- Q6-Q10 of the first round (move a planned purchase only to the plan start, never remove it; Optimize's own purchase returned as Already owned; their note) are **superseded** by the session below.

### Session 2026-12-27: the scope change (the owner's answers)

- Q: With "Already owned" removed, how does someone enter an annuity they bought before the plan start date? → A (the owner): "Can't be entered." Every annuity is a purchase from Tax Deferred, Brokerage or Roth, on a date from the plan start to before the plan ends. The balances entered are as of the plan start and include the money each annuity will cost.
- Q: Should Optimize still set aside each planned purchase's price before sizing its own purchases? → A (the owner): "the optimizer should consider if the scheduled annuity is actually optimal. if it is not then the optimizer should either remove the scheduled purchase or modify it by date or amount." Optimize judges every planned purchase (keep, remove, or change its date or amount), and its own new purchases use only money the planned purchases, as judged, don't need.
- Q: How should Optimize's own purchase and its changes to planned purchases come back? → A (the owner): "Planned row, keep moves." Optimize's own new plan-start purchase comes back as a planned row from the account that pays, dated the plan start, with the balances as entered. A changed planned purchase comes back as the same row, updated; a removed one is taken out. Nothing comes back as Already owned.
- Q: Part of #151, or a separate issue? → A (the owner): "Rewrite #151." Same issue, worktree and PR #152, back through the owner's spec approval.

### The owner's accepted answers (O1-O13)

The owner accepted every recommended answer and approved the spec ("accept the recommended answers for O1 to O13, spec approved", 2026-12-27).

- O1: What happens to an old shared link, or a hand-off written before this change, that holds an annuity already owned? → **A (accepted by the owner):** the row is dropped, everything else opens as before, and the hand-off note says so ("This scenario held an annuity already owned, which the app no longer models. It was left out."). The money that bought it was never in the balances, so turning it into a purchase would spend money the visitor doesn't have. Shared links keep version 4's format (no field is added); decoding drops an `o` row, a version 1 annuity, and a purchase from a missing money-arriving row, and `encode` never writes `o`.
- O2: Does Core keep its support for an annuity without a purchase? → **A (accepted by the owner):** keep it inside Core, unreachable from the app: no request, link, hand-off or Optimizer result can produce one. Core's own tests (`ComponentTests`, `CashFlowTests`, `LeanRunTests`, `PlannedPurchaseTests`) use it to pin the payment and tax math without a purchase, and removing it would rewrite those tests without changing any result the app can show. The comments that call it "already owned" are reworded.
- O3: How does the Optimizer measure its own plan-start purchase, now that it comes back as a planned row with the balances as entered? → **A (accepted by the owner):** the same way the engine will run it: as a planned purchase on the plan start date, which the engine buys right after the first year's return and before any withdrawal. So what Optimize measures is exactly what the runner then runs.
  - Tax Deferred: the engine takes the price on the plan start date, which is the same as lowering the balance up front (equal up to floating-point rounding), and it's bought in full in every market, since nothing takes from the account first.
  - Roth: bought in full while the price is within the Roth reachable on that date (only basis before 59½), as Optimize sizes it today.
  - Brokerage: the engine sells, keeps room for its sale's tax at the top gains rate, and pays the actual tax after the year's withdrawals and conversion. That replaces today's up-front estimate (made as if the sale were the year's only income), so the tax is exact but can be higher. The estimate and its notes (`saleTax`, `runner.handoff.saleTax`, the Optimal page's Brokerage note) go. Brokerage sizes stop at what Brokerage can pay with that room kept, so a size Optimize weighs is bought in full on the plan start date.
  - Consequence: the Optimal page's results change slightly when it buys with Tax Deferred money (rounding) and measurably when it buys with Brokerage money. Its results without a purchase are unchanged.
- O4: Today an after-tax purchase can be paid partly by Brokerage and partly by Roth. A planned row has one account. What then? → **A (accepted by the owner):** Optimize weighs Brokerage purchases and Roth purchases as separate candidates, each from one account (Brokerage up to what it can pay with its tax room kept; Roth up to what's reachable on the date). A purchase never takes two rows.
- O5: Which date changes may Optimize weigh for a planned purchase? → **A (accepted by the owner):** for a SPIA, earlier or later: the plan start date and January 1 of each year from the plan's second calendar year through 5 years after the planned date, never after the plan's last model year. A planned DIA's date is never changed (the gate 3 decision). A change that breaks a rule isn't weighed (a Tax Deferred COLA purchase that would start paying before 59½).
- O6: Which amount changes? → **A (accepted by the owner):** 100,000 steps from 100,000 up to the money the account can spare on that date (its balance less what the other planned purchases from it need, plus money arriving into it before the date; for Brokerage, what it can pay with its tax room kept), with the entered price always among them; amount 0 is removing the purchase. A DIA may be resized or removed, never moved. A purchase whose amount alone changes keeps the visitor's rate (its payment scales in proportion); one whose date changes is priced at today's SPIA rate for the age on the new date, with the COLA's first-year factor when it has the COLA, like Optimize's own purchases. The account, type and COLA stay as entered.
- O7: When does a change win, and what breaks a tie? → **A (accepted by the owner):** a change (or removal) replaces the planned purchase only when it strictly raises the spend at the survival range's midpoint (82.5% by default) over keeping it as entered, the test Optimize already uses to keep a purchase. On a tie the planned purchase stays as entered. Among changes, the higher midpoint spend wins, then more after-tax money left, then the smaller change (date before amount).
- O8: The cap of three annuities? → **A (accepted by the owner):** a changed planned purchase is the same annuity and keeps its slot; a removed one frees its slot. Optimize adds purchases of its own only while the plan holds fewer than three annuities in all.
- O9: How do the changes read in the hand-off note and on the Annuity tab? → **A (accepted by the owner):** one sentence per changed or removed purchase, in English and Spanish, beside the existing line that future rates are today's:
  - changed: "Optimize changed Annuity 2, bought with Tax Deferred money: from January 1, 2030 to January 1, 2027, price 400,000 to 300,000. It now pays {payment} a month." (only the parts that changed are named);
  - removed: "Optimize removed Annuity 2 (planned for January 1, 2030 with Tax Deferred money): the plan spends more without it.";
  - Optimize's own: "Optimize added Annuity 3, bought with Tax Deferred money on the plan start date."
  On the Annuity tab a changed row is updated in place, a removed row is gone and the rest renumbered, and Optimize's own row is added after them.
- O10: What do Free visitors see? → **A (accepted by the owner):** nothing changes for them. Free scenarios can't hold annuities (`FreeTier.LockedAnnuity`), so there's nothing to judge, and the teaser's purchase estimate is the plan-start purchase measured as in O3.
- O11: The run-time limit? → **A (accepted by the owner):** a scenario without planned purchases takes the same steps and about the same time as today. With planned purchases, Optimize takes at most 2× its time on the same scenario before the change, measured on the regression scenario through the local web app (Release, as a Plus visitor, the fastest of 12 runs each, alternated). The progress bar's total is still known before the run starts.
- O12: What does a new Annuity row default to, now that Already owned is gone? → **A (accepted by the owner):** Paid with Tax Deferred, purchase date the plan start date, otherwise as today (a SPIA, 400,000, 2,600 a month). A DIA's start defaults to two years after its purchase date, within the planned-DIA rule.
- O13: How does the Optimal page show its own plan-start purchase? → **A (accepted by the owner):** its balances show the amounts as entered, and the Annuity tab names the purchase's account and the plan start date as its purchase date (the purchase notes under the balances go, with the logic that adds a purchase back before a rerun). Its hand-off sends the purchase as a planned row from its account on the plan start date, with the balances as entered.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The failing test comes first (Priority: P1)

Before any fix, the owner sees a test that reproduces the double-spend and fails on today's code. The failure is recorded. Then the fix makes it pass.

**Why this priority**: The owner made it a requirement, so a future change can't reintroduce the bug unnoticed.

**Independent Test**: The branch's history shows a commit that adds the regression test and changes no product code, the recorded failure (test name and message) from running it on that commit, and a later commit after which it passes.

**Acceptance Scenarios**:

1. **Given** today's code, **When** the regression test runs, **Then** it fails, and its name and failure message are recorded in the feature's task list and the PR description.
2. **Given** the fix, **When** `dotnet test MonteCarlo.sln` and the Node tests run, **Then** the regression test and every other test pass.

---

### User Story 2 - Optimize never spends a planned purchase's money (Priority: P1)

A Plus visitor plans a SPIA bought with Tax Deferred money 3 years after the plan start, then presses Optimize. Whatever Optimize decides about that purchase, its own purchases use only money the planned purchase (as Optimize leaves it) doesn't need. The same holds for Brokerage and Roth purchases, and for purchases after money arrives.

**Why this priority**: It's the bug the owner reported.

**Independent Test**: Optimize the regression scenario (the runner's defaults, Tax Deferred 1,000,000, a planned 400,000 SPIA from Tax Deferred on January 1 three years after the plan start). In the plan it returns, the Tax Deferred prices of every purchase add up to no more than the Tax Deferred balance.

**Acceptance Scenarios**:

1. **Given** the regression scenario, **When** Optimize returns a plan, **Then** the prices of the plan's Tax Deferred purchases (Optimize's own and the planned one as kept or changed) add up to at most 1,000,000.
2. **Given** that plan, **When** it runs on 300 fixed markets at Optimize's spend, **Then** each purchase Optimize kept or changed is bought in full in more than 0 of them (today the planned one: 0 of 300). Full purchase in every market isn't required (Q4).
3. **Given** a scenario with a planned Brokerage (or Roth) purchase that Optimize keeps, **When** it weighs purchases of its own from that account, **Then** none, added to the planned price, exceeds what the account can pay (O4, O6).
4. **Given** a money-arriving row and a planned purchase from the account it lands in, dated after it lands, **When** Optimize weighs purchases of its own on the plan start date or after the arrival, **Then** the arrival counts toward the planned purchase first (Q1, Q2).

---

### User Story 3 - Optimize judges each planned purchase (Priority: P1)

A visitor plans a purchase that may not be the best choice. Optimize weighs keeping it, removing it, and changing its date or amount (O5, O6), and keeps whichever gives the higher midpoint spend (O7). The scenario comes back with that row kept, updated in place or removed, and the note says what changed.

**Why this priority**: It's the owner's answer: Optimize "should consider if the scheduled annuity is actually optimal".

**Independent Test**: Optimize three built scenarios: one where moving the purchase to the plan start raises the spend, one where removing it does, and one where neither does. The first comes back changed, the second removed, the third exactly as entered.

**Acceptance Scenarios**:

1. **Given** a planned purchase whose change strictly raises the midpoint spend, **When** Optimize runs, **Then** its result reports the change (which annuity, its old and new date and price, its new payment) and the plan holds it changed, from the same account.
2. **Given** a planned purchase the plan does better without, **When** Optimize runs, **Then** its result reports it removed and the plan no longer holds it.
3. **Given** a planned purchase no change improves, **When** Optimize runs, **Then** it's unchanged: same account, date, price, payment, type and COLA.
4. **Given** a planned DIA, **When** Optimize runs, **Then** its date is never changed.
5. **Given** a planned Tax Deferred COLA purchase, **When** Optimize weighs dates, **Then** it doesn't weigh one on which payments would start before 59½.

---

### User Story 4 - Every annuity is a funded, dated purchase (Priority: P1)

A Plus visitor adds an annuity on the Scenario runner. It has an account that pays for it (Tax Deferred, Brokerage or Roth) and a purchase date from the plan start to before the plan ends. There is no Already owned choice anywhere in the app.

**Why this priority**: It's the owner's simplification, and it removes the confusion about how much money Optimize may use and when.

**Independent Test**: The Annuity tab's Paid with select offers only the three accounts; the endpoints refuse an annuity without an account or a purchase date; the page and its hand-backs never produce one.

**Acceptance Scenarios**:

1. **Given** the Annuity tab, **When** the visitor adds an annuity, **Then** Paid with offers Tax Deferred, Brokerage and Roth only, and the purchase date is shown and required (O12).
2. **Given** a request to `/api/run`, `/api/run/optimize` or `/api/run/optimize-social-security` with an annuity whose `paidWith` is `owned`, missing or empty, **Then** it's a 400 keyed `annuities[i].paidWith`, with a message naming the three accounts.
3. **Given** a request with an annuity whose purchase date is missing, before the plan start or on or after the plan's end, **Then** it's a 400 keyed `annuities[i].purchaseDate`.
4. **Given** a planned DIA, **Then** its payments start after its purchase and no more than 2 years later; the owned DIA's "2 years from today" rule is gone.
5. **Given** Optimize or the Optimal page's hand-off buying an annuity on the plan start date, **When** the runner fills the form, **Then** it's a planned row from its account dated the plan start, and every balance shows the amount entered.
6. **Given** an old shared link or hand-off holding an owned annuity, **When** it opens, **Then** O1 applies.

---

### Edge Cases

- A planned purchase dated on the plan start date: its price is set aside like any other; an earlier date doesn't exist, later ones may be weighed (O5).
- Several planned purchases from one account: judged one at a time in date order, each against the plan with the others as judged so far. Their prices add up in what's set aside; money arriving counts only toward those dated after it lands.
- Planned purchases that already need more than the account holds: Optimize weighs nothing of its own from that account, may lower or remove them (O6), and the engine buys as much as the account can pay on their dates.
- A scenario that holds three annuities: Optimize still judges each; it adds one of its own only if it removed one (O8).
- A scenario with no annuities: Optimize's results, streamed events and step counts are unchanged byte for byte, apart from the effect of O3 when Optimize buys one, and runs (`/api/run`) are unchanged byte for byte.
- The Optimal page holds no planned purchases; it changes only as O3 and O13 say.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Before any code fix, a regression test MUST be added that runs Optimize on the regression scenario (User Story 2). It asserts that the Tax Deferred prices of every purchase in the plan Optimize returns, its own and the planned ones it keeps or changes, add up to no more than the Tax Deferred balance (plus money arriving into Tax Deferred before their dates). It MUST fail on today's code. It MUST be committed on its own (no product code in that commit), and its name and failure message MUST be recorded in the feature's task list and the PR description. The commit may be pushed before the fix; the PR stays a draft until the fix passes.
- **FR-002**: The Scenario runner's Paid with select MUST offer only Tax Deferred, Brokerage and Roth, with the purchase date always shown and required. The owned line, its footnote, the owned-only tax box and the owned DIA rule MUST go; a row's tax-deferred box follows its account, as a planned row's does today. New rows default as O12.
- **FR-003**: `/api/run`, `/api/run/optimize` and `/api/run/optimize-social-security` MUST refuse an annuity whose `paidWith` isn't `taxDeferred`, `brokerage` or `roth` (a 400 keyed `annuities[i].paidWith`) and one without a purchase date from the plan start to before the plan ends (keyed `annuities[i].purchaseDate`). The message `server.annuityPaidWith` names only the three accounts, in English and Spanish.
- **FR-004**: No request, shared link, hand-off or Optimizer result MAY produce an annuity without a purchase. Core may keep the support internally (O2).
- **FR-005**: Old shared links and hand-offs holding an owned annuity MUST open as O1 decides; their tests pin it.
- **FR-006**: The run summary MUST describe every annuity as bought from its account on its date; the "already own" sentences (`runner.annuityLine`/`.numbered`) go.
- **FR-007**: Optimize MUST judge each planned purchase in the scenario: keep, remove, or change its date or amount, within O5 and O6, keeping a change only as O7 says. A planned DIA's date is never changed.
- **FR-008**: Optimize's own purchases (on the plan start date and after money arrives) MUST use only money the planned purchases, as judged, don't need: each planned price as kept or changed, less money arriving into its account before its date (Q1, Q2). This replaces spec 008's rule for purchases after money arrives, and the test that pins that rule changes with it.
- **FR-009**: Optimize's own plan-start purchase MUST be part of the plan as a planned purchase from one account on the plan start date, measured as O3 says, with sizes as O4 says.
- **FR-010**: Optimize's result MUST report each planned purchase it changed (which one, the old and new date and price, the new payment) and each one it removed, beside its own purchases.
- **FR-011**: The Scenario runner's hand-back MUST keep every row Optimize kept, update a changed one in place, take out a removed one, add Optimize's own purchases as planned rows after them, and leave every balance as entered. The hand-off note names each change, removal and addition (O9), in English and Spanish. The Optimal page's hand-off follows O13.
- **FR-012**: The cap of three annuities counts as O8 says.
- **FR-013**: When an account can't cover a purchase on its date, the engine MUST keep buying as much as it can pay (Q1, Q4). The engine's financial math MUST NOT change.
- **FR-014**: Tests MUST cover, beyond the regression scenario:
  - a planned Brokerage purchase and a planned Roth purchase;
  - a planned purchase from the account a money-arriving row lands in, dated after it lands;
  - several planned purchases from one account, and planned purchases that already need the whole account;
  - a planned purchase Optimize changes (date, amount), removes and keeps;
  - a change that isn't weighed (a DIA's date, a Tax Deferred COLA before 59½);
  - Optimize's own plan-start purchase measured as the engine runs it (O3);
  - the endpoints refusing `paidWith: owned`, a missing one and a missing purchase date;
  - old links and hand-offs with an owned annuity (O1);
  - the hand-back's rows (kept, changed in place, removed, added; never owned; balances as entered).
- **FR-015**: For a scenario with no annuities, `/api/run` results MUST be unchanged byte for byte. Optimize's results, streamed events and step counts for a scenario with no annuities MUST be unchanged byte for byte when it buys none; when it buys one, they change only as O3 says.
- **FR-016**: Run time MUST stay within O11.
- **FR-017**: `dotnet test MonteCarlo.sln` and the Node tests (run from Git Bash) MUST pass after the fix, and CI MUST pass on the PR.

### Where the tests go

- `MonteCarloSimulation.Optimizer.Tests` (`OptimizerTests`): the regression test (FR-001) can live here or in the endpoint tests; judging planned purchases (changed, removed, kept, not weighed); the sizes Optimize weighs beside planned purchases; its own plan-start purchase as a planned purchase.
- `MonteCarloSimulation.Web.Tests` (`RunOptimizeEndpointTests`, `RunEndpointTests`, `PagesTests`): the 400s for owned and undated annuities; Optimize through `POST /api/run/optimize` with planned purchases, its result still equal to `SpendingOptimizer.Optimize` on the same inputs; the Annuity tab's markup.
- The Node tests (`tools/*/*.test.mjs`): the hand-back's rows (Q5), shared links (O1), the date fields' DIA bounds.

### Key Entities

- **Annuity**: always a purchase: an account (Tax Deferred, Brokerage or Roth), a purchase date from the plan start to before the plan ends, a price, a type (SPIA or DIA), a payment and an optional COLA.
- **Planned purchase**: an annuity the visitor entered. Optimize may keep, remove or change it (date or amount).
- **Money set aside**: per account, what the planned purchases (as judged) will need, less money arriving into it before their dates. Optimize's own purchases can't use it.
- **Optimize's own purchase**: a new annuity Optimize buys from money not set aside, on the plan start date or after money arrives, returned as a planned row.
- **Change**: what Optimize did to a planned purchase (changed date or amount, or removed), reported in its result and the hand-off note.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The regression test fails on today's code and passes after the fix. Both runs are recorded.
- **SC-002**: In every tested scenario, the purchases in the plan Optimize returns, added up per account, stay within what that account holds plus the money arriving into it before their dates.
- **SC-003**: In the regression scenario, each purchase in the plan Optimize returns is bought in full in more than 0 of 300 fixed markets at Optimize's spend (today the planned one: 0 of 300).
- **SC-004**: 0 annuities without an account and a purchase date anywhere: not on the Annuity tab, not accepted by the endpoints, not in an Optimizer result, hand-back, hand-off or decoded link.
- **SC-005**: In the tested scenarios, Optimize changes, removes or keeps each planned purchase exactly as built: changed or removed only when that strictly raises the midpoint spend.
- **SC-006**: Scenarios with no annuities give byte-identical `/api/run` results before and after; Optimize's results for them are byte-identical when it buys none.
- **SC-007**: Run time stays within O11.
- **SC-008**: The whole test suite passes and CI is green on the PR.

## Assumptions

- The fix belongs to the Optimizer's choices, the requests and the pages. The engine's math stays as it is (constitution II). The Strategy Lab uses no annuities and never passes purchase options, so it isn't rerun.
- "Price as entered" is the planned investment amount in the scenario. Its growth until the planned date isn't predicted (Q1).
- Money arriving counts toward a planned purchase only when it lands in that purchase's account before the purchase's date: after-tax money in Brokerage, Tax Deferred money in Tax Deferred.
- Optimize's own purchases keep their other rules: sizes in 100,000 steps, the cap of three annuities, the COLA's 59½ rule for Tax Deferred money, today's SPIA rate (a man's unless a Pro visitor chooses), and keeping a purchase only when it raises the spend.
- New visible text gets its Spanish, and the review sheet is regenerated.
- Out of scope (the owner's gate 3 decision, "leave Gordon out"): Gordon's messages. Gordon keeps working through the hand-off it reads; it says nothing new about changed or removed purchases.
- Out of scope (Q4): protecting a planned purchase's money from the app's conversions and from market losses before its date.
- The CLAUDE.md and README passages about Already owned, the Optimizer's purchases and the hand-off are updated with the work.
