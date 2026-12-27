# Research: Every annuity is a funded, dated purchase, and Optimize never spends its money twice

Decisions behind [plan.md](plan.md). Each says what was chosen, why, and what else was weighed. The spec's answers (Q1-Q5, O1-O13) are the owner's; these decisions only carry them out.

## R1. Where the regression test lives, and how it fails without new API (FR-001)

**Decision**: An endpoint test in `MonteCarloSimulation.Web.Tests/RunOptimizeEndpointTests.cs`, `OptimizeWithAPlannedTaxDeferredPurchase_SpendsTheTaxDeferredMoneyOnce`. It posts the runner's defaults plus a planned 400,000 Tax Deferred SPIA dated January 1, 2030 to `POST /api/run/optimize` as a Plus visitor (`PlusAppFactory`, `TestSpiaRates.Use`), reads the `result` event as JSON, and adds up:
- Optimize's own Tax Deferred purchases: `optimum.purchase` and each `optimum.arrivalPurchases[i]` whose `source.funding` is `TaxDeferred` (today's field, kept);
- each planned Tax Deferred purchase as Optimize leaves it: the request's price, replaced by `optimum.plannedChanges[i].newPrice` when that list (new, so absent today) names it, or dropped when it says removed.

It asserts the total is at most the Tax Deferred balance plus money arriving into Tax Deferred, with a message naming both figures.

**Why**: It must compile and fail on an assertion against today's code. Reading JSON with `TryGetProperty` uses no type that doesn't exist yet, so the same test file runs unchanged before and after the fix. Today the reproduction buys 1,000,000 with Tax Deferred money beside the 400,000 planned, so the total is 1,400,000 against 1,000,000 and it fails.

**Alternatives**: An Optimizer test reading `SpendOptimum.PlannedChanges` wouldn't compile on today's code: a compile error isn't the failing test the owner asked for. Reflection would work but reads worse than JSON, which is also exactly what the page receives.

## R2. Optimize's own plan-start purchase is a planned purchase (O3, O4, FR-009)

**Decision**: `AnnuityPurchase.Apply(template, options, amount, cola, account)` adds `Annuity { Purchase = new PlannedPurchase(RetirementDate, account, amount), FirstPayment = RetirementDate, Basis = account == TaxDeferred ? 0 : amount, ... }` and leaves every balance as entered. `AnnuityCandidate` gains `Account` (`PurchaseSource`). Its `Funding` is derived (Tax Deferred, or after-tax for Brokerage and Roth) and still decides the finalist kinds, so finalist and step counts are computed as before (R6).

Sizes:
- Tax Deferred: steps up to the Tax Deferred balance less what's set aside for planned Tax Deferred purchases (R3).
- Brokerage: steps up to `Brokerage × (1 − 0.20 × gainFraction)` less the Brokerage set aside. That's the room `PurchaseYear.Buy` keeps for its sale's tax, so a size weighed is bought in full on the plan start date.
- Roth: steps up to what's eligible on the plan start date (basis, plus gains at 59½ or older) less the Roth set aside.

`AnnuityPurchase.Source` and its `GrossUpBrokerageSale` estimate go, and so do `AfterTaxAmounts`' combined Brokerage-plus-Roth capacity. The decision's `source` keeps its JSON shape (funding, every amount 0, as an arrival purchase's already is), and a new `account` says which balance pays.

**Why**: The engine then measures exactly what the runner will run (O3). For Tax Deferred, `PurchaseYear.Buy` on the plan start date takes `price × (1 + rate × FractionAfter)` with `FractionAfter` equal to year 0's fraction, so what's left is `(balance − price) × (1 + rate × fraction)`: the same as lowering the balance up front, up to floating-point rounding. The RMD base already leaves the transfer out. For Brokerage the engine's tax comes after the year's withdrawals and conversion, which is exact. One planned row has one account (O4).

**Alternatives**: Keeping the up-front lowering inside the Optimizer and only handing back a planned row. That measures one plan and hands back another whenever Brokerage pays. Rejected by O3.

## R3. Money set aside (Q1, Q2, FR-008)

**Decision**: `AnnuityPurchase.SetAside(template)` goes through the planned purchases by date, then by list order. Each draws first from money arriving into its account before its date (latest arrival first; an arrival counts when its `MoneyArrival.PurchaseDate` is on or before the planned date; after-tax rows land in Brokerage, Tax Deferred rows in Tax Deferred, nothing lands in Roth), then from the account's plan-start balance. It returns what's set aside from each account's plan-start balance and from each money-arriving row. Growth, withdrawals and conversions aren't predicted (Q1).

It's used three ways:
- the plan-start sizes (R2) subtract the plan-start set-aside;
- `ArrivalOpportunities` caps each row's `Available` at its amount less what's set aside from that row, which replaces spec 008's "not subtracted" rule (Q2) and the test at `OptimizerTests.cs:1021-1033`;
- the judge stage (R4) works out each planned purchase's spare money with the others' set-aside.

A template without planned purchases sets aside nothing, so its sizes and opportunities are today's (apart from R2's Brokerage room and one-account sizes).

## R4. Judging planned purchases (O5-O8, FR-007, FR-010)

**Decision**: a new stage, `SpendingOptimizer.JudgePlanned`, inside `Purchases` after the plan as entered is searched and before `BuyOnRetireOn`. Being inside `Purchases`, `ChooseMix` runs it at the chosen mix too.

For each planned annuity, by purchase date then list order, against the plan as judged so far:
1. **Choices** (`AnnuityPurchase.PlannedChoices`):
   - Dates, SPIAs only: the plan start date, January 1 of each year from the plan's second calendar year through 5 years after the planned date, and the planned date itself. Never on or after the plan's end. A DIA keeps its date. A Tax Deferred COLA SPIA skips dates before 59½ (`Annuity.ColaAllowedFromTaxDeferred`). A new date needs a rate for the age on it (`AnnuityPurchaseOptions.PlannedRates`, R5); a date without one is skipped.
   - Amounts at each date: 100,000 steps up to that date's spare money (the account's plan-start balance, plus arrivals into it before the date, less what the other planned purchases need there; for Brokerage, with the tax room of R2), plus the entered price. Amount 0 means remove, weighed once.
   - The choice equal to the entered purchase is the baseline, not a choice.
   - Payment: at the planned date, the entered payment scaled by `newPrice / price`, so the visitor's rate is kept. At a new date, `MonthlyPayment(rate(date), price, cola)`. The account, type, COLA and basis rule stay.
2. **Screen**: every choice once per path at each claiming age, at the current plan's midpoint spend (the generic form of today's `ScreenPurchases`), ranked by survivors, then after-tax money left.
3. **Search**: the top `PurchaseFinalists` (2) in full.
4. **Keep**: the best finalist replaces the planned purchase only when its midpoint spend is strictly higher than the current plan's (O7). Between finalists: the higher spend, then more money left, then the smaller change (same date before a new date, then the smaller price difference).

A changed purchase keeps its slot. A removed one frees it, so Optimize's own stages may then run (O8, R6).

**Why**: It reuses the purchase machinery the owner already trusts (screen, then a full search of a few, kept only on a strictly higher spend). The grid stays bounded: at most about 12 dates × (spare ÷ 100,000 + 2) choices per purchase, each screened with one run per path.

**Alternatives**:
- A full search of every choice: about 9 × choices full searches per purchase, far over O11's 2× limit.
- Judging after Optimize's own purchase: its purchase could then hold money a better planned date needed. Judging first, then sizing Optimize's purchases from what's left, is what O3's answer ("judge, then never use money a kept planned purchase needs") implies.

## R5. Rates for a moved purchase (O6)

**Decision**: `AnnuityPurchaseOptions.PlannedRates`, an `IReadOnlyDictionary<DateOnly, double>?`, holds today's payout per 100,000 at the household's age on each date the judge stage may use: the plan start date and every January 1 inside the plan. `OptimalRequest.PurchaseOptionsAt` gains a `plannedDates` argument. `RunRequest`/`Program.cs` pass the plan's dates only when the request holds a planned SPIA. Ages outside 55-80 give no entry. Like the plan-start rate, it's a man's rate unless a Pro visitor may choose. The runner's Optimize always asks for a man's.

**Why**: The Optimizer stays free of the rate index (it only reads numbers), as it already does for `ArrivalRates`. Building the dictionary only for planned SPIAs leaves other requests' options as they are.

## R6. Steps known before the run (O11)

**Decision**:
- **Judge stage**: `1 + 2 × ages` for each planned annuity in the template. Every planned annuity has at least the removal choice. When fewer than two finalists exist, the missing steps are reported at once.
- **Own plan-start stage**: counted, as today, from `Candidates`' kinds and screen, but on an upper-bound view: the plan-start set-aside taken as zero, and the cap counted without the template's planned annuities (any could be removed). At run time, after judging, the real candidates are used. Kinds or a whole stage that turn out absent report their steps at once (`progress.Done(n)`), the pattern the cap already uses.
- **Arrival stages**: the same upper bound (no set-aside).

A template without planned purchases gets exactly the counts its candidates give, with no judge stage. The progress bar ends at its total either way.

**Note for the owner**: R2's one-account sizes (O4) and Brokerage tax room (O3) can, in edge cases, change whether an after-tax kind exists at all, so a scenario without annuities could take a different number of steps from today. The kinds are still grouped as Tax Deferred or after-tax, level or COLA, so the Optimal page's defaults and common households keep their counts. See plan.md, "Needs the owner".

## R7. The page's hand-back as a DOM-free script (Q5, FR-011)

**Decision**: a new `wwwroot/handoff-annuities.js` (`window.HandoffAnnuities`, no DOM, no text). Its input is the request's `annuities` (the rows as entered), the optimum's `plannedChanges` and `purchases` (Optimize's own, with `account`, `purchaseDate`, `arrivalIndex`), and the plan start date. Its output is the rows to fill, in order, each tagged `kept`/`changed`/`added`, plus the facts for the note (O9). It's loaded before `app.js`. `tools/handoff-annuities/handoff-annuities.test.mjs` tests it. `app.js`'s `applyOptimized` uses it and no longer lowers any balance (`Inputs.purchaseTaken` goes).

**Why**: Q5's accepted answer. It mirrors `run-sort.js`/`scenario-link.js`, which the Node tests already cover without a browser.

## R8. Removing Already owned from the page, the API and links (FR-002 to FR-006, O1, O12)

**Decisions**:
- **Server**: `AnnuityRequest.ParsedPaidWith` accepts only `taxDeferred`, `brokerage`, `roth`. Missing, empty or `owned` is a 400 on `annuities[i].paidWith` with "Must be Tax Deferred, Brokerage or Roth." (`server.annuityPaidWith`, English and Spanish). `ToAnnuity`'s owned branch, `EarliestDiaStart` and the owned DIA rule go. The purchase-date and planned-DIA rules stay, and every row now takes them.
- **Page**:
  - The owned option, the `p.annuity-owned` line's owned wording and its footnote go, and the line is reworded for purchases.
  - The `.annuity-tax-owned` box and the `.annuity-owned` styles go. The DIA start title loses the owned clause. The purchase date is always shown.
  - New rows default to Tax Deferred, dated the plan start (O12). A DIA starts 2 years after its purchase date, within the planned rule.
  - `app.js` and `date-fields.js` lose their owned branches. `runner.annuityLine`/`.numbered` go (every line is the planned one).
- **Links (O1)**: version 4's format stays. `decode` drops an `o` row, a version 1 annuity, and a purchase from a missing money-arriving row, and reports how many it dropped (`droppedOwned`). `encode` never writes `o` (`WRITABLE` loses `owned`). `applySharedScenario` adds `runner.shared.ownedDropped` to the note.
- **Hand-offs (O1)**: an annuity without `paidWith`, or with `owned`, is dropped with `runner.handoff.ownedDropped`.
- **Optimal page (O13)**: it hands its plan-start purchase over as `{ paidWith: account, purchaseDate: retirementDate, type: 'spia' }` with the balances as entered (`saleTax` goes). `applyPurchase` stops lowering balances, and the notes under them and `readRequest`'s add-back (`bought`/`taken`) go. The Annuity tab names the account and the plan start date (`optimal.annuity.boughtFrom`). `removePurchase` still clears the shown purchase.
- **Gordon**: out of scope for its messages, but the hand-off keeps `handoff.annuity`'s `investment`, `monthlyPayment`, `cola` and `taxDeferred` so `gordon-script.js` reads it unchanged.

## R9. Core keeps its owned-annuity support (O2, FR-004)

**Decision**: no logic change in Core. Three comments are reworded so they don't call it "already owned": `Annuity.cs:42`, `PlannedPurchase.cs:13`, `RetirementTimeline.cs:59`. It's an annuity without a purchase, which only Core's own tests build. Core's tests are untouched. Optimizer tests whose point was an owned annuity are converted to planned ones, since the Optimizer never gets one from the app.

## R10. What O3 changes elsewhere, and the Strategy Lab

**Findings**:
- **The Strategy Lab and Model Info**: the lab never passes purchase options (`OptimalDefaults` and every candidate set run without them) and uses no annuities, and Core's math doesn't change, so `EngineFingerprint` and `strategy-lab.json` are unaffected. **No lab rerun**, and no Model Info data change.
- **The Optimal page's results with a purchase change**:
  - A Tax Deferred purchase changes by rounding only.
  - A Brokerage purchase changes measurably (exact tax after the conversion, sizes capped by the tax room).
  - The candidate count (`amountsConsidered`) changes wherever after-tax money is weighed.
  - Results without a purchase considered are unchanged.
- **CLAUDE.md** quotes the defaults' outcome (its 82.5% spends with and without the purchases, the purchases' sizes and payments, 37/46/56 steps, the run times) and a Brokerage example with the sale's estimated tax. These are re-measured after the change and updated, or kept where the measurement shows them unchanged. The estimated-tax sentences are removed.
- **Tests pinning the up-front model**: `OptimizerTests.cs` around lines 441-492 (`Apply` lowering Tax Deferred, owned templates), 615-708 (`Source`, `BrokerageSaleTax`, `AfterTaxAmounts`), 734-736, 864-871 (wages in the sale estimate), 1021-1033 (arrival not subtracted), 1212-1213 (after-tax candidates). Also `TierAccessTests.cs:1010` (after-tax count).
- **No test pins** CLAUDE.md's dollar figures. The step-count tests compute their expectations from `TotalSteps` or from fixtures; those whose fixtures weigh after-tax money are rechecked.
- **README.md:39** says the Annuity tab adds annuities "the household already owns". It's reworded.

## R11. Byte identity and run time: how they're measured

**Decision**:
- **Hashes (FR-015)**: a throwaway test class, `MonteCarloSimulation.Web.Tests/Probe151.cs`, kept in the scratchpad and copied in only to run, never committed. It writes SHA-256 hashes to the scratchpad:
  - (a) for `/api/run` without annuities: the `SimulationParameters` that `RunRequest.ToParameters` builds for three no-annuity requests (the runner's defaults, a married household with a job, one with withdrawal changes), serialized with the app's JSON options. `/api/run` draws an unseeded `Random`, so its own bytes differ run to run. Its math is Core's, and this feature changes no Core code but three comments (checked with `git diff --stat` on `MonteCarloSimulation.Core/` at the end). So identical parameters plus an unchanged engine is byte identity of its results. The Core test suite's seeded engine tests (`MonteCarloEngineTests`, `LeanRunTests`, `CashFlowTests`) pin the engine.
  - (b) the NDJSON of `POST /api/optimal` with the defaults and `considerAnnuities: false`, with and without `optimizeMix` (Plus);
  - (c) `POST /api/run/optimize` for a no-annuity scenario with too little money for any 100,000 size, so it weighs no purchase;
  - (d) the Optimal page's defaults with purchases, recorded so its change can be reported (O3);
  - (e) a no-annuity runner Optimize that weighs purchases but buys none, compared field by field: only `amountsConsidered` (and, in an edge case, `totalSteps`) may differ (plan.md, "Needs the owner" 1).
- **Run time (O11)**: the before build comes from `git archive` of the FR-001 commit into the scratchpad, built in Release; the after build is the worktree in Release. Each runs on a port other than 5091 and 5191, with a throwaway `Tiers__Plus__AccessCode` in the environment only. 12 runs of each, alternated, the fastest kept:
  - the regression scenario (planned purchase): the after time ≤ 2× the before time;
  - the runner's defaults with no annuity: about equal.
