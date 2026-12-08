# Research: Money arriving later, and several owned annuities

Every point below was decided from the code as it is today, CLAUDE.md, and the owner's answers in the spec. There were no open unknowns.

## R1. Lists replace the single values on `SimulationParameters`

- **Decision**: `IReadOnlyList<MoneyArrival> MoneyArrivals` replaces `NewMoney`/`YearNewMoney`, and `IReadOnlyList<Annuity> Annuities` replaces `Annuity`. Both default to empty. `NewMoney`, `YearNewMoney` and `Annuity` are removed, not kept beside the lists.
- **Rationale**: two ways to say the same thing would leave every reader wondering which one wins. The callers are few and all in the repo: the Web, the Optimizer, the Lab and the tests.
- **Alternatives considered**:
  - **Keep `NewMoney` and add extra arrivals**: rejected, because it gives two models of the same thing.
  - **Keep `Annuity` and add `MoreAnnuities`**: same problem.

## R2. Per-year sums are precomputed on the timeline, so the hot path is unchanged

- **Decision**: `RetirementTimeline.Build` calls `AnnuityYearIncome` once per annuity and sums the income and taxable figures. It keeps the per-annuity incomes as a `double[]` (`AnnuityIncomeEach`) on `RetirementYear`, and sums each year's arrivals by kind into `ArrivalAfterTax` and `ArrivalTaxDeferred`.
- **How the year changes**: `SimulateYear` gates the annuity on `year.AnnuityIncome > 0` instead of `AnnuityPayments > 0`. Each year it deposits `year.ArrivalAfterTax` with `DepositBrokerageCash` and `year.ArrivalTaxDeferred` with the new `DepositTaxable`, in today's place: first among the year-end deposits.
- **Rationale**: annuity payments and arrivals don't depend on markets, so they belong on the timeline, which is built once per parameter set. The engine's lean loop stays allocation-free, with field reads only.
- **Why it's bit-identical**:
  - **Sums**: summing a one-element list is `0 + x == x` for finite non-negative `x`.
  - **Deposits**: depositing 0 adds 0 to a balance and its basis without changing either value.
  - **The gate**: when an annuity's payment is 0, `AnnuityYear.Compute(0, 0, ...)` equals `AnnuityYear.None(need)`, so the new gate gives the same result as the old one.
- **Alternatives considered**: looping over the lists inside `SimulateYear` was rejected because it adds iteration to the hot path, against CLAUDE.md's rule for that path.

## R3. Arrival timing and the horizon bound

- **Decision**: an arrival's `Year` is the model-year index, as `YearNewMoney` is today, and the deposit happens at the end of that model year. Core adds `MoneyArrival.LastYear(DateOnly retirementDate, int years)`, the index of the last model year: `end.Year − retirementDate.Year`, minus 1 when the end date (`retirementDate.AddYears(years)`) is January 1. The Web refuses a row whose year is above it (FR-015). The page's year input sets `max` to it, so a form or shared-link value past it fails client-side validation with the field's own message.
- **Rationale**: this is today's meaning, so the defaults and the Lab stay bit-identical. The bound is timeline math, which belongs in Core (principle II). A test checks that it matches `RetirementTimeline.Build(...).Count − 1` for retirements on January 1 and mid-year.
- **Alternatives considered**: a calendar date for each arrival was rejected because it changes today's meaning and inputs, and the owner chose "years after retiring".

## R4. Tax Deferred arrivals

- **Decision**: `Accounts.DepositTaxable(amount)` adds to `Taxable` with no basis. No tax is due on arrival, because it's a rollover. After that the money is ordinary Tax Deferred money: the 59½ gate, RMDs (it arrives at year end, so the next year's start-of-year balance includes it), withdrawal order, conversions, and ordinary tax on withdrawal.
- **Rationale**: it matches the owner's "rollover such as a pension or a spouse's 401(k)". Inherited-IRA rules are out of scope (spec Assumptions).

## R5. Request shape

- **Decision**:
  - **`/api/run`**: `moneyArrivals: [{ amount, years, kind }]` and `annuities: [{ monthlyAmount, investment, type, startDate, taxDeferred, cola }]`. `includeAnnuity` and the flat `annuity*` fields are removed.
  - **`/api/optimal`**: takes `moneyArrivals` only. `newMoney`/`yearNewMoney` are removed from both requests.
  - **Validation** keys errors as `moneyArrivals[i].amount`, `annuities[i].startDate` and so on. `field.*` i18n templates translate them on the page.
- **Rationale**: only the app's own pages, Gordon and tests call these endpoints, so no external client needs the old shape. Shared links and the hand-off carry their own versions and convert old ones client-side (R7, R8).
- **Alternatives considered**: accepting both old and new JSON shapes was rejected; it doubles validation with no caller needing it.

## R6. Free tier

- **Decision**:
  - **`FreeTier.LockedInputs`**: refuses any arrival with `amount != 0` without `inheritance` (keyed `moneyArrivals[i].amount`, message "Inheritance is a Plus feature.", unchanged).
  - **`FreeTier.LockedAnnuity`**: refuses a non-empty `annuities` without `annuity`, and any row's `cola` without `annuity-cola`.
  - **`IPlanInputs`**: exposes the arrivals instead of `NewMoney`.
  - **Pages**: the Free lock shows one row (amount `data-free-value="0"`, kind held at After-tax, year at its default) with the badge and no **Add** button, plus a locked **Add annuity** with the badge.
- **Rationale**: the owner's clarification, plus principle V (the server refuses what the page locks).

## R7. Shared links: version 2

- **Decision**:
  - **Encoding**: version 2 keeps version 1's fixed fields, minus `newMoney`/`yearNewMoney`/`includeAnnuity`. Then come the arrival count (0–3) with `amount~years~kind(a|t)` per arrival, and the annuity count (0–3) with the version-1 annuity fields per annuity (monthly, investment, type, start date or empty, tax-deferred, COLA, COLA rate written as 2).
  - **Decoding version 1**: `newMoney`/`yearNewMoney` become one after-tax arrival when `newMoney != 0` (none when 0), and an included annuity becomes a one-item list.
  - **Pinning**: `tools/scenario-link/scenario-link.test.mjs` keeps its pinned version-1 link and adds a pinned version-2 link.
- **Rationale**: CLAUDE.md requires that a version's order never changes and old links keep decoding. Counts keep a link whole-or-nothing, the way it's decoded today.
- **Note**: a version-1 link with `yearNewMoney` past its horizon decodes into a row the form then refuses. That is the owner's clarification.

## R8. Optimal page hand-off: version 3

- **Decision**:
  - **Version 3** replaces `newMoney`/`yearNewMoney` with `moneyArrivals` and `annuity` with `annuities`, a list holding 0–1 bought annuities in today's `{ investment, monthlyPayment, cola, taxDeferred, saleTax }` shape. Everything else is version 2's fields.
  - **Version 2** is still accepted and mapped the same way as a version-1 link.
  - **The runner's Optimize button** (`applyOptimized`) fills the annuity rows from the decision.
- **Rationale**: the stored key lives in `sessionStorage`, read once, so version 2 only lingers in a tab opened before the deploy. Accepting it costs a few lines.

## R9. Results labels

- **Decision**:
  - **Per-annuity lines**: the year table's Withdrawal column shows one line per annuity, "Annuity 1", "Annuity 2", "Annuity 3" in row order, from `annuityIncomeEach`. With a single annuity it says "Annuity", as today. The tax-free basis footnote is computed per annuity from the echoed `parameters.annuities`.
  - **Arrival notes**: "Inheritance/money arrived: $X into Brokerage" or "... into Tax Deferred", from `moneyArrivedAfterTax`/`moneyArrivedTaxDeferred`.
  - **The summary** lists every arrival and annuity from the echoed parameters, whatever the outcome.
- **Rationale**: the owner's clarification (numbered only), keeping today's look for one annuity.

## R10. Strategy Lab and fingerprint

- **Decision**: the Lab's households keep one after-tax inheritance, mapped to a one-item `MoneyArrivals`. `LabCsv` writes the same columns, from that arrival. `EngineFingerprint` hashes `RunYearDetail.ToString()`, so the new fields change the fingerprint and the next Lab run starts fresh. Its numbers must not change: verify with `--quick` against the baseline. A `--publish` is needed only if `summary.json`'s numbers differ, and they mustn't.
- **Alternatives considered**: keeping the fingerprint stable by excluding the new fields was rejected, because a fresh run is cheap and the fingerprint is meant to follow the report.

## R11. Planned purchases: when the price leaves the source (US4)

- **Decision**: the purchase step runs in the purchase's model year, right after that year's return and before the annuities, the RMD and the withdrawals. It takes `price × (1 + annualRate × FractionAfter)` from the source, where `FractionAfter` is the part of the calendar year from the purchase date to the model year's end.
- **Rationale**: the model grows each account once a year by `1 + rate × Fraction`. To first order, taking that amount after the year's growth leaves the same year-end balance as taking the price on the purchase date (the money earns the return only before it). A purchase on the model year's first day takes the price as if before the growth, so a January 1 purchase is exact. The new annuity's payments that year are then known before the year's need is worked out.
- **Alternatives considered**: taking the price at the start of the year (loses growth for a mid-year purchase), or at the year's end (gains growth the money never earned).

## R12. Planned purchases: taxes (US4)

- **Decision**:
  - **Tax Deferred** buys a qualified annuity: the price moves without tax (`WithdrawTaxable` with no ordinary income), every payment is ordinary income, and the year's RMD is based on last year-end's balance less the transfer.
  - **Roth** buys a non-qualified annuity (basis = price): a Roth withdrawal, limited to basis before 59½.
  - **Brokerage** sells the price (`SellBrokerage`), realizing `gainFraction × price` of gains, which aren't taxed yet. After the year's withdrawals and conversion, `PurchaseYear` pays their tax: the tax with every gain counted at the year's final ordinary income, less the tax without the purchase's gains. It sells Brokerage for it, grossed up on top of all the year's gains with `TaxYear.GrossUpBrokerageSale`, as a conversion's tax sale is. If Brokerage is short, Roth (eligible) pays the rest, and a year still short is a shortfall. Then gain harvesting runs on whatever 0% room is left.
- **Rationale**: the strategies and the conversion pay exactly their own taxes today, so charging the purchase the difference its gains make keeps the year's total exact (`CashFlowTests`) without changing any strategy. The gains sit on top of the year's stack, so they never take 0% room the withdrawals would use; that's slightly conservative.
- **Alternatives considered**: threading the purchase's gains into every strategy as "gains so far" (exact ordering, but touches every strategy and the lean search); an up-front tax estimate like the Optimizer's (inexact cash flow).

## R13. Planned purchases: short money and money arriving (US4)

- **Decision**:
  - **The share bought** is `min(1, available / amountNeeded)`. Available means: Tax Deferred, the balance; Roth, the eligible balance; Brokerage, `balance × (1 − 0.20 × gainFraction)`, which leaves room for the sale's gains tax at the top 20% rate (the most a gain can be taxed). The annuity's payments and basis are multiplied by that share for the rest of the run (`PlannedIncome × share`).
  - **Money arriving** pays from the row as it arrives: in `RetirementTimeline.Build` the row's deposit falls by the price, and the annuity, dated January 1 after the row's year, is laid out like an owned one. It doesn't depend on markets, so it's bought in full in every run, and the server refuses a price above the row.
- **Rationale**: the owner chose "buy what it can". Reserving the gains tax inside Brokerage's limit means buying in part never makes the year fail on its own. A money-arriving purchase on the day the money arrives keeps it market-free, the same rule #115's Optimizer purchases use.
- **Alternatives considered**: letting a money-arriving purchase take any later date (the money would have to sit somewhere in between, mixing it into Brokerage's gains); a fixed reserve for Brokerage (wrong when gains are small).

## R14. Planned purchases: the page and links (US4)

- **Decision**:
  - **Annuity tab rows** each gain **Paid with** (Already owned; Tax Deferred; Brokerage; Roth; Money arriving 1–3, listing only rows that exist) and **Purchase date**.
    - The purchase date is hidden for Already owned, editable for a balance source, and shown read-only (January 1 after the row's year) for a money-arriving source.
    - The "in a tax-deferred account" box shows the source's treatment, disabled, for a planned row.
    - A planned DIA's start date gets `min` = purchase date + 1 day and `max` = purchase date + 2 years.
    - The suggested SPIA rate uses the age on the purchase date.
  - **Results**: the purchase year's Withdrawal cell notes "Bought Annuity N for $X from <source>", plus, when bought in part, the share and the resulting monthly payment. The summary adds one line per planned purchase: its date and source, and in how many runs it was bought in full (with the average share when it wasn't).
  - **Shared link version 2** isn't released, so its annuity group is changed in place: `paidWith` (`o`, `t`, `b`, `r`, `1`, `2`, `3`) and `purchaseDate` (`yyyymmdd`, or empty) are added after `cola`. The pinned v2 link is re-pinned. Version 1 links decode their annuity as Already owned.
- **Rationale**: one select keeps each row's purpose obvious, and it puts the tax treatment where the money comes from.
