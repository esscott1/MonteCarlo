# Research: Life Phases - an age beside every event's date, and a Later-life care event

## 1. Is the age stored with the event?

- **Decision**: No. It is worked out from the event's date and the birthdate each time the tab refreshes.
- **Rationale**: The owner's answer, and it keeps requests, the engine and the results exactly as they are. One stored value (the date) can't disagree with itself.
- **Alternatives considered**: Storing the age and deriving the date: the date would then move with the birthdate, and the server, file and link would all change shape.

## 2. How is "the nearest whole year" worked out?

- **Decision**: The completed years on the date, plus one when the date is closer to the next birthday than to the last. Birthdays come from `DateFields.addYears`, so February 29 is February 28 in other years.
- **Rationale**: It matches the owner's "round up or down", and reuses the pages' one birthday rule. A date exactly halfway may show either age, which the spec allows.
- **Alternatives considered**: Completed years only (today's results line): a date a week before a birthday would show the younger age, and typing the age shown would move the date by almost a year.

## 3. Where does the new kind live: a real kind, or an Other event with a preset name?

- **Decision**: A real kind, `care`.
- **Rationale**: One per plan, its own default amount and a date that follows the tab's age need the page to know which row it is. A preset name would be translated once and then frozen in one language, and the visitor could rename it.
- **Alternatives considered**: Other with the name filled in: no server change at all, but no way to enforce one per plan or to follow the age after a save.

## 4. What does the server need?

- **Decision**: `SpendingEventRequest.Validate` accepts `care` and refuses more than one. Nothing else.
- **Rationale**: The server checks every event's kind by name, so an unknown kind is a 400. `ToEvents` already turns any non-Medicare kind into a date and an amount. Principle V: the page's one-per-plan rule is enforced by the server too.
- **Alternatives considered**: Sending `care` to the server as `other` with a name: the request the results are drawn from would lose the kind, and the results, the Game tab, the link and the hand-off read the kind from that request.

## 5. How does the event's date follow the tab's age?

- **Decision**: A `data-follows` mark on the row, set when it is added from the dropdown and removed the first time the visitor types in its date or age. While set, each refresh writes the date from the current age and birthdate. The saved file keeps it (`followsAge`); a link and the hand-off don't, and their events keep their dates.
- **Rationale**: It is how the tab's Medicare costs already follow the estimate until typed (`data-own-costs`), and how the pages' other dates follow (`data-chosen`).
- **Alternatives considered**: Following whenever the date equals the computed default: an event the visitor deliberately set to that date would start moving again.

## 6. Where does the beyond-the-end message come from?

- **Decision**: `inputs.js`'s `dateMessage`, which already gives each date field its message: an event date past its range's latest date gets `inputs.eventBeyondPlan`.
- **Rationale**: The shared date behaviour already sets the field's validity, shows the line under it, opens the tab when Run stops on it, and re-checks when the plan's length changes. Only the wording differs. Typing an age sets the date, so the same message covers both.
- **Alternatives considered**: A separate rule through `addDateRule`: it runs only inside the range, so it can't replace the range's message.

## 7. What happens to older files and links?

- **Decision**: New versions (file 3, link 6). The older versions go on opening through today's readers, with no new code or tests for them.
- **Rationale**: The owner wants no work spent on older versions. Each new version is the old one plus one kind, so the old ones read with the same code; removing their readers would be the extra work.
- **Alternatives considered**: Dropping versions 1-2 of the file and 1-5 of the link: more code and tests to delete, for no gain.
