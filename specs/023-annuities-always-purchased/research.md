# Research: Annuities are always bought from the user's money

Each entry gives the decision, why it was chosen, and what else was considered. Facts about today's code come from reading `master` at 2a7afcc.

## R1. How the engine pays an After-tax purchase

**Decision**: `PurchaseSource.AfterTax` takes the price grown to year end (`price × (1 + rate × FractionAfter)`, as today) from two places:
- first from Brokerage, up to `Brokerage × (1 − 0.20 × gainFraction)` (today's room kept for the sale's own gains tax);
- then from `EligibleRoth` (only basis before 59½).

The share bought is `(fromBrokerage + fromRoth) ÷ needed`, clamped to 0 to 1. Only the Brokerage part realizes gains, and those are taxed later in the year by `PayGainsTax`, unchanged. `RunYearDetail` gains `AnnuityPurchaseFromRoth`, the year's Roth part, so the year table can say what Roth paid.

**Rationale**: This is the owner's rule (spec Clarifications: Brokerage first, Roth for the rest, Roth tax-free like basis). It reuses today's Brokerage and Roth branches as they are, so a purchase Brokerage covers alone gives exactly today's numbers.

**Alternatives considered**: Roth first (rejected: the owner said Brokerage first, and Roth grows tax-free, so it's worth keeping). Splitting by balance share (rejected: not what the owner described).

## R2. Removing Already owned from the engine

**Decision**:
- `Annuity.Purchase` becomes a `required PlannedPurchase` (non-nullable).
- `RetirementTimeline.Build` drops the owned branch: whenever there are annuities, `Planned` is set and every annuity's income goes into `PlannedYear.Income`.
- `RetirementYear`'s owned-only fields (`AnnuityPayments`, `AnnuityIncome`, `AnnuityTaxable`, `AnnuityIncomeEach`) are removed. `RunSimulator` adds income from `shares` alone, and `Purchases.For` builds the report from `Planned`.

**Rationale**: The owner chose "remove it everywhere" (spec Clarifications). With no owned annuities, the owned fields would always be zero, so keeping them would be dead code. Runs without annuities don't touch these paths (`Planned` stays null and `shares` stays null), so they stay bit-identical.

**Alternatives considered**: Keeping the owned path for tests only (rejected by the owner).

## R3. The Optimizer's plan-start purchase

**Decision**: `AnnuityPurchase.Apply(template, options, amount, cola, funding)` returns a copy of the template with its balances unchanged and one more annuity:
- `FirstPayment` = the Retire On date;
- `Basis` = 0 for Tax Deferred money, or `amount` for after-tax money;
- `Purchase = new PlannedPurchase(RetirementDate, TaxDeferred | AfterTax, amount)`.

This mirrors `ApplyArrival`. `ApplyArrival` maps after-tax money to `AfterTax` (Brokerage, then Roth) instead of `Brokerage`.

On the Retire On date, `FractionAfter` equals the year's `Fraction`. So buying in full takes exactly what an up-front deduction grown by the year's return would: the purchase still happens before the year's withdrawals, RMD and conversion. What differs from today:
- a market where the money is short buys only part of the annuity;
- an after-tax purchase's Brokerage gains tax is paid in the run, at the year's real income, instead of an up-front estimate.

**Rationale**: This is the owner's answer to the first clarify question, and principle II (one engine).

**Alternatives considered**: Keeping the up-front deduction (rejected by the owner).

## R4. Sizing the after-tax candidates

**Decision**: `AfterTaxAmounts` sizes up to `Brokerage × (1 − 0.20 × gainFraction) + Roth basis + (Roth gains if 59½ on the Retire On date)`, from the money `SetAside` leaves, in `Step` multiples. `Amounts` (Tax Deferred) is unchanged. `Candidates` is unchanged otherwise (same kinds, same COLA rules), so `TotalSteps` and the finalist counts stay the same.

**Rationale**: A candidate the engine can buy in full in every market where the balance holds. Today's cap (what Brokerage nets after its estimated tax, plus Roth) was built for the up-front sale, which no longer happens.

**Alternatives considered**: Keeping `BrokerageNetCapacity`. Rejected: the engine's room rule is the 20% top rate, so sizes near the cap would be bought only in part in every market.

## R5. Setting aside a scenario's own after-tax purchases (#151)

**Decision**: `SetAside` treats an `AfterTax` planned purchase like today's Brokerage one:
1. first, after-tax money arriving on or before its date;
2. then Brokerage (basis and gain in proportion);
3. then Roth, with today's Roth rule: basis first before 59½ on the purchase date, gains first after.

A `TaxDeferred` purchase is unchanged.

**Rationale**: It keeps #151's "never spend a planned purchase's money twice" with the new pool.

## R6. What the decision reports

**Decision**: `AnnuityPurchaseDecision.Source` (an `AnnuitySource` with per-account amounts and `BrokerageSaleTax`) is replaced by `Funding` (`AnnuityFunding`: `TaxDeferred` or `AfterTax`). `AnnuitySource` and `AnnuityPurchase.Source` are removed. Arrival purchases carry `Funding` too. JSON: `purchase.funding` replaces `purchase.source.funding`, and `purchase.source` goes away.

**Rationale**: Nothing is taken in advance any more, so there is no per-account amount to report. What each market took shows in the runner's year tables.

**Alternatives considered**: Keeping `AnnuitySource` with zeros (rejected: it would be a misleading shape).

## R7. The server's annuity request

**Decision**:
- `PaidWith` accepts `taxDeferred` and `afterTax` (case-insensitive). Anything else, including missing, `owned`, `brokerage`, `roth` and `arrival1`-`arrival3`, is a 400 on `annuities[i].paidWith` with "Must be Tax Deferred or After-tax."
- The purchase date is checked for every row (required, from the plan start to before the plan ends), and so is a positive investment.
- `TaxDeferred` (the owned box) and `EarliestDiaStart` go away; an unknown `taxDeferred` JSON field is ignored.
- The COLA-before-59½ rule applies to every Tax Deferred row.

**Rationale**: FR-005. The app isn't released, so there is no compatibility window.

## R8. The pages

**Decision**:
- **Runner rows**: Paid with offers Tax Deferred (default) and After-tax. The Purchase date always shows, its default the plan start date (`fillPurchaseDefault`, #149), and the owned checkbox (`.annuity-tax-owned`) is removed. A DIA's start uses the planned range only.
- **Runner hand-offs** (`applySimulatorHandoff`, `applyOptimizeResult`): the balances aren't lowered. The plan-start purchase becomes a row with `paidWith` from `funding` and `purchaseDate` = the plan start date. The sale-tax note goes, and the note names the money and date (`runner.handoff.*` wording).
- **Optimal page**: `applyPurchase` no longer changes balance fields. The three purchase notes are removed; `bought`/`taken` add-back in `readRequest` is removed. The Annuity tab shows "Paid with" (Tax Deferred / After-tax) and the purchase date, and Remove still clears the tab.
- **Shared links**: `paidWith` letters `t` (Tax Deferred) and `a` (After-tax). `b`/`r` decode as `a`; `o` and `1`-`3` drop that annuity (FR-012: no special handling beyond keeping the page from sending a request the server refuses). The format version stays 4: its field order is unchanged.
- **Gordon**: `gordon.optimized.annuity`/`annuityAfterTax` say the annuity is bought on the plan start date with that money. The example's comment and report stop saying the balances shrink.
- **Results**: the annuity summary line and More detail name the money and date for every annuity (`runner.annuityLine` reworded). The year table's purchase note names Tax Deferred or After-tax, plus the Roth part when there is one.

**Rationale**: FR-001 to FR-016.

## R9. Measuring

**Decision**:
- Optimal defaults: rerun through the local web app (Release, Plus visitor). Record the new decision (amounts, payments, 82.5% spend before and after each purchase) and the run time, fastest of 12 alternated with `master`'s build.
- Update CLAUDE.md's figures (the $6,314/mo, $7,995 → $8,715 → $9,098 sentence, the $900k Brokerage example and its estimated tax) with the new figures, and drop the up-front-estimate wording.
- Bit-identical checks: seeded `MonteCarloEngine` runs without annuities and with a Tax Deferred planned purchase, compared before and after; `EngineFingerprint` unchanged.

**Rationale**: FR-009 and the CLAUDE.md rule that speed and structural changes keep results bit-identical where they should.
