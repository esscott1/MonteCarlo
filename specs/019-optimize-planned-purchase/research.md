# Research: Optimize never spends money a planned annuity purchase will use

Every question the spec left to the plan, with the decision, why, and what else was weighed. There are no open clarifications: the owner answered or accepted all ten (spec, Clarifications).

## R1. Where the double count happens

- **Decision**: Fix it in the Optimizer's sizing (`AnnuityPurchase.Amounts`, `AfterTaxAmounts`, `Source`, `ArrivalOpportunities`), not in the engine.
- **Rationale**: The engine already never spends a dollar twice. `PurchaseYear.Buy` buys the share an account can pay, which is the owner's "purchase as much as possible" (Q1). The fault is that Optimize sizes its own purchases against whole balances, and its plan-start purchase is taken ahead of the planned one. Fixing the sizing keeps Core unchanged (constitution II, FR-014).
- **Alternatives**:
  - Make the engine buy planned purchases before Optimize's plan-start purchase. That can't work: both are on or after the plan start, and Optimize's purchase is taken from the opening balance.
  - Reject candidates whose screen shows the planned share falling. That needs the lean run to report purchase shares (a Core change), and it measures something the owner said isn't required (Q4).

## R2. What "set aside" means, with money arriving

- **Decision**: Allocate planned purchases in date order. Each draws first from money arriving into its account by its date (latest arrival first), then from the plan-start balance. Optimize's plan-start sizes use the balance less its set-aside, and its after-arrival sizes use each row less its set-aside.
- **Rationale**: This matches the spec's scenarios exactly. Story 4 #1: 300,000 balance, a 500,000 arrival, a 600,000 planned purchase → 200,000 free at the start, nothing free at the arrival. Story 4 #2: a 500,000 arrival and a 250,000 planned purchase after it → at most 250,000 after the arrival. Latest-first gives each planned purchase the money nearest before it and leaves earlier arrivals free for earlier opportunities. With no planned purchases everything is zero, so results are unchanged.
- **Alternatives**:
  - A single running-balance minimum per account (start balance + arrivals − planned, at each date). It gives the same plan-start figure but doesn't say which arrival is spoken for, and Story 4 #2 needs that.
  - Earliest arrival first. It starves the earlier after-arrival opportunities for no gain.

## R3. Brokerage and Roth set-aside

- **Decision**:
  - **Brokerage**: set aside the price as entered, off basis and gain in proportion.
  - **Roth**: off gains first when the planned date is at or after 59½, else off basis first.
  - Optimize's after-tax capacity and `Source` then run on those free balances.
- **Rationale**:
  - "Price as entered" is the owner's Q1 answer. Taking basis and gain in proportion is how a Brokerage sale treats them (`Accounts.SellBrokerage`), so the gain fraction left for Optimize's own sale's tax estimate doesn't change.
  - Roth before 59½ can pay only from basis (`Accounts.EligibleRoth`). A planned purchase on or after 59½ can use gains, so taking gains first leaves Optimize the basis, which it can reach at the plan start.
- **Alternatives**:
  - Gross up the Brokerage set-aside for the 20% room the engine keeps for gains tax. That contradicts "price as entered". The engine buys a share if it's short, so the visitor's planned purchase is still honoured as far as the money goes.

## R4. How a planned purchase is moved

- **Decision** (Q6, Q7, Q9):
  - **Where it moves**: only to the plan start date, the one earlier date Optimize already prices.
  - **What it keeps**: its price (or what the account can pay, if less), account, type and COLA.
  - **What changes**: its payment, from the plan-start rate Optimize already has (`AnnuityPurchaseOptions.MonthlyPer100k`).
  - **Which are weighed**: those that keep the 59½ COLA rule and a DIA's 2-year window.
  - **The search**: each movable purchase gets its own full search, before `BuyOnRetireOn`, kept only on a strictly higher midpoint spend.
  - **The cap**: a moved purchase takes no new slot.
- **Rationale**:
  - The owner's Q3 wording is "make a purchase sooner … modify the planned future purchase". The plan start is the only earlier date with a rate in hand, so other dates would need new rate lookups.
  - At most 3 planned purchases means at most 3 × A extra steps, so a screen isn't worth it.
  - Running before `BuyOnRetireOn` lets Optimize's own purchase size against the moved plan's free money. Together they can use the whole balance: in the owner's scenario, 400,000 moved plus up to 600,000 bought.
- **Alternatives**:
  - Screen moves like purchases. That's more code for a handful of candidates.
  - Move after `BuyOnRetireOn`. Optimize's own purchase would then already have sized against a set-aside the move would release, so the two couldn't be combined well.
  - Weigh dates after each money arrival too. The spec limits moves to the plan start (Q6).

## R5. Pricing a moved DIA

- **Decision**: A movable DIA keeps its own first-payment date, its window is checked, and its payment uses the plan-start SPIA rate, as Q6's accepted wording says ("today's rate for the age on the new date").
- **Rationale**: The app has only SPIA rates (`SpiaPayoutIndex`). A SPIA rate understates a DIA's payment, so a moved DIA is valued conservatively and rarely wins. That is safe: it never overstates.
- **Risk**: The owner may prefer not to weigh DIA moves at all. This is reported at gate 3 (see the report). Excluding them is a small change in `MovableAnnuities`.

## R6. Reporting moves in the result, without changing results that have none

- **Decision**: A new `PlannedPurchaseMove` record and `SpendOptimum.MovedPurchases`. It is null unless something moved, with `[JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]`.
- **Rationale**: This is the same pattern as `OptimizationResult.Mix` (#130). A result without moves serializes byte for byte as today, so `/api/optimal` and every scenario without planned purchases keep their streams. The page gets the annuity's index, which is its row on the runner (`AnnuityRequest.ToAnnuities` keeps order).
- **Alternatives**:
  - Return the changed annuities list. That's heavier, and the page would have to diff it.
  - Always write an empty list. That breaks byte-identical streams.

## R7. Keeping `TotalSteps` known before the run

- **Decision**:
  - Count one search per movable annuity, from the template as entered.
  - When a kept move shrinks a later stage, report that stage's missing steps at once.
- **Rationale**: The stream's `start` event announces the total before any work (`OptimalStream`). The cap of three already uses report-at-once.
- **Alternatives**: Recompute the total mid-stream. That would change the stream contract.

## R8. Testing the page's hand-back (Q5)

- **Decision**:
  - New `wwwroot/handoff-annuities.js` (`window.HandoffAnnuities`, no DOM, no text), loaded before `app.js`.
  - Tested by `tools/handoff-annuities/handoff-annuities.test.mjs` through `vm`, like `run-sort.js`.
  - PagesTests pins its load order and purity.
  - The browser check comes at gate 4.
- **Rationale**: This is the owner's accepted Q5. There are no browser tests yet (#145).

## R9. Checking byte-identical results (FR-013)

- **Decision**: A throwaway harness (not committed) hashes serialized results and full stream bytes for seven scenarios without planned purchases, before any product change and again after.
- **Rationale**: #130 checked its unticked results the same way. Seeded paths and the test SPIA clock make the bytes deterministic. A committed golden-hash test would break on every unrelated future change.
- **Alternatives**: Commit golden hashes. Rejected as brittle.

## R10. Test-first evidence (FR-001)

- **Decision**: The regression test goes in `RunOptimizeEndpointTests`. It is the owner's scenario through `POST /api/run/optimize`, as a Plus visitor.
- **Process**: Run it on today's code, paste the failure into tasks.md, and commit it alone (`#151 Failing test: …`). The fix commits come after.
- **Rationale**: It reproduces exactly what the owner did (the runner's Optimize). The 2026-12-27 reproduction showed today's Optimize takes 1,000,000 from a 1,000,000 balance that also owes 400,000, so the assertion fails deterministically.
