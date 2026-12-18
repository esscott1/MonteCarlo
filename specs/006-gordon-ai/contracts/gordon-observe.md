# Contract: Gordon on the Observe page

All need the Observe token in `X-Observe-Token` (`ObserveAccessToken.Allows`); without it, 401.

## Switches (existing endpoints, one more switch)

- `GET /api/features` adds `gordonAi: { on, changedAt }` beside `gordon`.
- `PUT /api/features/gordon-ai` with `{ "on": false }` flips it; logged like the others.
- `GET /api/me` adds `gordonAi` (bool) beside `gordon`, for every visitor, and `gordonMaxMessageChars` (the longest-message setting) for visitors with the `gordon` feature, so the panel's text box can enforce it.

## `GET /api/gordon/settings`

```json
{
  "settings": [
    { "name": "questionsPerHour", "value": 50, "default": 50, "min": 1, "max": 500, "changedAt": null }
  ],
  "usage": {
    "today": { "date": "2026-12-18", "questions": 12, "inputTokens": 48210, "outputTokens": 5120, "cacheReadTokens": 30100 },
    "days": [ { "date": "2026-11-19", "questions": 0, "inputTokens": 0, "outputTokens": 0, "cacheReadTokens": 0 } ]
  }
}
```

`settings` lists the five settings in the data model's order; `days` is the last 30 days, zero-filled, oldest first, today included.

## `PUT /api/gordon/settings/{name}`

- Body `{ "value": 20 }` sets it; `{ "reset": true }` puts it back to its default (removing the saved value).
- 200 with the same body as the GET.
- 400 validation problem keyed `value` when it isn't a whole number within `min`-`max` ("Must be a whole number from 1 to 500."); the old value stays.
- 404 for an unknown name.
- Each change logged: `Observe: Gordon setting {Name} changed from {Old} to {New} by {Address}.`
- Takes effect from the next question (FR-025).

## The page

Observe gets a **Gordon** section (`<details class="observe-section" data-section="gordon">`, English only like the rest of Observe) after Features: the AI switch, the five settings (each a number field with its range, Save, and Reset to the default shown beside it), and the usage table (today, then the last 30 days). The existing Enable Gordon switch stays in Features.
