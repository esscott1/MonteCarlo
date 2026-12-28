# Contract: the Optimizer's purchase decision

Applies to the `result` event of `POST /api/optimal` and `POST /api/run/optimize` (`SpendOptimum.purchase`, `SpendOptimum.arrivalPurchases[]`, `SpendOptimum.purchases[]`). The Free `teaser` event is unchanged in shape.

## Before

```json
"purchase": {
  "amount": 1000000, "monthlyPayment": 6314, "annualIncrease": 0, "...": "...",
  "source": {
    "funding": "TaxDeferred", "fromTaxDeferred": 1000000, "fromBrokerageBasis": 0, "fromBrokerageGain": 0,
    "brokerageSaleTax": 0, "fromRothBasis": 0, "fromRothGain": 0
  }
}
```

## After

```json
"purchase": {
  "amount": 1000000, "monthlyPayment": 6314, "annualIncrease": 0, "...": "...",
  "funding": "TaxDeferred"
}
```

- `funding`: `"TaxDeferred"` or `"AfterTax"`. `source` is gone.
- The plan-start purchase is dated the plan start date, which is the request's `retirementDate`. It isn't repeated in the decision.
- `arrivalPurchases[i]` keep `purchaseDate` and `arrivalIndex`, and carry `funding` in place of `source`.
- `replacedPurchases` (#151) is unchanged. It can now name any annuity the request held, since every one is a planned purchase.
- `amount: 0` still means nothing helped.

## Meaning

The decision describes a purchase that the plan's engine runs make in each market. Nothing is taken from the balances in advance, so the request's balances are the plan's balances.
