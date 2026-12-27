# Research: Graduated withdrawals by date or year

## R1. Send the year count, not the date
- **Decision**: The request keeps `withdrawalChanges[i].year`; the date is shown on the page only.
- **Rationale**: Every change starts on January 1, so the date and the year count carry the same information. Keeping the year leaves the server, the engine, shared links, Optimize and the Strategy Lab untouched (spec FR-007), and makes SC-002 true by construction.
- **Alternatives considered**: Sending a date with the server converting it. That would mean a new request field, a new shared-link version and more server checks for no gain.

## R2. The date field is a shared date field
- **Decision**: A new kind `graduatedDate` in `date-fields.js`, so the field gets the calendar, its range, the incomplete/out-of-range messages and the shared width like the other 11 date fields (spec FR-006).
- **Rationale**: Spec 018 made every date field behave the same. A hand-built year picker would be the one exception.
- **Alternatives considered**: A `<select>` of years, or `type="month"`. Neither matches the other date fields, and `month` has poor support in Safari and Firefox.

## R3. Snap on leave, not while typing
- **Decision**: A date that isn't January 1 moves to January 1 of its year when the visitor leaves the field. The years field follows a plausible date at once.
- **Rationale**: Rewriting a date while it's being typed fights the visitor, the problem spec 018 fixed elsewhere. The year count only needs the year, which is known as soon as the date is plausible.

## R4. Checks stay on the years field
- **Decision**: The range and same-year checks stay on the years field, as today. The date field only shows the shared range message.
- **Rationale**: The years field's checks are the server's own, and they already open the tab and stop a run. Putting a second same-year message on the date would show every error twice.

## R5. The range
- **Decision**: From January 1 of (the plan start's year + 1) to January 1 of the plan's last model year. That last year is the plan end's year, or the year before when the plan ends on January 1 (`MoneyArrival.LastYear`, `Inputs.lastArrivalYear`).
- **Rationale**: These are exactly the dates the allowed year counts (1 to the last model year) name.
