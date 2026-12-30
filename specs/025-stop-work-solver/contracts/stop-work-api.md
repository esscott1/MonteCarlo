# Contract: stop-work endpoints

Both take the Scenario runner's request (the body of `/api/run/optimize`) with extra fields, and answer with JSON. No page calls them.

## `POST /api/run/stop-work`

Extra request fields:

| Field | Type | Rule |
|---|---|---|
| `monthlySpend` | number | required, above 0; today's dollars a month |
| `survivalTarget` | number | 50 to 99; omitted means 82.5 |

`employment.endDate` is ignored: it may be missing or anything. `employment.startDate` is required with pay, as elsewhere. `withdrawal` stays required as the runner sends it; `monthlySpend` replaces it as the starting amount.

Response:

```json
{
  "outcome": "years",
  "monthlySpend": 12000,
  "survivalTarget": 82.5,
  "workYears": 4,
  "lastDayWorked": "2030-12-31",
  "ageThen": 61,
  "survival": 0.8323,
  "socialSecurity": { "age": 67, "startDate": "2036-07-07", "monthlyAmount": 2750 },
  "annuities": [
    { "purchaseDate": "2027-01-01", "amount": 900000, "monthlyPayment": 5700, "cola": false,
      "funding": "taxDeferred", "rateAsOf": "2026-10-01" }
  ],
  "replacedPlannedAnnuities": [],
  "planEnd": { "date": "2067-01-01", "age": 97 },
  "best": null,
  "notModeled": ["401k", "stateTax", "preMedicareHealthcare"]
}
```

(The figures are illustrative.)

- `outcome`: `years`, `stopNow`, `notReachable` or `noJob`. Which fields each has is in [data-model.md](../data-model.md); a field that doesn't apply is `null`, and a list is empty.
- `survival` and `best.survival` are fractions from 0 to 1. `best` is `{ "survival": 0.25, "workYears": 40 }`, for `notReachable` only.
- `ageThen` is whole years: on the last day worked, or on the plan start for `stopNow`.
- `annuities` are the purchases the solver adds, on which the answer depends; planned annuities in the request stay as entered unless replaced. `funding` is `taxDeferred` or `afterTax`. `amount` is what the plan asks to buy; `monthlyPayment` is the first year's for a COLA annuity.
- `replacedPlannedAnnuities` are the positions, from 0, of the request's annuities the answer replaces.
- `socialSecurity.monthlyAmount` is in today's dollars.
- `notModeled` is always all three codes. The consumer words them.

## `POST /api/run/stop-work/one-more-year`

Extra request fields: `survivalTarget` as above, and `workYears` (required whole number, 0 to the horizon `years`): the answer already given. No `monthlySpend`.

```json
{
  "outcome": "compared",
  "survivalTarget": 82.5,
  "workYears": 4,
  "monthlySpend": 9120,
  "monthlySpendOneMoreYear": 9480,
  "difference": 360,
  "notModeled": ["401k", "stateTax", "preMedicareHealthcare"]
}
```

- `outcome`: `compared`, `noLongerFits` (the second figure and `difference` are `null`) or `noJob` (all three are `null`).

## Refusals

As `/api/run/optimize`, checked in this order:

1. **400** validation problem: the runner's own field errors, plus

| Key | Message |
|---|---|
| `monthlySpend` | `Monthly spend must be greater than 0.` |
| `survivalTarget` | `Survival target must be from 50 to 99.` |
| `workYears` | `Work years must be from 0 to the plan's horizon.` |

2. **403** validation problem: without `optimizer-full`, `monthlySpend` (or `workYears`) with `The stop-work date solver is a Plus feature.`, together with the runner's locks on paid inputs.

Each message has a `server.*` template in English and Spanish.

## Behaviour

- The same request gets the same answer while the annuity rates are unchanged.
- If the caller disconnects, the work stops.
