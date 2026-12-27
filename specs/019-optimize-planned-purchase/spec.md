# Feature Specification: Optimize never spends money a planned annuity purchase will use

**Issue**: #151 (https://github.com/esscott1/MonteCarlo/issues/151)

**Feature Branch**: `feature/151-optimize-planned-purchase`

**Created**: 2026-12-27

**Status**: Draft

**Input**: The owner's request (2026-12-27), filed as bug #151 and approved by them directly.
- **The bug.** On the Scenario runner, a scenario holds an annuity planned to be bought with Tax Deferred money on a date after the plan start (for example 3 years later). Pressing **Optimize** buys a new annuity right away, on the plan start date, with the Tax Deferred balance, and hands the scenario back with what looks like the future annuity already purchased. The same Tax Deferred money is used twice.
- **What the owner wants.** The spec validates this scenario. Testing is improved so that a test checks this situation and fails on today's code. Then the code is changed so the test passes. **The test MUST be written first and fail before any code change is made to fix it.**

## Validation: what happens today

Reproduced on 2026-12-27 against `master` (1fe4c33) with a throwaway test (not committed). It ran the Optimizer on exactly the inputs Optimize (`POST /api/run/optimize`) builds for a Plus visitor from the runner's own defaults, with one more input: a planned SPIA of 400,000 paid with Tax Deferred money, bought on January 1, 2030 (3 years after the plan start of January 1, 2027). The Tax Deferred balance is 1,000,000.

- **Optimize buys with the whole Tax Deferred balance.** The Tax Deferred sizes it weighs on the plan start date run in 100,000 steps up to 1,000,000, the whole balance, and it bought 1,000,000. The 400,000 the planned purchase will need is not set aside. The same happened with a planned Tax Deferred purchase of 800,000: it again bought 1,000,000, and its spend with the purchase was identical to the 400,000 case, because the planned annuity no longer contributed anything.
- **The planned purchase is starved.** Running the plan Optimize hands back (Tax Deferred lowered by the purchase, the planned row kept) on 300 random markets at Optimize's spend, the planned 400,000 purchase was bought in full in **0 of 300** runs: by 2030 Tax Deferred is empty, so the engine buys a 0% share of it. The same scenario without Optimize's purchase, at the visitor's own spend, buys it in full in **300 of 300** runs.
- **The page hands it back as an "Already owned" row.** The annuity Optimize bought on the plan start date comes back as a new row marked Already owned in a tax-deferred account, with Tax Deferred lowered by its price. The planned row itself is not changed by the page's code: it stays a planned purchase from Tax Deferred on its date, at its price. To the visitor, though, the scenario now shows an owned annuity bought with the Tax Deferred money, plus a planned annuity that the following run's results say was bought in 0 of its runs, so the Tax Deferred money looks spent twice. This matches the owner's report.
- **The after-tax sizes have the same gap.** The after-tax sizes Optimize weighs on the plan start date (Brokerage, then Roth) are also measured against the whole balances, ignoring planned Brokerage and Roth purchases. In the Brokerage and Roth runs of the reproduction Optimize happened to buy with Tax Deferred money instead, so the gap didn't show there, but nothing prevents it.
- **Buying after money arrives has a related gap.** When Optimize weighs buying after a money-arriving row lands, it weighs sizes up to the row's whole amount and doesn't subtract the scenario's own planned purchases from that account (this was a deliberate rule of spec 008, pinned by a test). On the same day the scenario's purchase is bought first, so Optimize's purchase is bought only in part; and a scenario purchase dated after Optimize's is starved like the Tax Deferred case above.

Where in the code (on `master`, 1fe4c33):
- `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs:31-32` (`Amounts`): the Tax Deferred sizes are every step up to `template.InitialTaxableBalance`, the whole balance; planned purchases (`Annuity.Purchase`) are only counted toward the three-annuity cap (`Steps`, lines 45-49).
- `AnnuityPurchase.cs:35-43` (`AfterTaxAmounts`): the after-tax sizes are measured against the whole Brokerage and Roth balances.
- `AnnuityPurchase.cs:62-74` (`Candidates`) builds the screen from those two lists; `SpendingOptimizer.cs:83` and `:152` use it, and `:301`/`:313` apply each candidate.
- `AnnuityPurchase.cs:172-181` (`Apply`): a Tax Deferred purchase lowers `InitialTaxableBalance` by its price on the plan start date, ahead of every planned purchase.
- `MonteCarloSimulation.Core/PurchaseYear.cs:32-38,54` (`Buy`): on the planned date the engine buys the share the account can pay (`available / needed`, 0 to 1). So the engine never spends a dollar twice, but the planned purchase silently shrinks, here to nothing.
- `AnnuityPurchase.cs:79-81,83-101` (`ArrivalOpportunities`): planned purchases from the same account aren't subtracted, by design; `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs:1021-1033` pins that rule.
- `MonteCarloSimulation.Web/wwwroot/app.js:1990-2011` (`applyOptimized`) lowers the balances and adds the plan-start purchase without a `paidWith`, which `fillAnnuityRow` (`app.js:467-468`) opens as Already owned; rows already in the scenario are kept as they are (`addHandoffAnnuities`, `app.js:1796-1809`).
- No test covers Optimize with a planned purchase in the scenario except `RunOptimizeEndpointTests.AScenarioThatOwnsAnAnnuity_StillWeighsBuyingMore_AddedBesideIt`, which checks only the count of annuities, not where the money comes from.

## Clarifications

### Session 2026-12-27

The owner couldn't be asked directly while the spec was written, so each answer below is the recommended one, recorded as an assumption until the owner confirms or changes it.

- Q: How much of an account counts as already spoken for by a planned purchase? → A: Its price as entered, set aside from the account's balance on the plan start date, less any money arriving into that account before the purchase's date (an inheritance landing in Brokerage, a rollover landing in Tax Deferred). Growth, withdrawals and conversions before the date aren't predicted. (recommended; awaiting the owner)
- Q: Should Optimize's purchases after money arrives also leave the scenario's planned purchases from that account untouched, replacing spec 008's rule that they aren't subtracted? → A: Yes. Every purchase Optimize weighs, on the plan start date or after money arrives, leaves what the scenario's planned purchases from that account need, whatever their dates. (recommended; awaiting the owner)
- Q: How does the annuity Optimize buys on the plan start date come back to the Scenario runner? → A: As today: a row marked Already owned, with the balance it was paid from lowered by its price, which is exactly what Optimize measured. The scenario's own rows, planned purchases included, come back unchanged. (recommended; awaiting the owner)
- Q: Must the planned purchase then be bought in full in every simulated market? → A: No. Setting the price aside stops Optimize from spending the money. A planned purchase can still be bought only in part in weak markets, because market losses and the app's Roth conversions before its date can shrink the account, as they can in any plan today. That's out of scope here, and a follow-up issue can take it on. (recommended; awaiting the owner)
- Q: How is the page's hand-back tested, with no browser tests in the repo yet (#145)? → A: The hand-back's annuity rows are worked out by a small script with no page access, tested with the Node tests like `run-sort.js`, plus the browser check the constitution requires. (recommended; awaiting the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A planned Tax Deferred purchase keeps its money through Optimize (Priority: P1)

A Plus visitor plans a SPIA bought with Tax Deferred money 3 years after the plan start, then presses Optimize. Optimize may still decide to buy an annuity on the plan start date, but only with Tax Deferred money the planned purchase doesn't need. When the scenario comes back, the planned purchase is still there, planned from Tax Deferred on its own date at its own price, and Tax Deferred is lowered only by what Optimize bought.

**Why this priority**: It's the bug the owner reported. Optimize's answer is wrong when it spends money the visitor already committed.

**Independent Test**: Optimize the regression scenario (the runner's defaults, Tax Deferred 1,000,000, a planned 400,000 SPIA from Tax Deferred on January 1 three years after the plan start). No Tax Deferred size it weighs on the plan start date is above 600,000, and the plan it returns still holds the planned purchase unchanged.

**Acceptance Scenarios**:

1. **Given** the regression scenario, **When** the visitor presses Optimize, **Then** every Tax Deferred size Optimize weighs on the plan start date is at most 600,000 (1,000,000 less the 400,000 planned).
2. **Given** the regression scenario, **When** Optimize returns a plan, **Then** the planned purchase in it still names Tax Deferred, January 1 three years after the plan start, a price of 400,000 and its payment.
3. **Given** a scenario whose planned Tax Deferred purchases need the whole Tax Deferred balance or more, **When** Optimize runs, **Then** it weighs no plan-start purchase with Tax Deferred money. It may still weigh after-tax sizes.
4. **Given** Optimize's result for the regression scenario, **When** the page puts it into the form, **Then** the planned row keeps its Paid with, purchase date, investment and payment. Tax Deferred shows the entered balance less only Optimize's own purchase.

---

### User Story 2 - The same protection for Brokerage and Roth purchases (Priority: P1)

A visitor plans a purchase paid with Brokerage or Roth money at a later date. Optimize's after-tax sizes on the plan start date leave that money alone too.

**Why this priority**: It's the same double count on the after-tax side. Today it shows only when Optimize prefers after-tax money, but it's equally wrong.

**Independent Test**: Optimize a scenario with a planned Brokerage purchase (and separately a planned Roth purchase). Every after-tax size it weighs, added to the planned prices, stays within what Brokerage nets plus the reachable Roth.

**Acceptance Scenarios**:

1. **Given** a scenario with a planned Brokerage purchase, **When** Optimize weighs after-tax sizes on the plan start date, **Then** none of them, added to the planned price, exceeds what Brokerage nets after its sale's estimated tax plus the reachable Roth.
2. **Given** a scenario with a planned Roth purchase, **When** Optimize weighs after-tax sizes on the plan start date, **Then** the Roth the planned purchase needs isn't counted as available to Optimize.

---

### User Story 3 - Money arriving later is counted once (Priority: P2)

A visitor expects money to arrive (say a rollover into Tax Deferred in year 3) and plans to buy an annuity with it from Tax Deferred in year 4. Optimize counts the arriving money toward that planned purchase: it doesn't weigh a later purchase of its own with the same money, and the planned purchase can draw on the arrival instead of locking up today's balance.

**Why this priority**: The owner asked that related cases be covered. It's less common than Story 1, but the same rule applies.

**Independent Test**: Optimize a scenario with a money-arriving row and a planned purchase from the account it lands in, dated after it lands. Optimize's purchase after that money arrives, added to the planned purchase, never needs more than the arrival plus the money left in that account. The plan-start sizes from that account count the arrival toward the planned purchase.

**Acceptance Scenarios**:

1. **Given** Tax Deferred 300,000, a Tax Deferred arrival of 500,000 at the end of year 3 and a planned 600,000 Tax Deferred purchase in year 5, **When** Optimize weighs plan-start Tax Deferred sizes, **Then** it weighs up to 200,000 (300,000 less the 100,000 of the planned price the arrival doesn't cover).
2. **Given** an after-tax arrival of 500,000 and a planned 250,000 Brokerage purchase on or after the date Optimize would buy after that arrival, **When** Optimize weighs buying after the arrival, **Then** it weighs at most 250,000.
3. **Given** a planned purchase from an account no money arrives into, **When** Optimize weighs buying after an arrival into another account, **Then** the planned purchase doesn't change what it weighs there.

---

### User Story 4 - The failing test comes first (Priority: P1)

Before any fix, the owner sees a test that reproduces the double-spend and fails on today's code. The failure is recorded. Then the fix makes it pass.

**Why this priority**: The owner made it a requirement, so a future change can't reintroduce the bug unnoticed.

**Independent Test**: The branch's history shows a commit that adds the regression test and changes no product code, the recorded failure (test name and message) from running it on that commit, and a later commit with the fix after which it passes.

**Acceptance Scenarios**:

1. **Given** today's code, **When** the new regression test runs, **Then** it fails, and its name and failure message are recorded in the feature's task list and the PR description.
2. **Given** the fix, **When** `dotnet test MonteCarlo.sln` and the Node tests run, **Then** the regression test and every other test pass.

---

### Edge Cases

- A planned purchase dated on the plan start date itself: its price is set aside like any other.
- Several planned purchases from one account: their prices add up. Money arriving counts only toward those dated after it lands.
- Planned purchases that already need more than the account holds: Optimize weighs nothing from that account. The scenario's planned purchases are left exactly as entered, and the engine buys the share it can, as today.
- An annuity already owned takes no money and sets nothing aside. It still counts toward the cap of three annuities.
- A scenario with no planned purchases: Optimize weighs exactly the sizes it weighs today, and its result, stream and step counts are unchanged byte for byte.
- A planned purchase dated after the plan ends can't be entered (it's refused), so it isn't considered.
- The Optimal page has no planned purchases, so its results are unchanged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Before any code fix, a regression test MUST be added that runs Optimize on the regression scenario (User Story 1) and asserts that the Tax Deferred money Optimize spends on the plan start date, added to the planned purchase's price, never exceeds the Tax Deferred balance. It MUST fail on today's code. It MUST be committed on its own (no product code in that commit), and its name and failure message MUST be recorded in the feature's task list and the PR description. The commit may be pushed before the fix, and the PR stays a draft until the fix passes.
- **FR-002**: The money a scenario's planned purchases will spend MUST be set aside from each account before Optimize weighs any purchase of its own from that account. That money is each planned price as entered, less money arriving into that account before the planned date (see Clarifications).
- **FR-003**: The Tax Deferred sizes Optimize weighs on the plan start date MUST NOT exceed the Tax Deferred balance less what is set aside for planned Tax Deferred purchases.
- **FR-004**: The after-tax sizes Optimize weighs on the plan start date MUST NOT count Brokerage or Roth money set aside for planned Brokerage or Roth purchases.
- **FR-005**: The sizes Optimize weighs after money arrives MUST NOT count money set aside for the scenario's planned purchases from the account that money lands in (see Clarifications). This replaces spec 008's rule that those purchases aren't subtracted, and the test that pins that rule changes with it.
- **FR-006**: The plan Optimize returns MUST keep every planned purchase from the scenario unchanged: its account, date, price, payment, type and COLA.
- **FR-007**: The Scenario runner's hand-back MUST keep every row the scenario already held unchanged, planned purchases included. It MUST lower each balance only by what Optimize itself bought on the plan start date.
- **FR-008**: Tests MUST cover, beyond the regression scenario:
  - a planned Brokerage purchase;
  - a planned Roth purchase;
  - a planned purchase from the account a money-arriving row lands in, dated after it lands (both the plan-start sizes and the sizes after the arrival);
  - several planned purchases from one account;
  - planned purchases that already need the whole account;
  - the hand-back keeping planned rows.
- **FR-009**: For a scenario with no planned purchases, Optimize's results, streamed events and step counts MUST be unchanged byte for byte, and so must the Optimal page's.
- **FR-010**: The engine's financial math MUST NOT change. Planned purchases are still bought, on their dates, in the share each account can pay.
- **FR-011**: `dotnet test MonteCarlo.sln` and the Node tests (run from Git Bash) MUST pass after the fix, and CI MUST pass on the PR.

### Where the tests go

- `MonteCarloSimulation.Optimizer.Tests` (`OptimizerTests`): the sizes Optimize weighs (Tax Deferred, after-tax, after money arrives) with planned purchases in the template, and that the optimized plan keeps them unchanged. The regression test (FR-001) can live here, or in the endpoint tests below.
- `MonteCarloSimulation.Web.Tests` (`RunOptimizeEndpointTests`): Optimize through `POST /api/run/optimize` with a planned purchase in the request. The plan-start purchase plus the planned prices fit each account, and the result still equals `SpendingOptimizer.Optimize` on the same inputs.
- The Node tests (`tools/*/*.test.mjs`): the hand-back's annuity rows (FR-007), once the plan moves that logic into a script with no page access (see Clarifications).

### Key Entities

- **Planned purchase**: a scenario's annuity bought on a set date from Tax Deferred, Brokerage or Roth, at a set price. The scenario's own; Optimize never changes it.
- **Money set aside**: per account, what the scenario's planned purchases from it will need, less money arriving into it before their dates. Optimize can't spend it.
- **Optimize's purchase**: an annuity Optimize decides to buy, on the plan start date or after money arrives, from money not set aside.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The regression test fails on today's code and passes after the fix. Both runs are recorded.
- **SC-002**: In every tested scenario, each purchase Optimize weighs from an account, added to the money set aside there, stays within what that account holds (plus, for a purchase after money arrives, the money arriving there).
- **SC-003**: In the regression scenario, Optimize's plan-start Tax Deferred purchase is at most 600,000. Run on 300 fixed markets at Optimize's spend, the plan it returns buys the planned purchase in full in more than 0 of them (today 0 of 300; a throwaway check of a 600,000 purchase bought it in full in about 82-85% of markets, the rest falling short because of market losses and conversions, which are out of scope).
- **SC-004**: After Optimize, 100% of the rows the scenario held before keep their Paid with, purchase date, investment and payment, in every tested case.
- **SC-005**: Scenarios without planned purchases give byte-identical Optimize results and streams before and after the fix, and the Optimal page's results are unchanged.
- **SC-006**: The whole test suite passes and CI is green on the PR.

## Assumptions

- The fix belongs to the Optimizer's choice of what to weigh, and perhaps to the page's hand-back. The engine's math stays as it is (constitution II). The Strategy Lab never passes purchase options, so it isn't rerun.
- "Price as entered" is the planned investment amount in the scenario. Its growth until the planned date isn't predicted (see Clarifications).
- Money arriving counts toward a planned purchase only when it lands in that purchase's account before the purchase's date: after-tax money in Brokerage, Tax Deferred money in Tax Deferred.
- Both the plan-start purchase and the purchases after money arrives keep their other rules: sizes in 100,000 steps, the cap of three annuities, the COLA's 59½ rule for Tax Deferred money, and keeping a purchase only when it raises the spend.
- Nothing visible changes except the numbers Optimize finds, so no new text or translation is expected. If the plan adds any text, it gets its Spanish and the review sheet is regenerated.
- The share of a planned purchase bought in weak markets, after the app's conversions and market losses have shrunk the account, is left for a possible follow-up issue (see Clarifications).
