# Research: "Plan through age"

## R1. What the form holds

**Decision**: the input is renamed `planThroughAge`, and there is no hidden `years` input.

**Rationale**: the years follow three inputs, so a stored copy could be out of date when something reads it: the pages set dates without events when a link, hand-off or Gordon fills them. Working the years out at each read can't be stale.

**Alternatives considered**: a hidden `years` input kept in step (fewer edits, but order-dependent, and the browser would restore it separately on Back); keeping the name `years` for an age (misleading, and a missed reader would send 95 years).

## R2. The rule

**Decision**, in `date-fields.js`, on `yyyy-mm-dd` strings:

- `wholeAge(birthdate, date)`: calendar birthdays passed. A birthday on the date counts. February 29 falls on February 28 in other years, through the file's own `addYears`.
- `yearsToAge(birthdate, start, age)`: `age - wholeAge(birthdate, start)`.
- `ageAfterYears(birthdate, start, years)`: the inverse, for links and hand-offs.
- `planAgeRange(birthdate, start, maxYears)`: `{ low, high }`, low one more than the age at the start, high 110 or the age that makes `maxYears`, whichever is less. The Optimizer passes 100; the Scenario Runner passes none.

Each returns null unless both dates are plausible and the start is after the birthdate.

**Rationale**: calendar birthdays, not days ÷ 365.25, which can be a hair under a whole number on a birthday. That division is the engine's own for the 59½ gate and isn't touched.

**Known**: someone born February 29 whose plan starts February 28 can, in a leap year, end one day before the birthday that makes the entered age. The years are still the ones the rule gives.

## R3. Reading and writing the years

**Decision**: `Inputs.planYears(form)` returns the years while the dates are plausible and the age is a whole number in range, else null. Its readers:

| Reader | File |
|---|---|
| `lastArrivalYear` (money arriving, life phases) | `inputs.js` |
| `dateFacts` (every date field's range) | `inputs.js` |
| `annuityStartRange` | `app.js` |
| `runRequest` | `app.js` |
| `readRequest` | `optimal.js` |
| Gordon's `get()` (0 when null, as an empty field gave) | `gordon.js` |

`Inputs.setPlanYears(form, years)` writes the age and is called by the hand-off and link fills **after** the birthdate and start date and before anything that checks the plan's length. Gordon's `setHorizon` sets the same age through his own `setValue`, which sends the events his other actions do.

**Listeners** on `years` move to `planThroughAge`: the money-arriving check (which also gains `birthdate`), the annuity rows and the life phases on both pages.

## R4. The message and the line

**Decision**: `refreshDateFields` also checks the age field and writes the line. The part of its loop that shows a field's message (on leaving the field, when another input makes it wrong, never while typing) becomes a small function both use. The age's `min` and `max` are kept at the range so the arrows stay inside it.

The age is checked only while the birthdate and start date are themselves valid; otherwise it has no message of its own and the run stops on the date. The line shows while all three are valid.

**Rationale**: that function already runs on every edit, click, fill and language switch, and only shows text once translations have loaded.

**Alternatives considered**: a separate behaviour for the age (the same rules twice, and a second list of places to call it).

## R5. The line's place

**Decision**: a `p.subgroup-hint#plan-end` under the field in the same grid cell, tied by `aria-describedby`, as #165 did for the start date. That wrapper's class `.plan-start` is renamed `.field-with-hint` and shared.
