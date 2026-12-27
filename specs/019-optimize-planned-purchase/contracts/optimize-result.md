# Contract: Optimize's result event

`POST /api/run/optimize` streams NDJSON as today. Only the `result` event's `optimum` gains one field.

## Added: `optimum.replacedPurchases`

It's written only when Optimize replaced at least one planned purchase. Otherwise it's absent, and the event is byte for byte what it was.

```json
"replacedPurchases": [ { "annuityIndex": 0, "spendIfKept": 0, "spendIfReplaced": 0 } ]
```

The spend values in the example are placeholders. `annuityIndex` counts the request's `annuities` from 0. The rest of `optimum` describes the plan without the replaced purchases. `purchase` and `arrivalPurchases` say what Optimize bought instead (nothing, when its purchase amount is 0 and the arrival list is empty).

## Unchanged

`start`, `progress`, `teaser`, `done`, `error`, and every other field. `start.totalSteps` includes the replace checks when the scenario has planned purchases.

## The hand-off note (`en.json`/`es.json`)

| Key | English |
|---|---|
| `runner.handoff.replaced` | Replaced your {price} annuity planned for {date} with {bought}. |
| `runner.handoff.replacedNow` | a {amount} annuity bought now |
| `runner.handoff.replacedOn` | a {amount} annuity bought on {date} |
| `runner.handoff.removed` | Removed your {price} annuity planned for {date}: the plan spends more without it. |
