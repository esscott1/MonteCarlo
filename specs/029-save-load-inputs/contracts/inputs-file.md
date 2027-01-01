# Contract: the saved inputs file, version 1

A UTF-8 JSON file named `financial-freedom-<runner|optimizer>-inputs-<yyyy-mm-dd>.json`. All values are made up.

```json
{
  "format": "financial-freedom-planner-inputs",
  "version": 1,
  "page": "runner",
  "saved": "2027-01-15",
  "inputs": {
    "shared": {
      "balancesAsOf": "2027-01-01",
      "birthdate": "1969-07-07",
      "filingStatus": "single",
      "planThroughAge": "95",
      "assets": {
        "stockAllocation": "60", "stockReturn": "8", "stockStdDev": "19",
        "bondAllocation": "30", "bondReturn": "4.5", "bondStdDev": "4",
        "cashAllocation": "10", "cashReturn": "3.5", "cashStdDev": "1",
        "stockBondCorrelation": "0.1"
      },
      "taxDeferred": "500000",
      "roth": { "basis": "30000", "gain": "7500" },
      "brokerage": { "basis": "200000", "gain": "250000" },
      "allowRothConversions": true,
      "moneyArriving": [{ "amount": "250000", "years": "5", "kind": "afterTax" }],
      "job": { "monthlyPay": "5000", "startDate": "2027-01-01", "lastDay": "2030-06-30" },
      "standardDeduction": "16000"
    },
    "runner": {
      "monthlySpending": "8000",
      "iterations": "99",
      "socialSecurity": { "startDate": "2031-07-07", "monthlyAmount": "2500" },
      "annuities": [
        {
          "type": "dia", "price": "200000", "paidWith": "taxDeferred", "purchaseDate": "2030-01-01",
          "startDate": "2031-01-01", "cola": false, "ownQuote": true, "monthlyPayment": "1300"
        }
      ],
      "lifePhases": [{ "monthlyAmount": "7000", "year": "8", "date": "2035-01-01" }]
    }
  }
}
```

With `"page": "optimizer"`, `inputs` has `optimizer` in place of `runner`:

```json
{
  "simulatedMarkets": "500",
  "minimumConfidence": "80",
  "maximumConfidence": "85",
  "chooseMix": false,
  "socialSecurity": { "at62": "2500", "at67": "3600", "at70": "4500" },
  "considerAnnuities": true,
  "annuityGender": "male",
  "lifePhases": [{ "monthlyChange": "-1000", "year": "8", "date": "2035-01-01" }]
}
```

## Rules

- **Text fields** are strings as entered, `""` when empty, 100 characters at most (the writer cuts a longer entry, so a saved file always loads). Money has no `$` or commas. Percents are percents (`"60"`). Dates are `yyyy-mm-dd` or `""`.
- **Choices**: `filingStatus` `single`/`married`; `kind` `afterTax`/`taxDeferred`; `type` `spia`/`dia`; `paidWith` `taxDeferred`/`afterTax`; `annuityGender` and `rateSex` `male`/`female`; `simulatedMarkets` `"500"`/`"333"`/`"167"`.
- **Rows**: `moneyArriving` 1 to 3; `annuities` 0 to 3; `lifePhases` 0 to 5.
- **Optional fields**: `roth.total` and `brokerage.total`, the total a Free visitor entered; an annuity's `startDate` (DIA only, required then), `monthlyPayment` (with `ownQuote` true, required then) and `rateSex`. Everything else is required.
- `assets` in an Optimizer file is the visitor's own mix, never one the Optimizer chose.
- Never in a file: results, annuities the Optimizer bought, codes or passphrases, language, theme, open tab.

## Versions

A version's shape never changes. A new or changed input means a new version, and the reader upgrades each older version to the newest before filling. A test keeps one example file of every version.
