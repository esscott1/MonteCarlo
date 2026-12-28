# Research: keep or replace a planned purchase

## R1. The failing test (FR-001)

**Decision**: `OptimizeWithAPlannedTaxDeferredPurchase_NeverStarvesIt` in `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`.
- **Setup**: post the runner's defaults plus a planned 400,000 Tax Deferred SPIA on 2030-01-01 (plan start 2027-01-01) to `POST /api/run/optimize` as a Plus visitor (`PlusAppFactory`, `TestSpiaRates.Use`).
- **What it adds up**: the result JSON, per account:
  - Optimize's plan-start purchase from `optimum.purchase.source`;
  - each arrival purchase from its account;
  - the planned rows not listed in `optimum.replacedPurchases`.

  It reads them with `TryGetProperty`, so the file compiles on today's code.
- **Assertion**: each account's total is at most its balance plus money arriving into it before those dates.

Today it's 1,400,000 against 1,000,000 of Tax Deferred, so it fails.

**Why JSON at the endpoint**: a test reading a new C# property wouldn't compile on today's code, and a compile error isn't a failing test.

## R2. Keep reuses the sizing code

**Decision**: the sizes come from a copy of the template with the planned prices off its balances (`SetAside`). `Amounts`, `AfterTaxAmounts` and `Source` read the copy, and `Apply` changes the real template.

**Why**: the screen, finalists and full searches stay exactly as they are. Only the money they may use shrinks. An after-tax purchase pays Brokerage first, then Roth (`Source`), so it must see what's left in each.

**Rejected**: subtracting a total from the size limit only. An after-tax purchase could still draw a planned Brokerage purchase's money while Roth had room.

## R3. Replace reruns today's search

**Decision**: for each planned purchase, by date, rerun today's search (a plan search, then the purchase stages) on the template without it, and keep it only on a strictly higher midpoint spend.

**Why**: it's the owner's rule as stated, with no new kind of search. "Replace with nothing" (QD) falls out when the rerun buys nothing.

**Rejected**: weighing every keep/replace combination (up to 8 runs with three planned purchases). QC chose one at a time.

## R4. Steps and byte identity

**Decision**:
- **Steps**: added only when the template holds planned purchases, counted on the upper bound (the template without any planned purchase). Unused steps are reported at once.
- **New result field**: `ReplacedPurchases` is null unless one was replaced (`JsonIgnore(WhenWritingNull)`), so other results serialize as before.

**Check**: hashes before and after (T005, T020):
- the NDJSON of `POST /api/run/optimize` for the runner's defaults without annuities;
- the same with a Tax Deferred money-arriving row;
- the same with an already owned annuity;
- `POST /api/optimal` with its defaults.

## R5. No Strategy Lab rerun

The lab never passes purchase options and uses no annuities, and Core is unchanged. Model Info is unaffected.
