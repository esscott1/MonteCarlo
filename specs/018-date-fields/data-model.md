# Data model: date fields

No stored data and no request or response change. The model is the page's own state for its 11 date fields.

## Date field

One `<input type="date">` on the Scenario runner (7) or the Optimizer (4).

| Attribute | Meaning |
|---|---|
| `kind` | The field's name without a row index: `birthdate`, `retirementDate`, `socialSecurityStartDate`, `employmentStartDate`, `employmentEndDate`, `annuityPurchaseDate`, `annuityStartDate` |
| `min`, `max` | From `DateFields.range(kind, facts, today)`. Always set, so the year has four digits |
| `default` | The value put back when the visitor leaves it empty: plan start (`annuityPurchaseDate`, `employmentStartDate`), 62nd birthday (`socialSecurityStartDate`). None for the others |
| `follows` | The field it copies until the visitor changes it: `socialSecurityStartDate` follows `birthdate`, `employmentStartDate` follows `retirementDate` |
| `touched` | Set once the visitor has left the field. Shows its message line from then on |
| `message` | The first of: incomplete (`badInput`), out of range, the field's own rule (the job dates). Empty when valid |

**Validation rules** (R5 in [research.md](research.md)):
- A value outside `min`-`max` is out of range.
- A partly typed date (`badInput`) is incomplete.
- `required` stays as in the HTML (the job end's requirement is its own rule, while there's pay).

**State transitions** of the message line:

| Situation | Line |
|---|---|
| Field has focus | Unchanged (never shown or hidden while typing) |
| Focus leaves, message not empty | Shown |
| Focus leaves, message empty | Hidden |
| A run stops on it (`invalid`) | Shown |
| Another input changes and makes it invalid | Shown |
| Another input changes and makes it valid | Hidden |
| Language changes | Rewritten in the new language |

## Plausible date

A `yyyy-mm-dd` string that is a real calendar date with a year from 1900 through 2200 (`DateFields.isPlausible`). It's the only kind of date that:
- a following field copies;
- a range is computed from;
- the SPIA rate is looked up for;
- the age line or the earnings-test note reads.

## Facts for a range

`{ birthdate, retirementDate, years, owned, purchaseDate }`:
- the form's values;
- for an annuity row, whether it's already owned and its purchase date.

A fact that isn't plausible counts as missing. A range that needs a missing fact uses `1900-01-01` and/or `2200-12-31`.
