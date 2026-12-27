# Feature Specification: Optimize never spends money a planned annuity purchase will use

**Issue**: #151 (https://github.com/esscott1/MonteCarlo/issues/151)

**Feature Branch**: `feature/151-optimize-planned-purchase`

**Created**: 2026-12-27

**Status**: Draft

**Input**: The owner's request (2026-12-27), filed as bug #151 and approved by them directly.
- **The bug.** On the Scenario runner, a scenario holds an annuity planned to be bought with Tax Deferred money on a date after the plan start (for example 3 years later). Pressing **Optimize** buys a new annuity right away, on the plan start date, with the Tax Deferred balance, and hands the scenario back with what looks like the future annuity already purchased. The same Tax Deferred money is used twice.
- **What the owner wants.** The spec validates this scenario. Testing is improved so that a test checks this situation and fails on today's code. Then the code is changed so the test passes. **The test MUST be written first and fail before any code change is made to fix it.**
- **The owner's answers (2026-12-27)** to the first clarify questions widen the scope. Optimize must take a planned future purchase into account. When buying sooner is better, it changes the planned purchase instead of buying a second annuity beside it. A planned future purchase is never treated as, or handed back as, "Already owned".

## Validation: what happens today

Reproduced on 2026-12-27 against `master` (1fe4c33) with a throwaway test (not committed). It ran the Optimizer on exactly the inputs Optimize (`POST /api/run/optimize`) builds for a Plus visitor from the runner's own defaults, with one more input: a planned SPIA of 400,000 paid with Tax Deferred money, bought on January 1, 2030 (3 years after the plan start of January 1, 2027). The Tax Deferred balance is 1,000,000. Merging PR #150 (the shared date fields) into this branch changed none of the Optimizer or engine code involved.

- **Optimize buys with the whole Tax Deferred balance.** The Tax Deferred sizes it weighs on the plan start date run in 100,000 steps up to 1,000,000, the whole balance, and it bought 1,000,000. The 400,000 the planned purchase will need is not set aside. The same happened with a planned Tax Deferred purchase of 800,000: it again bought 1,000,000, and its spend with the purchase was identical to the 400,000 case, because the planned annuity no longer contributed anything.
- **The planned purchase is starved.** Running the plan Optimize hands back (Tax Deferred lowered by the purchase, the planned row kept) on 300 random markets at Optimize's spend, the planned 400,000 purchase was bought in full in **0 of 300** runs: by 2030 Tax Deferred is empty, so the engine buys a 0% share of it. The same scenario without Optimize's purchase, at the visitor's own spend, buys it in full in **300 of 300** runs.
- **The page hands it back as an "Already owned" row.** The annuity Optimize bought on the plan start date comes back as a new row marked Already owned in a tax-deferred account, with Tax Deferred lowered by its price. The page's code doesn't change the planned row itself: it stays a planned purchase from Tax Deferred on its date, at its price. To the visitor, though, the scenario now shows an owned annuity bought with the Tax Deferred money, plus a planned annuity that the following run's results say was bought in 0 of its runs. The Tax Deferred money looks spent twice. This matches the owner's report.
- **The after-tax sizes have the same gap.** The after-tax sizes Optimize weighs on the plan start date (Brokerage, then Roth) are also measured against the whole balances, ignoring planned Brokerage and Roth purchases. In the Brokerage and Roth runs of the reproduction, Optimize happened to buy with Tax Deferred money instead, so the gap didn't show there. Nothing prevents it.
- **Buying after money arrives has a related gap.** When Optimize weighs buying after a money-arriving row lands, it weighs sizes up to the row's whole amount and doesn't subtract the scenario's own planned purchases from that account. Spec 008 made this a deliberate rule, and a test pins it. On the same day the scenario's purchase is bought first, so Optimize's purchase is bought only in part. A scenario purchase dated after Optimize's is starved, like the Tax Deferred case above.
- **Optimize never considers changing a planned purchase.** It only adds purchases beside the scenario's own annuities. So when buying sooner would serve the plan better, it buys a second annuity now instead of moving the planned one.

Where in the code (on this branch after merging `master` at 63405f9, PR #150):
- `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs:31-32` (`Amounts`): the Tax Deferred sizes are every step up to `template.InitialTaxableBalance`, the whole balance. Planned purchases (`Annuity.Purchase`) only count toward the three-annuity cap (`Steps`, lines 45-49).
- `AnnuityPurchase.cs:35-43` (`AfterTaxAmounts`): the after-tax sizes are measured against the whole Brokerage and Roth balances.
- `AnnuityPurchase.cs:62-74` (`Candidates`) builds the screen from those two lists. `SpendingOptimizer.cs:83` and `:152` use it, and `:301`/`:313` apply each candidate.
- `AnnuityPurchase.cs:172-181` (`Apply`): a Tax Deferred purchase lowers `InitialTaxableBalance` by its price on the plan start date, ahead of every planned purchase. Lines 194-201 add it after the scenario's annuities, which stay as they are.
- `MonteCarloSimulation.Core/PurchaseYear.cs:32-38,54` (`Buy`): on the planned date the engine buys the share the account can pay (`available / needed`, 0 to 1). So the engine never spends a dollar twice, but the planned purchase silently shrinks, here to nothing.
- `AnnuityPurchase.cs:79-81,83-101` (`ArrivalOpportunities`): planned purchases from the same account aren't subtracted, by design. `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs:1021-1033` pins that rule.
- `MonteCarloSimulation.Web/wwwroot/app.js:1998-2019` (in `applyOptimized`, from line 1988) lowers the balances and adds the plan-start purchase without a `paidWith`. `fillAnnuityRow` (`app.js:469-470`) opens a row without one as Already owned. Rows already in the scenario are kept as they are (`addHandoffAnnuities`, `app.js:1802-1815`).
- Only one test runs Optimize with a planned purchase in the scenario: `RunOptimizeEndpointTests.AScenarioThatOwnsAnAnnuity_StillWeighsBuyingMore_AddedBesideIt`. It checks only how many annuities there are, not where the money comes from.

## Clarifications

### Session 2026-12-27

Questions 1-4 are the owner's own answers. For Q5-Q10 the owner accepted the recommended answers ("accept the recommended answers for Q5 to Q10, spec approved", 2026-12-27).

- Q1: How much of an account counts as already spoken for by a planned purchase? → A (the owner): "price as entered, if there isn't enough money then purchase as much as possible." The planned price as entered is set aside from the account, less any money arriving into that account before the purchase's date. Growth, withdrawals and conversions before the date aren't predicted. When the account can't cover the planned purchase on its date, it buys as much as the account can pay (a partial share), as the engine does today.
- Q2: Should Optimize's purchases after money arrives also leave the scenario's planned purchases from that account untouched, replacing spec 008's rule that they aren't subtracted? → A (the owner): Yes. Every purchase Optimize weighs, on the plan start date or after money arrives, leaves what the scenario's planned purchases from that account need, whatever their dates.
- Q3: How should Optimize treat a planned future purchase, and how does it come back? → A (the owner): "the optimize should know that a future purchase is planned and should take that into account. if the Optimizer decides the future purchase is less optimal then make a purchase sooner, the optimizer should modify the planned future purchase. future purchases should never be considered already owned. additionally, the optimizer should never return an annuity as "already owned" if it is a future planned purchase." So:
  - Optimize weighs changing a planned purchase to buy sooner. When that's better, it changes that purchase instead of adding a second annuity beside it.
  - A planned purchase, changed or not, is never treated or returned as Already owned, by the Optimizer's result or by the runner's hand-back.
- Q4: Must the planned purchase then be bought in full in every simulated market? → A (the owner): "no the planned purchase does not have to be purchased in every market." Setting the price aside stops Optimize from spending the money. In weak markets a planned purchase may still be bought only in part, because market losses and the app's Roth conversions before its date can shrink the account; it then buys as much as possible (Q1). Protecting planned money from conversions or market losses is out of scope, a possible follow-up at most.
- Q5: How is the page's hand-back tested, with no browser tests in the repo yet (#145)? → A (accepted by the owner): The hand-back's annuity rows are worked out by a small script with no page access, tested with the Node tests like `run-sort.js`, plus the browser check the constitution requires.
- Q6: What may Optimize change on a planned purchase? → A (accepted by the owner): Only its date, moved earlier to the plan start date, the one earlier date Optimize already buys on. It keeps the planned price, or the most the account can pay on the plan start date if that's less. Its account, type and COLA stay as entered, and its payment becomes today's rate for the age on the new date. A move that breaks a rule isn't weighed: a Tax Deferred COLA purchase that would start paying before 59½. **At gate 3 the owner decided ("don't move DIAs", 2026-12-27) that only planned SPIAs are moved: a planned DIA is never moved**, since the app has only SPIA rates to price one. Optimize never delays or removes a planned purchase. Other sizes come from Optimize's own purchase beside it, as today.
- Q7: When does buying sooner count as better than the planned date? → A (accepted by the owner): When it strictly raises the spend at the survival range's midpoint (82.5% by default) over the plan with the purchase on its planned date. This is the test Optimize already uses to keep a purchase. On a tie the planned purchase stays as entered.
- Q8: How do Optimize's purchases on the plan start date come back to the Scenario runner? → A (accepted by the owner): A planned purchase moved to the plan start date comes back as the same row, still planned from its account, dated the plan start, with the balances as entered (the engine takes the price on that date). It never comes back as Already owned. A new annuity Optimize buys on the plan start date, which was never a planned purchase, stays as today: a row marked Already owned, with the balance it was paid from lowered, which is what Optimize measured.
- Q9: What happens to the cap of three annuities? → A (accepted by the owner): A changed planned purchase is still the same annuity, so it takes no new slot. Optimize may still add its own purchases while the plan holds fewer than three annuities in all, counting owned, planned (changed or not) and bought.
- Q10: How does the hand-off note show a changed planned purchase? → A (accepted by the owner): With its own sentence naming the annuity, its old and new purchase dates, its account, its price and its new monthly payment, plus the existing line that future rates are today's. The sentence is in English and Spanish. The Annuity tab shows the changed row in place.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A planned Tax Deferred purchase keeps its money through Optimize (Priority: P1)

A Plus visitor plans a SPIA bought with Tax Deferred money 3 years after the plan start, then presses Optimize. Optimize may still buy its own annuity on the plan start date, but only with Tax Deferred money the planned purchase doesn't need. When the scenario comes back, the planned purchase is still a planned purchase from Tax Deferred (on its own date, or sooner if Optimize moved it: User Story 2), never Already owned. Tax Deferred is lowered only by what Optimize bought itself.

**Why this priority**: It's the bug the owner reported. Optimize's answer is wrong when it spends money the visitor already committed.

**Independent Test**: Optimize the regression scenario (the runner's defaults, Tax Deferred 1,000,000, a planned 400,000 SPIA from Tax Deferred on January 1 three years after the plan start). No size of Optimize's own Tax Deferred purchase on the plan start date is above 600,000, and the plan it returns still holds the planned purchase as a planned purchase from Tax Deferred.

**Acceptance Scenarios**:

1. **Given** the regression scenario, **When** the visitor presses Optimize, **Then** every Tax Deferred size Optimize weighs for its own purchase on the plan start date is at most 600,000 (1,000,000 less the 400,000 planned).
2. **Given** the regression scenario, **When** Optimize returns a plan, **Then** the planned purchase is still a planned purchase from Tax Deferred at a price of 400,000, dated either its planned date or the plan start date.
3. **Given** a scenario whose planned Tax Deferred purchases need the whole Tax Deferred balance or more, **When** Optimize runs, **Then** it weighs no purchase of its own with Tax Deferred money. It may still weigh after-tax sizes. The planned purchases buy as much as the account can pay on their dates.
4. **Given** Optimize's result for the regression scenario, **When** the page puts it into the form, **Then** the planned row is still planned (its Paid with is Tax Deferred, not Already owned). Tax Deferred shows the entered balance less only Optimize's own new purchase.

---

### User Story 2 - Optimize moves a planned purchase sooner when that's better (Priority: P1)

A visitor plans a purchase years out, but buying it on the plan start date would let them spend more. Optimize moves the planned purchase to the plan start date instead of buying a second annuity next to it. The scenario comes back with that same row, still a planned purchase from its account, now dated the plan start, with its new payment. The hand-off note says what changed.

**Why this priority**: It's the owner's answer to Q3: Optimize must take the planned purchase into account and change it rather than double up.

**Independent Test**: Optimize a scenario built so that buying the planned purchase on the plan start date strictly raises the spend (for example a planned purchase near the end of the horizon). The result reports the planned purchase moved, with no second annuity added for the same money. A scenario where moving doesn't help keeps the planned purchase as entered.

**Acceptance Scenarios**:

1. **Given** a planned purchase whose move to the plan start date strictly raises the midpoint spend, **When** Optimize runs, **Then** its result reports that planned purchase moved to the plan start date, from the same account, at the planned price (or the most the account can pay then, if less: Q6), with the payment at today's rate for the age then.
2. **Given** that result, **When** the page puts it into the form, **Then** the same row (not a new one) shows the plan start as its purchase date and the new payment, with Paid with unchanged. No row is Already owned unless the scenario already held it that way or Optimize bought a new annuity of its own. The note names the change.
3. **Given** a planned purchase whose move doesn't raise the spend, **When** Optimize runs, **Then** the planned purchase is unchanged: same date, price, payment, type and COLA.
4. **Given** a planned Tax Deferred COLA purchase whose move would start payments before 59½, **When** Optimize runs, **Then** it doesn't weigh moving it.
5. **Given** a planned DIA, **When** Optimize runs, **Then** it never moves it (the owner's gate 3 decision).

---

### User Story 3 - The same protection for Brokerage and Roth purchases (Priority: P1)

A visitor plans a purchase paid with Brokerage or Roth money at a later date. Optimize's own after-tax purchases on the plan start date leave that money alone too.

**Why this priority**: It's the same double count on the after-tax side. Today it shows only when Optimize prefers after-tax money, but it's equally wrong.

**Independent Test**: Optimize a scenario with a planned Brokerage purchase (and separately a planned Roth purchase). Every after-tax size Optimize weighs for its own purchase, added to the planned prices, stays within what Brokerage nets plus the reachable Roth.

**Acceptance Scenarios**:

1. **Given** a scenario with a planned Brokerage purchase, **When** Optimize weighs after-tax sizes on the plan start date, **Then** none of them, added to the planned price, exceeds what Brokerage nets after its sale's estimated tax plus the reachable Roth.
2. **Given** a scenario with a planned Roth purchase, **When** Optimize weighs after-tax sizes on the plan start date, **Then** the Roth the planned purchase needs isn't counted as available to Optimize.

---

### User Story 4 - Money arriving later is counted once (Priority: P2)

A visitor expects money to arrive (say a rollover into Tax Deferred in year 3) and plans to buy an annuity with it from Tax Deferred in year 5. Optimize counts the arriving money toward that planned purchase. It doesn't weigh a later purchase of its own with the same money, and the planned purchase can draw on the arrival instead of locking up today's balance.

**Why this priority**: The owner asked that related cases be covered and confirmed the rule (Q2). It's less common than Story 1, but the same rule applies.

**Independent Test**: Optimize a scenario with a money-arriving row and a planned purchase from the account it lands in, dated after it lands. Optimize's purchase after that money arrives, added to the planned purchase, never needs more than the arrival plus the money left in that account. The plan-start sizes from that account count the arrival toward the planned purchase.

**Acceptance Scenarios**:

1. **Given** Tax Deferred 300,000, a Tax Deferred arrival of 500,000 at the end of year 3 and a planned 600,000 Tax Deferred purchase in year 5, **When** Optimize weighs plan-start Tax Deferred sizes for its own purchase, **Then** it weighs up to 200,000 (300,000 less the 100,000 of the planned price the arrival doesn't cover).
2. **Given** an after-tax arrival of 500,000 and a planned 250,000 Brokerage purchase on or after the date Optimize would buy after that arrival, **When** Optimize weighs buying after the arrival, **Then** it weighs at most 250,000.
3. **Given** a planned purchase from an account no money arrives into, **When** Optimize weighs buying after an arrival into another account, **Then** the planned purchase doesn't change what it weighs there.

---

### User Story 5 - The failing test comes first (Priority: P1)

Before any fix, the owner sees a test that reproduces the double-spend and fails on today's code. The failure is recorded. Then the fix makes it pass.

**Why this priority**: The owner made it a requirement, so a future change can't reintroduce the bug unnoticed.

**Independent Test**: The branch's history shows three things: a commit that adds the regression test and changes no product code, the recorded failure (test name and message) from running it on that commit, and a later commit with the fix after which it passes.

**Acceptance Scenarios**:

1. **Given** today's code, **When** the new regression test runs, **Then** it fails, and its name and failure message are recorded in the feature's task list and the PR description.
2. **Given** the fix, **When** `dotnet test MonteCarlo.sln` and the Node tests run, **Then** the regression test and every other test pass.

---

### Edge Cases

- A planned purchase dated on the plan start date itself: its price is set aside like any other, and there's no sooner date to move it to.
- Several planned purchases from one account: their prices add up. Money arriving counts only toward those dated after it lands. Optimize may move each one on its own; moving one releases only that one's money.
- Planned purchases that already need more than the account holds: Optimize weighs nothing of its own from that account. The planned purchases buy as much as the account can pay on their dates. A move to the plan start date buys at most what the account holds then.
- A planned DIA: never moved (the owner's gate 3 decision). Its money is still set aside like any planned purchase's.
- An annuity already owned takes no money, sets nothing aside and is never moved. It still counts toward the cap of three annuities.
- A scenario with no planned purchases: Optimize weighs exactly the sizes it weighs today, and its result, stream and step counts are unchanged byte for byte.
- A planned purchase dated after the plan ends can't be entered (it's refused), so it isn't considered.
- The Optimal page has no planned purchases, so its results are unchanged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Before any code fix, a regression test MUST be added that runs Optimize on the regression scenario (User Story 1). It asserts that the Tax Deferred money Optimize's own purchases spend on the plan start date, added to the planned purchase's price, never exceeds the Tax Deferred balance. It MUST fail on today's code. It MUST be committed on its own (no product code in that commit), and its name and failure message MUST be recorded in the feature's task list and the PR description. The commit may be pushed before the fix; the PR stays a draft until the fix passes.
- **FR-002**: The money a scenario's planned purchases will spend MUST be set aside from each account before Optimize weighs any purchase of its own from that account. That money is each planned price as entered, less money arriving into that account before the planned date (Q1).
- **FR-003**: The Tax Deferred sizes Optimize weighs for its own purchase on the plan start date MUST NOT exceed the Tax Deferred balance less what is set aside for planned Tax Deferred purchases.
- **FR-004**: The after-tax sizes Optimize weighs for its own purchase on the plan start date MUST NOT count Brokerage or Roth money set aside for planned Brokerage or Roth purchases.
- **FR-005**: The sizes Optimize weighs after money arrives MUST NOT count money set aside for the scenario's planned purchases from the account that money lands in (Q2). This replaces spec 008's rule that those purchases aren't subtracted, and the test that pins that rule changes with it.
- **FR-006**: Optimize MUST weigh moving each planned purchase to the plan start date, as Q6 limits it, and MUST make the move only when it strictly raises the midpoint spend (Q7). When it moves a planned purchase, it changes that purchase. It MUST NOT add a second annuity paid with the same money.
- **FR-007**: A planned purchase Optimize doesn't move MUST come out of Optimize unchanged: its account, date, price, payment, type and COLA. A moved one changes only its date and payment (and its price only when the account holds less on the new date, Q6).
- **FR-008**: Optimize's result MUST report every planned purchase it moved: which one, its old and new dates, its price and its new payment. It MUST never describe a planned purchase, moved or not, as Already owned (Q3).
- **FR-009**: The Scenario runner's hand-back MUST keep every row the scenario already held. A moved planned purchase is updated in its own row and stays planned from its account. Every other row is unchanged. No planned purchase comes back as Already owned. Balances are lowered only by a new annuity Optimize bought itself on the plan start date (Q8). The hand-off note names each moved purchase (Q10), in English and Spanish.
- **FR-010**: The cap of three annuities counts a moved planned purchase once (Q9).
- **FR-011**: When an account can't cover a planned purchase on its date, the planned purchase MUST buy as much as the account can pay (Q1). The engine already does this, and it MUST keep doing so. A planned purchase need not be bought in full in every market (Q4).
- **FR-012**: Tests MUST cover, beyond the regression scenario:
  - a planned Brokerage purchase;
  - a planned Roth purchase;
  - a planned purchase from the account a money-arriving row lands in, dated after it lands (both the plan-start sizes and the sizes after the arrival);
  - several planned purchases from one account;
  - planned purchases that already need the whole account;
  - a planned purchase Optimize moves sooner, and one it keeps;
  - a move that isn't weighed (a Tax Deferred COLA before 59½, and any planned DIA);
  - the hand-back keeping planned rows planned, updating a moved one in place, and never returning one as Already owned.
- **FR-013**: For a scenario with no planned purchases, Optimize's results, streamed events and step counts MUST be unchanged byte for byte. The Optimal page's results MUST be unchanged too.
- **FR-014**: The engine's financial math MUST NOT change. Planned purchases are still bought, on their dates, in the share each account can pay.
- **FR-015**: `dotnet test MonteCarlo.sln` and the Node tests (run from Git Bash) MUST pass after the fix, and CI MUST pass on the PR.

### Where the tests go

- `MonteCarloSimulation.Optimizer.Tests` (`OptimizerTests`): the sizes Optimize weighs (Tax Deferred, after-tax, after money arrives) with planned purchases in the template, the move of a planned purchase (made, kept, not weighed), and that the optimized plan never holds a planned purchase as owned. The regression test (FR-001) can live here, or in the endpoint tests below.
- `MonteCarloSimulation.Web.Tests` (`RunOptimizeEndpointTests`): Optimize through `POST /api/run/optimize` with a planned purchase in the request. Optimize's own plan-start purchase plus the planned prices fit each account, a moved purchase is reported as moved, and the result still equals `SpendingOptimizer.Optimize` on the same inputs.
- The Node tests (`tools/*/*.test.mjs`): the hand-back's annuity rows (FR-009), once the plan moves that logic into a script with no page access (Q5).

### Key Entities

- **Planned purchase**: a scenario's annuity bought on a set date from Tax Deferred, Brokerage or Roth, at a set price. It is always planned, never Already owned. Optimize may move it to the plan start date (Q6) and changes nothing else about it.
- **Money set aside**: per account, what the scenario's planned purchases from it will need, less money arriving into it before their dates. Optimize can't spend it on purchases of its own.
- **Optimize's own purchase**: a new annuity Optimize decides to buy, on the plan start date or after money arrives, from money not set aside.
- **Moved purchase**: a planned purchase Optimize moved to the plan start date because that strictly raised the spend. It is reported in the result and the hand-off note.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The regression test fails on today's code and passes after the fix. Both runs are recorded.
- **SC-002**: In every tested scenario, each purchase Optimize weighs of its own from an account, added to the money set aside there, stays within what that account holds (plus, for a purchase after money arrives, the money arriving there).
- **SC-003**: In the regression scenario, Optimize's own plan-start Tax Deferred purchase is at most 600,000. The plan it returns is run on 300 fixed markets at Optimize's spend. The planned purchase, on whichever date Optimize leaves it, is bought in full in more than 0 of them (today 0 of 300). Full purchase in every market is not required (Q4): a throwaway check of a 600,000 purchase beside a planned purchase left on its date bought the planned one in full in about 82-85% of markets, the rest falling short because of market losses and conversions.
- **SC-004**: In every tested case, 0 planned purchases come back as Already owned, from the Optimizer's result or the hand-back. 100% of the rows the scenario held before are still present: unchanged, or (for a moved purchase) changed only in date and payment.
- **SC-005**: In the tested scenario where moving a planned purchase sooner raises the spend, Optimize moves it and adds no second annuity for the same money. In the tested scenario where it doesn't, the planned purchase is unchanged.
- **SC-006**: Scenarios without planned purchases give byte-identical Optimize results and streams before and after the fix, and the Optimal page's results are unchanged.
- **SC-007**: The whole test suite passes and CI is green on the PR.

## Assumptions

- The fix belongs to the Optimizer's choices and to the page's hand-back. The engine's math stays as it is (constitution II). The Strategy Lab never passes purchase options, so it isn't rerun.
- "Price as entered" is the planned investment amount in the scenario. Its growth until the planned date isn't predicted (Q1).
- Money arriving counts toward a planned purchase only when it lands in that purchase's account before the purchase's date: after-tax money in Brokerage, Tax Deferred money in Tax Deferred.
- Optimize's own purchases keep their other rules: sizes in 100,000 steps, the cap of three annuities, the COLA's 59½ rule for Tax Deferred money, and keeping a purchase only when it raises the spend.
- A moved planned purchase is priced like Optimize's own purchases: today's SPIA rate for the household's age on the new date, a man's rate unless the visitor may choose (Pro), with the COLA's first-year factor when it has the COLA.
- New visible text (the hand-off note's sentence for a moved purchase) gets its Spanish, and the review sheet is regenerated.
- Out of scope (the owner's gate 3 decision, "leave Gordon out"): Gordon's messages. Gordon keeps reporting Optimize's own purchases as today and says nothing about a moved planned purchase.
- Out of scope (Q4): protecting a planned purchase's money from the app's conversions and from market losses before its date. A planned purchase may be bought only in part in weak markets. A follow-up issue can take this on if the owner wants.
