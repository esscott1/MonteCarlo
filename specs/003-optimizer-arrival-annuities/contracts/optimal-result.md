# Contract: the Optimizer's result, with arrival purchases

This covers both streaming endpoints, `POST /api/optimal` and `POST /api/run/optimize`. Their request bodies don't change; `moneyArrivals` is already there from #114. The stream's events (`start`, `progress`, `result` or `teaser`, `done`, `error`) don't change either. Only the `result` event's `optimum` and the step count grow.

## `start` / `progress`

- `totalSteps` = `SpendingOptimizer.TotalSteps(inputs)`.
- On the Optimal page's defaults as Plus, with the COLA offered and one after-tax arrival that has a rate, that is 65 (46 + 19).
- The last `progress` event always has `completed == total`, even when the three-annuity cap skips a stage (its steps are reported at once).

## `result.optimum` (camelCase JSON of `SpendOptimum`)

```jsonc
{
  "recommended": { /* ClaimingAgeResult: the final plan, with every kept purchase */ },
  "verifiedSurvivalRate": 0.826,
  "claimingAges": [ /* 9 entries, the final plan */ ],
  "purchase": {                      // the Retire On stage, as today; null when not weighed
    "amount": 0,                     // 0: no Retire On purchase helped
    "monthlyPayment": 0,
    "monthlyPer100k": 612.0,
    "rateAsOf": "2026-10-01",
    "spendWithout": 98000, "spendWith": 98000,
    "moneyLeftWithout": 0, "moneyLeftWith": 0,
    "amountsConsidered": 40,
    "annualIncrease": 0,
    "source": null,
    "purchaseDate": "2027-01-01",    // new: the Retire On date
    "arrivalIndex": null             // new
  },
  "arrivalPurchases": [              // new: kept arrival purchases, date order; [] when none
    {
      "amount": 600000,
      "monthlyPayment": 4410.0,      // first year's payment with the COLA
      "monthlyPer100k": 735.0,       // the rate at the age on purchaseDate
      "rateAsOf": "2026-10-01",
      "spendWithout": 98000, "spendWith": 104400,
      "moneyLeftWithout": 0, "moneyLeftWith": 0,
      "amountsConsidered": 20,
      "annualIncrease": 0,
      "source": { "funding": "AfterTax", "fromTaxDeferred": 0, "fromBrokerageBasis": 0,
                  "fromBrokerageGain": 0, "brokerageSaleTax": 0, "fromRothBasis": 0, "fromRothGain": 0 },
      "purchaseDate": "2038-01-01",
      "arrivalIndex": 0
    }
  ],
  "purchases": [ /* derived: purchase (when amount > 0), then arrivalPurchases */ ]
}
```

The numbers above illustrate the shape only.

### Rules

- **Without arrival rates** (Free, the Strategy Lab, a scenario with no arrival, `considerAnnuities: false`): `arrivalPurchases` is `[]`, and everything else is exactly today's.
- **`source.funding`** is `"TaxDeferred"` for a Tax Deferred arrival (a pre-tax annuity: every payment is ordinary income) and `"AfterTax"` otherwise (the price is its basis). An arrival purchase's source amounts are all 0.
- **The Retire On purchase** never takes arriving money.
- **Each kept arrival purchase** has `spendWith > spendWithout`.
- **The cap.** The final plan holds at most 3 annuities: the scenario's own plus every kept purchase.
- **`teaser`** is unchanged. It reads `purchase` only.

## Free and access

- Arrival rates are given only to visitors whose access `Can("annuity")` and who left "Consider buying an annuity" ticked (Optimal page).
- The COLA candidates follow `annuity-cola`, and a woman's rate `annuity-gender`, as today.
- A Free visitor's arrival amounts are refused (403) before any search, as today.
