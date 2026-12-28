# Feature Specification: Optimize keeps or replaces a planned annuity purchase, and never hands back one it starved

**Issue**: #151 (https://github.com/esscott1/MonteCarlo/issues/151)

**Feature Branch**: `feature/151-optimize-planned-purchase`

**Created**: 2026-12-27 (cut down the same day at the owner's request)

**Status**: Approved by the owner (gate 2, 2026-12-27)

**Input**: The owner's request (2026-12-27), filed as bug #151.
- **The bug**: on the Scenario runner, a scenario plans an annuity bought with Tax Deferred money 3 years after the plan start. Pressing **Optimize** buys a new annuity right away with that Tax Deferred money and hands the scenario back with the planned annuity still in it, though it can no longer be bought. The money is used twice.
- **The test MUST be written first and fail before any code change is made to fix it.**
- **The scope** (the owner, "yes, cut #151 down to that"): for each planned purchase, Optimize keeps it, with its money set aside, or replaces it with its own purchase and removes the row, whichever lets the plan spend more. It never hands back a planned row that can't be bought.

## What happens today

Checked in the real app on 2026-12-27, on `master`'s code, in headless Chrome as a Plus visitor:
- **The scenario**: the runner's defaults (plan start January 1, 2027; Tax Deferred 1,000,000) plus a planned SPIA of 400,000 paid with Tax Deferred money on January 1, 2030. Then Optimize.
- **What Optimize bought**: an annuity of 1,000,000 with Tax Deferred money, added as a new Already owned row, which took Tax Deferred to 0. It also planned an annuity of 1,000,000 from Brokerage for January 1, 2038, after the money arriving in year 10.
- **The 400,000 row** stayed on the Annuity tab unchanged, so it looks like an annuity that pays. It paid nothing in all 20 runs: the summary said "Bought in full in 0 of 20 runs; 20 fell short before buying it." The owner found this misleading.

A throwaway test against the Optimizer on 2026-12-27 showed the cause:
- Optimize's Tax Deferred sizes run up to the whole Tax Deferred balance, ignoring the planned purchase. With a planned purchase of 800,000 it still bought 1,000,000.
- The plan it hands back bought the planned purchase in full in 0 of 300 markets. Without Optimize's purchase, it bought it in full in 300 of 300.
- The engine never spends a dollar twice: on the planned date it buys only the share the account can still pay, here none.
- The same gap exists for Brokerage and Roth sizes, and for Optimize's purchases after money arrives, which don't subtract the scenario's planned purchases from that account (spec 008's rule).

Where in the code:
- `MonteCarloSimulation.Optimizer/AnnuityPurchase.cs`: `Amounts` (`:31-32`) and `AfterTaxAmounts` (`:35-43`) size against whole balances; `ArrivalOpportunities` (`:79-101`) doesn't subtract planned purchases.
- `SpendingOptimizer.cs`: `Purchases` (`:145-171`), `BuyOnRetireOn` (`:296-333`) and `BuyWithArrival` (`:340-376`).
- `MonteCarloSimulation.Core/PurchaseYear.cs:24-57` (`Buy`, the share bought).
- `MonteCarloSimulation.Web/wwwroot/app.js`: `applyOptimized` (from `:1988`) keeps the scenario's rows as they are.

## Clarifications

### Session 2026-12-27

- **The owner's narrowing (latest; this spec follows it)**: "yes, cut #151 down to that." Optimize keeps or replaces each planned purchase, by the midpoint spend, and never hands back a planned row that can't be bought. The hand-off note says when it replaced one. A test that no row Optimize hands back is starved comes first.
- **Dropped from #151**, each of which can be its own issue later:
  - removing Already owned from the app;
  - Optimize changing a planned purchase's date or amount;
  - splitting purchases by account.

  Optimize's own plan-start purchase keeps coming back as today: a row marked Already owned, with the balance it was paid from lowered.
- **Earlier answers that still stand**:
  - **Q1** (the owner): "price as entered, if there isn't enough money then purchase as much as possible." The money set aside is the planned price as entered, less money arriving into that account before the purchase's date. Growth, withdrawals and conversions before the date aren't predicted.
  - **Q4** (the owner): "the planned purchase does not have to be purchased in every market." Market losses and the app's conversions can still shrink the account before the date. A kept purchase then buys as much as it can. Since gate 4's first review this holds only below the line set by QE: a kept purchase must be bought in full in at least 82.5% of Optimize's markets, and Q4 covers the other markets.
  - **Q5** (accepted): the hand-back's row logic is tested with the Node tests, with no browser test, plus the browser check.
  - **"Leave Gordon out"** (the owner, gate 3 of the first design): Gordon's messages are out of scope.
- **Superseded**:
  - the first design's Q2, Q3 and Q6-Q10 (moving a planned purchase to the plan start, and the Already owned rules for it);
  - the "don't move DIAs" decision (nothing is moved now);
  - the scope change that removed Already owned from the app, with its O1-O13.

### The owner's answers (QA-QD)

The owner accepted every recommended answer and approved the spec ("accept the recommended answers for QA to QD, spec approved", 2026-12-27).

- **QA**: Does keep-or-replace also cover planned purchases from Brokerage and Roth, and money set aside from what arrives (so Optimize's purchases after money arrives leave a kept planned purchase's share)? → **Yes, the same rule for every account and for both of Optimize's purchase stages.** (accepted by the owner) Otherwise the same double spend stays possible there.
- **QB**: On a tie in the midpoint spend, keep or replace? → **Keep the planned purchase as entered.** (accepted by the owner) Optimize changes the visitor's plan only when that strictly helps.
- **QC**: With several planned purchases, how are they decided? → **One at a time, by purchase date, each against the plan as decided so far.** (accepted by the owner) It's at most three decisions, and each is the same keep-or-replace choice.
- **QD**: If removing a planned purchase helps but Optimize buys nothing in its place, what happens? → **Remove it anyway, and the note says the plan spends more without it.** (accepted by the owner) That's "replace" with nothing.

### Session 2026-12-27 (gate 4, first review)

The browser check of the first build showed the owner's scenario keeping the planned 400,000 Tax Deferred purchase for 2030, bought in full in 0 of 20 runs: the app's withdrawals and Roth conversions spend the rest of Tax Deferred before 2030. Optimize with one planned purchase took 2.26× its time before the change.

- **The owner's decision** (verbatim): "only keep the planned purchase if it actually gets bought, accept 2.26×"
- **QE** (the rule, as put to the owner): Optimize keeps a planned purchase only if, on Optimize's own markets with the kept plan, it's bought in full in at least 82.5% of them. Otherwise keeping isn't available for it, and it's replaced: Optimize buys in its place, or removes it when buying nothing does better. "The kept plan" is the plan as decided so far with that purchase kept, at its recommended Social Security start, withdrawal order, conversion line and midpoint spend; "Optimize's markets" are the seeded paths its search used. It supersedes "a kept purchase need only be bought in some market" (User Story 2, SC-003). QB's tie rule still applies among purchases that can be kept.
- **SC-005**: the owner accepted 2.26× as this feature's limit, in place of 2×.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The failing test comes first (Priority: P1)

Before any fix, a test reproduces the owner's scenario and fails on today's app. Its failure is recorded, then the fix makes it pass.

**Independent Test**: A commit with only the test, its recorded failure, and a later commit after which it passes.

**Acceptance Scenarios**:

1. **Given** today's code, **When** the test runs, **Then** it fails, and its name and message are recorded in the task list and the PR description.
2. **Given** the fix, **When** every suite runs, **Then** it passes with all the others.

---

### User Story 2 - Keep a planned purchase, with its money set aside (Priority: P1)

The visitor's planned purchase is the better choice. Optimize keeps it and buys only with what's left: in the owner's example, at most 600,000 of Tax Deferred. The planned row comes back unchanged and is bought.

**Independent Test**: Optimize a scenario where keeping wins. The planned row comes back unchanged. Optimize's own purchases from that account, added to its price, fit the account.

**Acceptance Scenarios**:

1. **Given** the owner's scenario with keeping the better choice, **When** Optimize runs, **Then** its own Tax Deferred purchase is at most 600,000, and the planned 400,000 row comes back unchanged.
2. **Given** that hand-back, **Then** the planned purchase is bought in full in at least 82.5% of Optimize's own markets (QE). Below that it isn't kept. Full purchase in every market isn't required (Q4).
3. **Given** the owner's scenario (a planned 400,000 Tax Deferred SPIA on January 1, 2030, which the plan's withdrawals and conversions leave unpaid in most markets), **When** Optimize runs, **Then** that row doesn't come back kept (QE).

---

### User Story 3 - Replace a planned purchase with Optimize's own (Priority: P1)

Optimize's own plan-start purchase, using the planned purchase's money, lets the plan spend more. Optimize removes the planned row and buys its own. The note says so, for example: "Replaced your 400,000 annuity planned for January 1, 2030 with a 1,000,000 annuity bought now." The note is in English and Spanish.

**Independent Test**: Optimize a scenario where replacing wins. The planned row is gone, Optimize's purchase is added as today, and the note names the replacement.

**Acceptance Scenarios**:

1. **Given** a scenario where replacing has the higher midpoint spend, **When** Optimize runs, **Then** its result reports the planned purchase replaced, and the hand-back removes that row.
2. **Given** that hand-back, **Then** the note names the replaced purchase (its price, account and date) and what Optimize bought instead.

---

### User Story 4 - Several planned purchases, and other accounts (Priority: P2)

Each planned purchase is kept or replaced on its own (QC), whether it's paid from Tax Deferred, Brokerage or Roth, and whether Optimize's competing purchase is on the plan start date or after money arrives (QA).

**Independent Test**: Scenarios with two planned purchases from one account, a planned Brokerage purchase, a planned Roth purchase, and a planned purchase from the account a money-arriving row lands in. Each comes back kept (its money fits) or replaced (removed and noted).

**Acceptance Scenarios**:

1. **Given** any tested scenario, **When** Optimize returns, **Then** in every account the prices of the kept planned purchases plus Optimize's own purchases fit the plan-start balance plus money arriving before their dates.

---

### User Story 5 - Scenarios without planned purchases don't change (Priority: P1)

**Independent Test**: Optimize's results, streams and step counts for scenarios without planned purchases are byte-identical before and after the change.

---

### Edge Cases

- **A planned purchase that the entered balances already can't cover in full**, before Optimize buys anything: it can't be bought in full in any market, so it isn't kept (QE). It's replaced by Optimize's purchase, or removed.
- **A planned purchase dated on the plan start date**: the same rule applies.
- **A planned DIA**: the same rule. Replacing removes it, and Optimize's own purchase is a SPIA as today.
- **A scenario already holding three annuities**: replacing one frees a slot for Optimize's own purchase. Keeping all three leaves no slot, as today.
- **The Optimal page** has no planned purchases, so it's unchanged.
- **Free visitors** can't hold annuities, so nothing changes for them.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Before any fix, add a test that runs Optimize on the owner's scenario and checks that no planned row it hands back is starved: in each account, the kept planned prices plus Optimize's own purchases fit the plan-start balance plus money arriving before their dates. It MUST fail on today's code and be committed alone, with its failure recorded.
- **FR-002**: For each planned purchase, Optimize MUST weigh both outcomes and keep the one with the higher midpoint spend (ties per QB, several purchases per QC):
  - **keep**: its price is set aside from its account (Q1), and Optimize's own purchases use only what's left;
  - **replace**: the planned purchase is removed and its money is free for Optimize's own purchases.
- **FR-003**: Optimize's result MUST report each planned purchase it replaced: which one, and what it bought instead, or nothing (QD).
- **FR-004**: The hand-back MUST keep a kept planned row unchanged and remove a replaced one. It adds Optimize's own purchases as today. The hand-off note names each replacement, in English and Spanish.
- **FR-005**: Optimize MUST never hand back a planned row whose money its own purchases took.
- **FR-006**: For scenarios without planned purchases, Optimize's results, streamed events and step counts MUST be byte-identical. The engine's math MUST NOT change.
- **FR-007**: Tests MUST cover keep, replace, the tie (QB), several planned purchases, a Brokerage and a Roth planned purchase, a planned purchase beside money arriving (QA), and the hand-back's rows and note.
- **FR-008**: Every suite passes, and CI is green on the PR.
- **FR-009** (QE): Optimize MUST keep a planned purchase only when, with the plan as decided so far keeping it, at its recommended claiming age, order, conversion line and midpoint spend, the engine buys it in full on its date in at least 82.5% of the search's seeded paths. Otherwise it MUST replace it, whatever the spends: with Optimize's own purchases, or with nothing. Its result reports that share for each replaced one, and the note says when one was replaced because it wasn't bought often enough. Core doesn't change: the share is read from full engine runs (`AnnuityPurchaseShareEach`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The FR-001 test fails on today's code and passes after the fix.
- **SC-002**: In every tested scenario, 0 planned rows come back starved: the kept planned prices plus Optimize's purchases fit each account.
- **SC-003**: Every kept planned purchase is bought in full in at least 82.5% of Optimize's own markets (QE, superseding "at least one of 300 fixed markets"). In the owner's scenario the 2030 row is replaced or removed, not kept. A replaced one is no longer in the plan.
- **SC-004**: Scenarios without planned purchases give byte-identical Optimize results and streams.
- **SC-005**: With one planned purchase, Optimize takes at most 2.26× its time on the same scenario before the change (the owner accepted 2.26×, QE session; first 2×), measured through the local web app (Release, as a Plus visitor, fastest of 8 alternated runs). A rise above about 2.5× is reported to the owner, not fixed by changing the rule.

## Assumptions

- The fix is in the Optimizer's choices and the page's hand-back. Core's math is unchanged, and the Strategy Lab (which passes no purchase options) isn't rerun.
- Optimize's own purchases keep their rules: sizes in 100,000 steps, at most three annuities, the COLA's 59½ rule, and keeping a purchase only when it raises the spend.
- New visible text gets its Spanish, and the review sheet is regenerated.
- Out of scope: Gordon's messages, removing Already owned, changing a planned purchase's date or amount, splitting purchases by account, and protecting planned money from conversions or market losses (Q4). A purchase those leave unbought in more than 17.5% of markets isn't kept (QE).
