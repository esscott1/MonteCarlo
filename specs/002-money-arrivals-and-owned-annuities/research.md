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
