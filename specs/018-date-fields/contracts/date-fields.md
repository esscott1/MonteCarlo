# Contract: the shared date-field scripts

Page scripts only. The HTTP API is unchanged (FR-010).

## `date-fields.js` → `window.DateFields`

No DOM and no text. Loaded before `inputs.js` on the Scenario runner and the Optimizer. Pinned by `tools/date-fields/date-fields.test.mjs`.

| Member | Signature | Returns |
|---|---|---|
| `FIRST_TAX_YEAR` | number | 2026, equal to Core's `FederalTaxBrackets.Year` (a page test checks) |
| `EARLIEST`, `LATEST` | string | `'1900-01-01'`, `'2200-12-31'`: the fallback bounds |
| `KINDS` | string[] | The seven field kinds below |
| `isPlausible(value)` | `(string?) → boolean` | True for a real `yyyy-mm-dd` date with a year of 1900-2200 |
| `addDays(iso, n)`, `addMonths(iso, n)`, `addYears(iso, n)` | `(string, number) → string` | As `app.js`'s today: month-end and Feb 29 clamped like `DateOnly` |
| `today(date?)` | `(Date?) → string` | The visitor's local date as `yyyy-mm-dd` |
| `range(kind, facts, today)` | `(string, { birthdate?, retirementDate?, years?, owned?, purchaseDate? }, string) → { min, max }` | The bounds in research R5; a missing or implausible fact gives `EARLIEST`/`LATEST` for the bound it sets |
| `inRange(value, range)` | `(string, {min,max}) → boolean` | `min <= value <= max` (string order works for `yyyy-mm-dd`) |

## `inputs.js` → additions to `window.Inputs`

| Member | Behaviour |
|---|---|
| `setDate(input, value)` | Writes `value` unless the input has focus. Returns whether it wrote. For followers and defaults only; page fills set `.value` directly |
| `initDateFields(form, { facts, rules })` | Every `input[type="date"]` in the form, now or added later (event delegation on the form). See below |
| `refreshDateFields(form, { left, quiet, language })` | Recomputes every date field's `min`/`max` and message. Pages call it with no options after changing a fact without an input event (rows added, hand-offs, before a programmatic run) |
| `addDateRule(form, kind, rule)` | Registers a field's own rule (`(input) => message`, or `''`), checked after its range. `initEmployment` registers the job dates' |

`initDateFields(form, options)`:
- `options.facts(input)` gives the row facts (`owned`, `purchaseDate`) for an annuity field. The form's birthdate, plan start and horizon are read by `inputs.js` itself.
- `options.rules[kind](input)` gives a field's own message, or `''`. The Employment tab's checks are registered here by `initEmployment`.
- On every `input` or `change` in the form, and on `i18n:change`:
  - each date field's `min`/`max` and custom validity are recomputed;
  - message lines follow the transitions in [data-model.md](../data-model.md).
- On `focusout`, the field's line is shown or hidden.
- On `invalid`, the line is shown.
- The message line is a `<span class="date-message" aria-live="polite">` placed right after the input, inside its label (a column), so it's announced when it changes and read with the field's label; no `aria-describedby` (it would read the message twice).
- A click anywhere in the form (capture phase) also recomputes, so Run's and Optimize's own validity checks see dates a page fill set without an event.
- It never writes a field's value.

## Messages (`en.json`, `es.json`)

| Key | English |
|---|---|
| `inputs.date.range` | `Enter a date from {min} to {max}.` |
| `inputs.date.incomplete` | `Enter a complete date.` |

`{min}` and `{max}` are formatted by `Inputs.formatAsOf` in the page's language. Gordon's tightened steps reuse or reword their existing `gordon.retry.*` keys. Any new or reworded key gets its Spanish, and the review sheet is regenerated.
