# Contracts

## GET /api/spia-rate

| Parameter | Rule |
|---|---|
| `age` | Required, 0-120 (as today) |
| `sex` | `male` (default) or `female`; `female` needs `annuity-gender` (as today) |
| `wait` | New, optional, default 0: whole months from purchase to first payment, 0-24. Otherwise a 400 keyed `wait`: "Wait must be a whole number of months from 0 to 24." |

The response keeps its fields. What changes:

- `monthlyPer100k` is always a number (it was null outside 55-80).
- `estimated` is true for any age without a published figure, any age outside 55-80, and any `wait` above 0.
- `reason` is `"age"` outside 55-80, now meaning "estimated beyond the published ages", and null otherwise.

For `age` 55-80 without `wait`, the response is the same as today. Access is unchanged (403 without `annuity`).

## SpiaPayoutModel

- `MonthlyPer100k(age, sex)`: unchanged, null outside 55-80. The Optimizer's.
- `RateFor(age, sex, waitMonths = 0)`: new, always a rate and whether it's estimated.

## window.AnnuityPayment (annuity-payment.js; no DOM, no text)

- `COLA_FACTOR`: 0.9 (`PagesTests` keeps it equal to Core's).
- `age(birthdate, purchaseDate)`: years, day count ÷ 365.25, held to 0-120.
- `waitMonths(purchaseDate, startDate)`: whole months between them, 0-24.
- `monthly(per100k, price, cola)`: whole dollars; null when the rate or price isn't a positive number.
- `matches(a, b)`: within one dollar.

## Hand-off (sessionStorage `simulatorHandoff`, version 3)

Each entry in `annuities` may carry `sex` (`male` or `female`). Missing means as today.

## Shared links

No change: version 4, same fields.
