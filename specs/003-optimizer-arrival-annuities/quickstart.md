# Quickstart: validating the Optimizer's arrival purchases

Run everything from the worktree: `C:\src\MonteCarlo-115-optimizer-arrival-annuities`.

## 1. Baselines, before changing code

Save the Optimizer's results to the session scratchpad, for the comparisons in step 3:
- the Optimal page's defaults **without** money arriving (`moneyArrivals: []`), as Plus;
- the runner's Optimize on its defaults with the arrival amount set to 0.

Also save the Optimal page's default timing (Release, 12 cores, 3 runs) on today's 46 steps.

## 2. Automated tests

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
node tools/i18n/review-sheet.mjs                            # after any en/es change
```

Expected new or changed tests:

**Optimizer**
- `MoneyArrival.PurchaseDate` is January 1 after the model year (Core).
- `ArrivalOpportunities` drops arrivals with no rate, a non-positive rate, a date at or after the plan's end, or less than one step left. It orders by date, then index. It subtracts the template's planned purchases from that arrival.
- `ApplyArrival` appends an annuity with the planned purchase, the date, a basis by kind and the COLA. It keeps the existing annuities and leaves `MoneyArrivals` unchanged. A full engine run of the result deposits the arrival less the price.
- **No arrival rates:** `Optimize` is identical to today's (same steps, same `Purchase`, `arrivalPurchases` empty).
- **A large after-tax arrival at a good rate:** a purchase is kept, `spendWith > spendWithout`, and the final plan equals `Plan` of the applied template.
- **A poor rate:** nothing is kept and the plan is unchanged.
- **Steps:** the listener hears exactly `TotalSteps` = 46 + 19k on the default kinds. That still holds when the cap skips a stage.
- **One owned annuity:** the Retire On stage runs. **Three annuities:** `TotalSteps` = 9 and nothing is weighed.

**Web**
- `/api/optimal` as Plus with the default arrival:
  - `totalSteps` = `TotalSteps(inputs)`;
  - the result matches `SpendingOptimizer.Optimize` byte for byte;
  - each arrival's rate is the model's at the age on its date (null past 80).
- `/api/optimal` as Free: the teaser is unchanged, and no arrival rates are passed.
- `/api/run/optimize` with an owned annuity now weighs purchases. This replaces `AScenarioThatPlansAPurchase_WeighsNoPurchase`.
- `PagesTests`: the Optimal page's `#bought-arrivals` list. The i18n tests pass.

**Gordon**
- A conversation whose Optimize bought an annuity with arriving money names it.

## 3. Unchanged results

- Rerun the step 1 baselines and compare them byte for byte with the saved files. The only difference allowed is the new `purchaseDate`/`arrivalIndex`/`arrivalPurchases`/`purchases` fields with their empty or null values.
- The Strategy Lab never passes purchase options. `EngineFingerprint` must stay the same, because Core's math doesn't change.

## 4. In a browser

`dotnet run --project MonteCarloSimulation.Web`, open `http://localhost:5091/access.html` and enter the Plus code (from the owner's local configuration), then:

1. **Optimal page, defaults** ($1,000,000 after-tax in year 10). Press Find optimal.
   - The progress counts to 65.
   - If a purchase from the arrival helps:
     - the card has a line with its date (Jan 1 after the arrival), Money arriving 1, the amount, the payment and the spend without and with it;
     - the Annuity tab lists it;
     - the arrival row is lowered, with a note.
   - Find optimal again uses the full amount, and the result is the same.
2. **Run in Scenario runner.**
   - The Annuity tab has a row: Paid with Money arriving 1, the purchase date, the investment, the payment and the COLA.
   - The arrival row is at its full amount.
   - The year table notes the purchase in the arrival's year.
   - Survival lands near 82.5%.
3. **Tax Deferred arrival.** Switch the arrival to Tax Deferred and find optimal: the purchase line says pre-tax.
4. **Scenario runner, owned annuity.** Add one owned annuity and press Optimize. The owned row stays, and any purchase is added beside it. With three rows, Optimize weighs none (the progress counts 9).
5. **Free** (sign out on the access page). The Optimal page's teaser looks as before.
6. **Spanish.** Switch the language and check the new lines.

## 5. Timing

Time the Optimal page's default request (Release, 12 cores, 3 runs) and compare with the step 1 baseline. The increase must be at most about 1 s (SC-002). Report the durations in the PR.
