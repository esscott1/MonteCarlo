# Requests: the `care` event kind

Every endpoint that takes `spendingEvents` (`/api/run`, `/api/run/optimize`, `/api/run/optimize-social-security`, `/api/run/stop-work`, `/api/run/stop-work/one-more-year`, `/api/optimal`) takes it as in `specs/032-life-phases/contracts/requests.md`, with one more kind.

## The event

```json
{ "kind": "care", "date": "2054-07-07", "monthlyChange": 1000, "futureDollars": true }
```

| Field | Rule |
|---|---|
| `kind` | `mortgage`, `medicare`, `other` or `care` |
| `date` | required; from the plan start to the day before the plan ends, as for mortgage and other |
| `monthlyChange` | a finite number, signed |
| `futureDollars` | boolean |

No age is sent. A `name`, `premium` or `costs` on a `care` event is ignored, as on a mortgage event.

## Errors (400, keyed)

| Key | Message | When |
|---|---|---|
| `spendingEvents[i].kind` | Must be mortgage, medicare, other or care. | any other kind (the message names the new kind) |
| `spendingEvents` | Later-life care can be added only once. | more than one `care` event |

Every other check and message is unchanged, and so is the 403 for a visitor without `graduated-withdrawals` (`spendingEvents[i]`, any kind).

## What the engine gets

`SpendingEvent(date, monthlyChange × 12, futureDollars)`, exactly as for an Other event with the same date and amount. Responses are unchanged.
