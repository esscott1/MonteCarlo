# Data model: Roth IRA contributions from a job's pay in working years

## Core

### `RothContributionRule` (new public enum)

| Value | Meaning |
|---|---|
| `ZeroRateSale` | Default. Every working year contributes the most the rules allow, from the surplus, then from a Brokerage sale only while its gains are taxed at 0%. |
| `None` | No contributions (the Strategy Lab's comparison). |
| `AnySale` | The lab's R1: like `ZeroRateSale`, but the sale goes on whatever its gains tax. |
| `SurplusOnly` | The lab's R2: the surplus only, never a sale. |

### `SimulationParameters.RothContributions` (new)

- `RothContributionRule`, default `ZeroRateSale`. It isn't a user input, and no request sets it.
- `ParametersCopy` (Optimizer) and `Scenario.Copy` (Strategy Lab) copy it, and their copier tests gain a case for the enum type.

### `RothIraLimits` (new, 2026 dollars, beside `FederalTaxBrackets`)

| Figure | Single | Married filing jointly |
|---|---|---|
| Limit a person | 7,500 | 7,500 (×2 people) |
| Catch-up a person, 50+ | 1,100 | 1,100 (×2 people) |
| Phase-out low | 153,000 | 242,000 |
| Phase-out high | 168,000 | 252,000 |

### `RetirementYear` (new fields, precomputed by `RetirementTimeline.Build`)

These are 0 in years without wages, so a year without pay changes nothing.

| Field | Meaning |
|---|---|
| `RothContributionLimit` | `people × (limit + catch-up if CalendarYear − Birthdate.Year ≥ 50) × InflationFactor` |
| `RothPhaseOutLow`, `RothPhaseOutHigh` | the filing status's range × `InflationFactor` |

### `RothContributionYear` (new internal record struct, like `WageYear`/`PurchaseYear`)

`Amount`, `FromSurplus`, `Sale`, `SaleGains`; `None` is all zeros.

`Contribute(accounts, year, taxYear, wages, surplus, ordinaryIncome, conversionAmount, realizedGains, rule)` (`None` gives none):
1. **Roth MAGI:** `ordinaryIncome − conversionAmount + realizedGains`.
2. **Allowed:**
   - start from `RothContributionLimit × clamp((high − MAGI) / (high − low), 0, 1)`;
   - then `min(allowed, wages)`.
3. **From the surplus:** `FromSurplus = min(allowed, surplus)`.
4. **From Brokerage** (not for `SurplusOnly`):
   - the rest is `allowed − FromSurplus`;
   - its net is `min(rest, BrokerageNetCapacity(Brokerage, gainFraction, ordinaryIncome, realizedGains))`;
   - for `ZeroRateSale` with gains, also at most `ZeroRateGainRoom(ordinaryIncome, realizedGains) / gainFraction`, so the sale pays no tax;
   - `Sale = GrossUpBrokerageSale(net, gainFraction, ordinaryIncome, realizedGains)`, capped at the balance;
   - `SaleGains = Sale × gainFraction`;
   - the sale goes through `SellBrokerage`.
5. `Amount = FromSurplus + net`, added through `Accounts.ContributeToRoth(Amount)`: Roth and `RothBasis` both rise by it.

### `Accounts.ContributeToRoth(amount)` (new)

`Roth += amount; RothBasis += amount`.

### `RunYearDetail` (new fields)

| Field | Meaning |
|---|---|
| `RothContribution` | what went to Roth this year (0 when none) |
| `RothContributionFromBrokerage` | the gross Brokerage sale that funded part of it (inside `BrokerageWithdrawal`) |

The existing fields change only in years that contribute:
- **`IncomeSurplusToBrokerage` and `RmdSurplusToBrokerage`** are what was actually deposited, net of the part that went to Roth.
- **`BrokerageWithdrawal` and `RealizedGains`** include the contribution's sale.
- **`CapitalGainsTaxAmount`** includes that sale's tax, since it comes from the year's final totals.
- **`Magi`** includes that sale's gains.

**Identity** (every year): total withdrawals − total taxes = spending + IRMAA + `IncomeSurplusToBrokerage` + `RmdSurplusToBrokerage` + `RothContribution`.

## Strategy Lab

- **`Combination`:** gains `Contribution` (`RothContributionRule?`). When it's set, its code ends `+R0` (none), `+R1` (any sale), `+R2` (surplus only) or `+R3` (the 0% sale, the app's), and `PathRunner` sets `RothContributions` from it.
- **`Candidates.Contributions`:** the `contributions` set, with W2+C1+R0 first, then the 8 app pairs × {R0, R1, R2, R3}, without duplicates (32). It runs on households that have a job.
- **`ScenarioGenerator.WithJob(scenario, seed)`:** the same household plus `Employment`, drawn from its own seeded `Random`:
  - monthly gross 3,000-20,000, log-uniform;
  - starting at the plan start;
  - lasting 1-15 years, and inside the window.
- **`ContributionComparison`** (in `Summary`, nullable; `Analysis.ContributionsSummary`):
  - `Rule` and `Against` (rule codes: R3 against R0), and `Alternatives`, the other rules each against R0;
  - `ScenariosCompared`, and the bar's figures: `LossThreshold` 0.005 and `LossShareLimit` 0.05;
  - `MeanSpendDiff` and `MeanCi`;
  - `ShareLowered` (by more than 0.5%) and `ShareRaised`;
  - `PassesBar`.
