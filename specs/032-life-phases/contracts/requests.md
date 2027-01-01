# Contract: events in the requests

`spendingEvents` replaces `withdrawalChanges` in `/api/run`, `/api/run/optimize`, `/api/run/optimize-social-security`, `/api/run/stop-work`, `/api/run/stop-work/one-more-year` and `/api/optimal`. It has the same shape and meaning everywhere. Leaving it out, or sending `[]`, means none.

```json
"spendingEvents": [
  { "kind": "mortgage", "date": "2036-05-01", "monthlyChange": -500, "futureDollars": true },
  { "kind": "medicare", "date": "2034-07-01", "premium": 1400, "costs": 432, "futureDollars": false },
  { "kind": "other", "name": "Travel", "date": "2030-01-01", "monthlyChange": 300, "futureDollars": false }
]
```

## Checks (400, keyed by field)

| Key | Rule |
|---|---|
| `spendingEvents` | at most 7; at most one `medicare` |
| `spendingEvents[i].kind` | one of the three |
| `spendingEvents[i].date` | from the plan's start to the day before it ends; for `medicare`, the first of the 65th-birthday month, and under 65 at the plan's start (that first of the month may be just before a plan that starts later in it) |
| `spendingEvents[i].name` | `other`: 1 to 40 characters |
| `spendingEvents[i].monthlyChange` | a finite number (`mortgage`, `other`) |
| `spendingEvents[i].premium`, `.costs` | 0 or more (`medicare`) |

After those, a visitor without `graduated-withdrawals` gets a 403 keyed `spendingEvents[i]` for each event.

## Responses

`/api/run`'s output and the Optimizer's result gain `spendingBelowZeroYear`, a calendar year, present only when events take spending below 0. The teaser doesn't carry it.
