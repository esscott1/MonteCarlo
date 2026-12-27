# Research: Date fields you can type into or pick from a calendar

Decisions for [plan.md](plan.md), from reading the current code (`app.js`, `inputs.js`, `optimal.js`, `gordon-script.js`,
`index.html`, `optimal.html`, `styles.css`, the request validators) and from the browser check made when #149 was filed.

## R1. Why the purchase date can't be typed

- **Decision**: Remove the purchase date's self-filling from `updateAnnuityRow`. Its default (the plan start) is filled only:
  - when Paid with changes to a balance and the field is empty;
  - when the visitor leaves the field empty.
- **Rationale**:
  - Chrome reports a date field's value as `''` while a segment holds a partial entry (typing "0" of "01").
  - That fires `change`, so the rows' change handler runs `updateAnnuityRow`.
  - `updateAnnuityRow` then runs `if (fromBalance && !purchase.value && isIsoDate(retire)) purchase.value = retire`, which overwrites the field mid-typing. The browser check logged `change:(empty)` followed by `SET value=2027-01-01` on every zero.
- **Alternatives considered**:
  - Debouncing the change handler. Rejected: it only narrows the window.
  - Ignoring `change` while the field has focus. Rejected: the row's other updates (the DIA start's range, the COLA rule) should still follow a complete date.

## R2. One plausible-date check for everything that follows a date

- **Decision**: A new script, `date-fields.js` (`window.DateFields`), with no DOM and no text, like `run-sort.js`. It provides:
  - `isPlausible(value)`: a `yyyy-mm-dd` string whose year is 1900-2200 and which is a real calendar date.
  - The date arithmetic now in `app.js` (`addDays`, `addMonths`, `addYears`), moved here so both pages and the tests share one copy.
- **Callers**: every place that reads a date to follow it switches from `isIsoDate` (format only) to `isPlausible`:
  - the Social Security start following the birthdate;
  - the job start following the plan start;
  - `planEnd`, `purchaseDateOf`, the DIA start's bounds and `updateColaRule`;
  - `annuityRateKey` (the SPIA rate lookup);
  - the Graduated Withdrawals age line (`ageOnJanuaryFirst`, the first calendar year);
  - `updateEarningsTestNote`;
  - `Inputs.lastArrivalYear`.
- **Rationale**: Today `isIsoDate("0002-01-15")` is true, so a half-typed year flows into other fields. For example, typing a purchase year "0002" puts the DIA start's bounds in year 0002 and clamps the start date to them.
- **Alternatives considered**:
  - A plausibility check inside each caller. Rejected: it's the duplication FR-004 rules out.
  - Putting the check in `inputs.js`. Rejected: that script calls `t()` and touches the DOM, so a Node test can't load it bare.

## R3. No writes into a focused field

- **Decision**: `Inputs.setDate(input, value)` writes a date only when `document.activeElement !== input`.
  - Followers use it: the Social Security start, the job start, the DIA start's move inside its bounds, and the purchase default.
  - Page fills (the Optimizer's hand-off, shared links, Gordon, Optimize, Optimize Social Security) keep setting `.value` directly. They never run while the visitor is typing in that field, and they must not be blocked (spec edge case).
- **Rationale**:
  - FR-002 is about the visitor's own typing.
  - Followers write into *other* fields, so the guard rarely matters for them. It matters for the DIA start: if the visitor is typing in it while a change elsewhere fires `updateAnnuityRow`, it must not be clamped mid-typing.
- **Alternatives considered**: Blocking all writes into a focused field, page fills included. Rejected: Gordon's `setValue` and the hand-off could then be ignored if focus happened to sit there.

## R4. Leaving a field empty

- **Decision**: On `focusout` with an empty value:
  - **Purchase date**: back to the plan start (when it's plausible).
  - **Social Security start**: back to the 62nd birthday, and it follows the birthdate again.
  - **Job start**: back to the plan start, and it follows the plan start again (its `data-chosen` flag is removed).
  - **Every other field**: stays empty. Its `required` check, or the Employment tab's own messages for the job end, stop a run as today.
- **Rationale**: This is the spec's edge case "Leaving a field empty". A field that had stopped following because it was typed in starts following again once its own value is cleared, which is what leaving it empty means.
- **Alternatives considered**: Filling the default on `input` when empty. Rejected: that's the bug in R1.

## R5. Ranges for every field

- **Decision**: `DateFields.range(kind, facts, today)` returns `{ min, max }` for each kind of date field. `facts` holds:
  - the form's birthdate, plan start and horizon;
  - for an annuity row: whether it's owned and its purchase date.

  When a fact it needs isn't plausible, it falls back to `1900-01-01` and `2200-12-31`, so the year stays at four digits.

  | Kind | Earliest | Latest | Server rule it sits inside |
  |---|---|---|---|
  | `birthdate` | today − 100 years | today | today − 120 years to today (`RunRequest`, `OptimalRequest`) |
  | `retirementDate` | the later of Jan 1 of `FIRST_TAX_YEAR` and birthdate + 1 day | birthdate + 100 years | the same (`> Birthdate`, `>= Jan 1 of FederalTaxBrackets.Year`, `<= Birthdate.AddYears(100)`) |
  | `socialSecurityStartDate` | birthdate + 62 years | birthdate + 70 years | the same |
  | `employmentStartDate` | birthdate | plan end − 1 day | before the plan ends; no lower limit |
  | `employmentEndDate` | plan start + 1 day | plan end | after the plan start; no upper limit |
  | `annuityPurchaseDate` | plan start | plan end − 1 day | the same (as today) |
  | `annuityStartDate`, planned | purchase + 1 day | purchase + 2 years | the same, and before the plan ends |
  | `annuityStartDate`, owned | today + 2 years | plan end | at least today + 2 years; no upper limit |

  - `FIRST_TAX_YEAR` (2026) is a constant in `date-fields.js`. A page test keeps it equal to Core's `FederalTaxBrackets.Year`.
  - The minimum and maximum are written to the fields' `min`/`max` attributes, which caps the year at four digits and opens the calendar within range.
- **Rationale**:
  - These are FR-005's ranges.
  - Ranges stricter than the server's (birthdate, job dates, an owned DIA's latest date) sit inside its rules, as FR-010 allows.
  - One pure function lets a Node test pin all eight cases and the fallbacks.
- **Alternatives considered**: Only a four-digit cap (`max="9999-12-31"`). Rejected: the spec asks for sensible ranges and in-range calendars.
- **Consequence for page fills**: a job end the page didn't check could now fall outside its range: one after the plan end from Gordon, a shared link or a hand-off.
  - Per the spec's edge case, the date isn't rewritten. Its message shows and Run stops on it.
  - Gordon's own steps are tightened so it never fills a date outside its range:
    - the birthdate within 100 years (its age answer to 100, not 110);
    - the job end on or before the plan end.

    It asks again instead.
  - Shared links and hand-offs carry dates that passed the server, and every range but the job end's and an owned DIA's latest date matches the server's rule. So only those two can be flagged, and only when the horizon is shorter than the job or annuity.

## R6. Messages: when and where

- **Decision**: `Inputs.initDateFields(form, options)` owns each date field's custom validity and a message line under it (`.date-message`, `aria-live="polite"`, inside the field's label, with no `aria-describedby`).
  - **The message**:
    - `inputs.date.range`: "Enter a date from {min} to {max}.", the dates formatted by `formatAsOf`;
    - `inputs.date.incomplete` when the browser reports a partly typed date (`validity.badInput`);
    - else the field's own rule.
  - **Own rules**: the Employment tab's checks (`checkEmployment`) move into the options as the job dates' rules, so one writer sets each field's custom validity.
  - **When the line shows**:
    - when the field loses focus;
    - when a run stops on it (the `invalid` event, which `initTabs` already uses to open the tab);
    - when a change elsewhere pushes a field out of range.
  - **When it hides**: the field is valid and doesn't have focus.
  - **Never** while the field has focus: its validity still updates, but the line does not.
  - **Language**: on `i18n:change`, messages are rewritten in the new language.
- **Rationale**:
  - FR-006 and the first clarification (on leaving the field).
  - `reportValidity()` on blur was rejected: browsers focus the field again to show their bubble, which would trap the visitor.
  - A required field left empty keeps the browser's own message, as today. It's out of this feature's scope, and shown only when a run stops.
- **Alternatives considered**: Leaving the browser's own `rangeUnderflow` message. Rejected: it's in the browser's language, not the page's.

## R7. The calendar opens from its icon

- **Decision**: No page script calls `showPicker()` or opens the calendar on a click. A page test pins that `showPicker` appears in no page script.
- **Rationale**:
  - Chrome and Edge open the calendar only from its icon or Alt+Down.
  - Current Firefox opens it from its calendar button.
  - Safari on the desktop opens its own picker when the field is focused. Preventing that would also stop clicking a part of the date, so it stays the browser's behaviour, as the spec allows ("as far as each browser's date field allows").
- **Alternatives considered**: `preventDefault` on `mousedown`. Rejected: it stops the clicked segment from being selected for typing, which is the whole point.

## R8. One width

- **Decision**: One CSS rule gives every date field on the input tabs the same width (`.tabs-tile input[type="date"]`), sized in `em` to fit a full date and the calendar icon. `sizeInputs` keeps sizing only text and number fields.
- **Rationale**:
  - Today the annuity fields measure 111.5px and the others 125.5px; their intrinsic width depends on where they sit and their state.
  - One explicit width removes the difference, whatever its cause. The value is checked in Chrome, Edge and Firefox by hand.
- **Alternatives considered**: Measuring a sample date with the canvas, as `sizeInputs` does. Rejected: a date field's width includes the browser's icon and segment padding, which a canvas can't measure.

## R9. Testing

- **Decision**:
  - **Node test** `tools/date-fields/date-fields.test.mjs`. It loads `date-fields.js` in a `vm` context, as `run-sort.test.mjs` does, and pins:
    - `isPlausible` (the 1900 and 2200 edges, half-typed years such as `0002`, 6-digit years, impossible days);
    - the date arithmetic (Feb 29, month ends);
    - every `range` kind with and without its facts.
  - **`PagesTests`** pins:
    - `date-fields.js` is loaded before `inputs.js` on both pages;
    - every `type="date"` name in both pages' HTML (template rows included) is a kind `DateFields.range` knows, so a new date field must join the shared behaviour;
    - both pages call `Inputs.initDateFields`;
    - `FIRST_TAX_YEAR` equals `FederalTaxBrackets.Year`;
    - no page script calls `showPicker`;
    - `styles.css` has the one date-width rule;
    - `app.js`'s annuity code no longer fills the purchase date from `updateAnnuityRow`.
  - **Gordon**: a `gordon-script.test.mjs` case for each tightened step.
  - **By hand**: real typing in Chrome (the scratchpad CDP driver used to find the bug), Edge and Firefox (quickstart.md). There's no browser in the automated tests until #145.
- **Rationale**: The constitution's "tested before it ships". Real key events can't be sent without a browser.
