# Research: The Optimizer buys annuities with money that arrives later

Every decision here was settled from the code on `master` (with #114 merged) and from the owner's answers at gate 1. Nothing is left as NEEDS CLARIFICATION.

## R1. How the Optimizer represents a purchase from arriving money

- **Decision**: An arrival purchase is an `Annuity` with a `PlannedPurchase(date, PurchaseSource.MoneyArriving, price, arrivalIndex)`, as the Scenario runner sends it. The arrival amount itself is left alone.
- **Rationale**:
  - #114's `RetirementTimeline.Build` already lowers that arrival's deposit by the price and pays the annuity like an owned one, the same in every market.
  - So the Optimizer measures exactly the plan the runner runs after the hand-off (SC-004), and Core's math stays the one source (constitution II).
  - The run cost is negligible: with no balance-funded purchase, `PlannedYear.Purchases` is empty and `PlannedYear.Income` has no entries, so `SimulateYear` skips both purchase steps.
- **Alternatives considered**:
  - **Lower the arrival amount and add an owned annuity from the purchase date** (the earlier plan file). It gives the same numbers, but it is a second representation the hand-off would have to translate back into a planned purchase. Rejected.

## R2. The purchase date and where its rule lives

- **Decision**: January 1 after the arrival's model year: `new DateOnly(retirement.Year + arrival.Year + 1, 1, 1)`.
  - It moves into Core as `MoneyArrival.PurchaseDate(DateOnly retirementDate)`.
  - `AnnuityRequest.ArrivalPurchaseDate` (Web) calls it.
- **Rationale**: model year *k* is calendar year `retirement.Year + k`, and an arrival lands at its end. The Web already uses this rule for the runner's planned purchases. One rule in Core keeps the Optimizer and the runner in step.
- **Alternatives considered**: a copy of the rule in the Optimizer (duplication), or a visitor-chosen date (out of scope per the spec).

## R3. Rates per arrival

- **Decision**: `AnnuityPurchaseOptions` gains `IReadOnlyList<double?>? ArrivalRates`, one per `MoneyArrivals` index: the payout per $100,000 at the household's age on that arrival's purchase date (null means none).
  - The Web fills it with `SpiaPayoutModel.MonthlyPer100k(age, sex)`, which returns null outside ages 55–80.
  - `RateAsOf` is shared: there is one index.
- **Rationale**:
  - The payout model lives in the Web and the Optimizer must not depend on it. A list of numbers keeps the Optimizer pure and its tests simple.
  - Null rows and a null list both mean "no arrival stage", so the Strategy Lab and old callers are unchanged.
- **Alternatives considered**:
  - **A `Func<double age, double?>` on the options.** It hides the age rule inside the caller and makes the record harder to compare in tests.
  - **Moving the payout model into the Optimizer.** It belongs to the Web's rate endpoint and its index fetching.

## R4. Search shape and step count

- **Decision**: one stage per opportunity, in date order (ties by index), after the Retire On stage. Each stage:
  - one screening step of every candidate (size × level/COLA) at every claiming age, at the current plan's 82.5% spend;
  - full searches of the best level and the best COLA candidate (9 steps each);
  - keeps the winner if it strictly beats the current plan's 82.5% spend.

  That is `1 + 9 × 2 = 19` steps with the COLA and `1 + 9 = 10` without.
- **Rationale**: it mirrors the Retire On stage's "best of each kind" rule. The funding is fixed by the arrival's kind, so there are only two kinds. The owner accepted 46 → 65 steps for the default page.
- **Alternatives considered**:
  - **Searching every arrival candidate in full.** About 20 × 9 steps per arrival, which is too slow.
  - **Weighing arrival and Retire On candidates jointly.** A combinatorial search, and the spec fixes date order instead.

## R5. Annuities already in the scenario

- **Decision**: `AnnuityPurchase.MaxAnnuities = 3`.
  - The Retire On stage's sizes are empty only when the template already holds 3 annuities (today: any).
  - `Apply` appends to the template's annuities.
  - An arrival stage runs only while the current plan holds fewer than 3.
  - An arrival partly spent by a template's planned purchase offers what's left.
- **Rationale**: the spec says owned and planned annuities don't block more purchases, and the runner allows 3 rows (FR-007). Templates with no annuity behave exactly as before, which keeps SC-001.
- **Alternatives considered**: none. The owner decided this at gate 1.

## R6. Keeping `TotalSteps` exact when the cap cuts a stage

- **Decision**:
  - `TotalSteps` counts every opportunity that has candidates.
  - When the cap stops a stage at run time, `Optimize` reports that stage's steps as done at once.
- **Rationale**: FR-011 requires the total to be known before the run. The cap can be reached only by purchases decided during the run, so the stages it cuts can't be known up front. Jumping keeps the listener's last report equal to the total, which the Web tests and the page's progress line rely on.
- **Alternatives considered**: sending a revised total mid-stream. That changes the stream contract and the page's progress code.

## R7. The result's shape

- **Decision**:
  - `SpendOptimum.Purchase` stays the Retire On stage's decision, unchanged, including "none helped" with `Amount` 0.
  - **New:** `ArrivalPurchases` (only kept ones, date order).
  - **New:** a derived, serialized `Purchases` (the kept Retire On purchase, then the arrival purchases).
  - `AnnuityPurchaseDecision` gains `PurchaseDate` (set for every decision; for the Retire On purchase, the Retire On date) and `ArrivalIndex` (null for the Retire On purchase).
  - An arrival decision's `Source` is an `AnnuitySource` with its funding and all amounts 0: it takes nothing from the balances, so `Inputs.purchaseTaken` gives 0 for every balance field.
- **Rationale**:
  - The teaser (FR-013), the Optimal page's existing card line and "no purchase helped" line, and the runner's balance lowering all keep reading `Purchase` unchanged.
  - The new list adds what's new without breaking the existing JSON readers.
  - A zero `Source` avoids `purchaseTaken`'s fallback, which reads a decision without a source as paid from Tax Deferred.
- **Alternatives considered**: replacing `Purchase` with one list (the earlier plan file). Every reader would change, and the "none helped, N options checked" line would lose its home.

## R8. The hand-off and the runner's Optimize

- **Decision**:
  - **Hand-off version.** It stays version 3. Its `annuities` entries gain optional `paidWith` (`'arrival1'`–`'arrival3'`), `purchaseDate` and `type`. A missing `paidWith` means already owned, as today.
  - **Runner side.** The runner fills every entry.
  - **Runner's Optimize.** It appends the purchases as new rows and keeps the visitor's own.
  - **Arrival amounts.** Neither path lowers the arrival rows: the planned purchase takes its price as the money arrives.
- **Rationale**:
  - The hand-off is written and read by the same deployment, so a version bump isn't needed for a same-site sessionStorage value.
  - Version 3 readers already ignore unknown fields.
  - Keeping the visitor's rows follows from R5: an owned annuity is now part of the optimized plan.
- **Alternatives considered**: a version 4. That would mean extra code to accept versions 2, 3 and 4 for no compatibility gain.

## R9. The Optimal page's arrival rows

- **Decision**:
  - `applyPurchase` lowers each arrival row's amount by its purchase, with a note under that row (`optimal.arrivalPurchaseNote`).
  - `readRequest` adds the purchase back before the next run.
  - Adding or removing a row (the `arrivals:change` event with a different row count) forgets the add-backs: the rows then hold what the visitor sees.
- **Rationale**: it follows the balances' existing pattern (FR-009). The add-back is tied to a row index, which adding or removing a row breaks.
- **Alternatives considered**: a note only, without lowering the row. That contradicts FR-009.
