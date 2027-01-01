# Data Model: Life Phases - an age beside every event's date, and a Later-life care event

Nothing is stored on the server. These are the page's values and what leaves the page.

## Event (changed: a fourth kind)

| Field | Kinds | Notes |
|---|---|---|
| `kind` | all | `mortgage`, `medicare`, `other`, and now `care` |
| `date` | all | `yyyy-mm-dd`. Medicare's is worked out; the others are entered, by date or by age |
| `monthlyChange` | mortgage, other, care | signed; care defaults to 1000 |
| `futureDollars` | all | care defaults to true |
| `name` | other | unchanged |
| `premium`, `costs` | medicare | unchanged |

Rules:

- At most 7 events (unchanged); at most one `medicare` (unchanged); at most one `care` (new), on the page and on the server.
- An entered date is from the plan start to the day before the plan ends (unchanged).
- To the engine every kind but Medicare is `SpendingEvent(date, monthlyChange × 12, futureDollars)` (unchanged).

## Event age (new, page only)

- The visitor's age on the event's date, to the nearest whole year: completed years, plus one when the next birthday is nearer than the last.
- Typing a whole number sets `date` to the birthday at that age.
- Empty and disabled while the birthdate isn't a plausible date.
- Never in a request, the saved file, the shared link or the hand-off.

## Follows the tab's age (new, care only)

- A care event added from the dropdown follows the tab's Later-life care age: its date is the birthday at that age, or the plan start when that birthday is earlier.
- It stops following, for good, when the visitor types in its date or age.

| Where | Is it kept? |
|---|---|
| The page | yes (`data-follows` on the row) |
| Saved-inputs file, version 3 | yes (`followsAge`) |
| Shared link, version 6 | no: the event opens with its date, not following |
| Hand-off to the Scenario runner | no: the same |
| A request | no |

## Versions

| What | Before | After | Difference |
|---|---|---|---|
| Saved-inputs file | 2 | 3 | events may hold one `care` event |
| Shared link | 5 | 6 | event kind letter `c` |
| Hand-off | 4 | 4 | unchanged; `spendingEvents` may hold a `care` event |
