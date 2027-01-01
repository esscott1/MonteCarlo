# Research: Your age beside the Social Security start date

## R1. Counting years and months

**Decision**: add `ageOn(birthdate, date)` to `date-fields.js`, returning `{ years, months }`, or null when `wholeAge` is null. `years` is `wholeAge`; `months` is the largest 0 to 11 for which `addMonths(birthdate, years * 12 + months)` is on or before the date.

**Rationale**: `wholeAge` and `addMonths` already hold the page's rules for February 29 and short months. Adding all the months to the birthdate itself, not to the last birthday, keeps the birth day: for a February 29 birthday the month after February 28, 2034 is complete on March 29, not March 28.

| Born | Date | Age |
|---|---|---|
| 1969-07-07 | 2031-07-07 | 62, 0 months |
| 1969-07-07 | 2033-08-07 | 64, 1 month |
| 1969-07-07 | 2033-11-06 | 64, 3 months |
| 1969-07-07 | 2033-11-07 | 64, 4 months |
| 1969-07-07 | 2034-07-06 | 64, 11 months |
| 1969-07-07 | 2039-07-07 | 70, 0 months |
| 1969-08-31 | 2033-02-28 | 63, 6 months |
| 1972-02-29 | 2034-02-28 | 62, 0 months |
| 1972-02-29 | 2034-03-28 | 62, 0 months |
| 1972-02-29 | 2034-03-29 | 62, 1 month |

**Alternatives considered**: dividing days by 365.25, as the engine does for its age gate: it can be a day off at a birthday.

## R2. Keeping it in step

**Decision**: write the age in `Inputs.refreshDateFields`, after the dates' own checks, as `refreshPlanAge` is. It shows only when the page's text has loaded and both the birthdate and the start date have a value and are valid. A page without the element (the Spending Optimizer) is skipped.

**Rationale**: every change in FR-003 already reaches it:

| Change | How |
|---|---|
| Typed or picked | the form's `input` and `change` listeners |
| 62nd-birthday default | written on the birthdate's own event, before the form's listener; on leaving an empty start date, before the form's `focusout` listener |
| Optimize, Optimize Social Security, hand-off, shared link | each calls `refreshDateFields` before it runs |
| Uploaded file and Undo | `Inputs.refreshFilled` |
| Gordon | `setValue` fires bubbling `input` and `change` events |
| Language switch | the `i18n:change` listener |

Validity already covers incomplete, empty and out-of-range dates.

**Alternatives considered**: listeners of its own in `app.js`: page fills fire no bubbling events, so each fill would need another call.

## R3. Where it goes

**Decision**: wrap the start date's `<label>` in a `div.date-with-age` and put `<span class="subgroup-hint" id="ss-age" hidden></span>` after the label. The wrapper is a wrapping flex row aligned to the bottom, so the age sits beside the input and drops under it when the row is too narrow. The input gets `aria-describedby="ss-age"`.

**Rationale**: outside the label, the age doesn't become part of the field's name, and the field's own message line, which the script puts right after the input, stays under it. `aria-describedby` has screen readers read the age with the field (FR-006), as Plan through age does with its line.

**Alternatives considered**: inside the label, beside the input: the message line would land between the two, and the age would join the field's name.
