# Feature Specification: Date fields you can type into or pick from a calendar, all behaving the same

**Issue**: #149 (https://github.com/esscott1/MonteCarlo/issues/149)

**Feature Branch**: `feature/149-date-fields`

**Created**: 2026-12-27

**Status**: Draft

**Input**: The owner's confirmed summary of 2026-12-27 (in the session that filed #149).
- **The bug.** On the Scenario runner's Annuity tab, a planned annuity's **Purchase date** can't be typed. Typing a 0 (the first digit of "01" or "05", or a zero in "2030") empties the date for a moment, and the row puts the plan start date back, throwing away what was typed. Picking from the calendar works.
- **Consistency.** All 11 date fields should behave the same way.
  - Scenario runner (7): Plan start, Birthdate, Social Security start, Job start, Job end, the annuity's Purchase date and Payments start.
  - Optimizer (4): Plan start, Birthdate, Job start, Job end.
  - In every field the visitor can type the digits or open a calendar to pick.
- **What the owner chose:**
  1. The purchase date's default is filled only when the row is added or Paid with changes, never in response to its own edits.
  2. One shared behaviour for every field:
     - Fields and lookups that follow another date act only on a complete, plausible date (year 1900-2200).
     - Nothing writes into a field while the visitor is typing in it; a default fills in when they leave it, if it's still empty.
  3. Every field has an earliest and latest date:
     - The year can't run past 4 digits (today a field without a latest date accepts year 196900).
     - The calendar opens near sensible dates.
     - Out-of-range messages are in the page's language.
  4. The calendar opens from its icon (and the keyboard), not from a click on the field, since clicking a part of the date is how typing starts there.
  5. Every date field is the same width.
  6. Tests pin the date check and that every field has its range; real typing is checked by hand in a browser.

## Clarifications

### Session 2026-12-27

- Q: When a typed date is outside its allowed range, when should the page say so? → A: As soon as the visitor leaves the field (and Run still stops on it).
- Q: What should the earliest birthdate be? → A: 100 years before today, moving each day, so every birthdate offered can make a valid plan (the plan must start before age 100).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Type a planned annuity's purchase date (Priority: P1)

A Plus visitor adds an annuity, chooses to pay for it with Tax Deferred, Brokerage or Roth money, and types its purchase date (for example 01/15/2030) instead of picking it from the calendar. The date they type is the date that stays.

**Why this priority**: This is the reported bug: a visitor who types dates, as they can in every other date field, can't enter a purchase date at all.

**Independent Test**: Add an annuity, set Paid with to Brokerage, click the month part of Purchase date and type 01152030, then leave the field. The field shows 01/15/2030 and the run uses January 15, 2030.

**Acceptance Scenarios**:

1. **Given** an annuity paid with a balance, **When** the visitor types a full purchase date digit by digit (including digits that are 0), **Then** every digit is kept and the field ends on the typed date.
2. **Given** an annuity row just added, **When** Paid with changes from Already owned to a balance, **Then** the purchase date is filled with the plan start date (as today).
3. **Given** a purchase date the visitor has typed, **When** they clear it and leave the field, **Then** it's filled with the plan start date again (the default), not while they were still typing.
4. **Given** the visitor picks a purchase date from the calendar, **Then** it's kept, as today.

---

### User Story 2 - Every date field types and picks the same way (Priority: P2)

On either page, a visitor can type any of the 11 dates or pick it from the calendar. Typing is never undone or rewritten while it's in progress, and fields that follow another date (the job start following the plan start, the Social Security start following the birthdate) don't pick up half-typed dates such as year 0002.

**Why this priority**: The other 10 fields keep what's typed today, but half-typed dates still flow into the fields that follow them and into the annuity rate lookup, so the same fault could surface elsewhere. One shared behaviour stops it everywhere.

**Independent Test**: On each page, type a new date into each field digit by digit while watching the fields that follow it. The typed field ends on the typed date, and a following field changes only once the typed date is complete and plausible.

**Acceptance Scenarios**:

1. **Given** the Social Security start still follows the birthdate, **When** the visitor types a new birthdate digit by digit, **Then** the Social Security start doesn't show a year such as 0063 at any point, and ends on the 62nd birthday of the completed birthdate.
2. **Given** the job start still follows the plan start, **When** the visitor types a new plan start, **Then** the job start changes only when the plan start is a complete, plausible date, and ends equal to it.
3. **Given** an annuity row, **When** the visitor types a new birthdate or plan start, **Then** the suggested annuity rate is looked up only for the completed date, never for an impossible age from a half-typed year.
4. **Given** any date field, **When** the visitor clicks it, **Then** the clicked part of the date (month, day or year) is selected for typing and no calendar opens; the calendar opens from the field's calendar icon or from the keyboard shortcut the browser offers.
5. **Given** both pages, **Then** every date field is the same width, wide enough to show a full date.

---

### User Story 3 - Dates stay within sensible ranges (Priority: P3)

Every date field has an earliest and a latest date. The year can't run past four digits, the calendar opens near dates that make sense for the field, and a date outside the range is pointed out in the page's language as soon as the visitor leaves the field, and again if they run.

**Why this priority**: Without a latest date, a year can be typed as 196900 today; the server then refuses the request with a message about a field the visitor can't easily see. Ranges catch this on the page.

**Independent Test**: In each field, try to type a 5-digit year, then type a date just outside its range and leave the field. The year stops at 4 digits; the field shows a message in the page's language at once, and Run (or Find optimal) opens its tab on it.

**Acceptance Scenarios**:

1. **Given** any date field, **When** the visitor types more than four year digits, **Then** the year keeps four digits.
2. **Given** the visitor types a birthdate after today, **When** they leave the field, **Then** a message under it says the birthdate must be between the date 100 years ago and today; **When** they run anyway, **Then** the Demographics tab opens on the birthdate with the same message.
3. **Given** a Social Security start before age 62 or after age 70, **When** the visitor leaves the field, **Then** a message names the allowed dates, and Run stops on it.
4. **Given** a range message is showing, **When** the visitor corrects the date and leaves the field, **Then** the message goes away.
5. **Given** the visitor is still typing (the field has focus), **Then** no range message appears yet.
6. **Given** the page is in Spanish, **When** a range message shows, **Then** it's in Spanish.
7. **Given** the ranges depend on other inputs (the birthdate, the plan start, the horizon), **When** those change, **Then** the ranges follow.

---

### Edge Cases

- **A half-typed date is never applied.** A date that's empty or has a year outside 1900-2200 while typing doesn't move any following field or start a lookup; the last plausible value of the following field stays.
- **Leaving a field empty.** A field with a default (the purchase date, the Social Security start while it follows the birthdate, the job start while it follows the plan start) gets the default when the visitor leaves it empty. A field without a default (the job end) stays empty, and Run points it out when it's required (as today).
- **Filled by the page, not typed.** The Optimizer's hand-off, shared links, Gordon, Optimize and Optimize Social Security fill dates as they do today; the shared behaviour must not block or undo them.
- **A range that moves past a value.** When another input changes so that a date the visitor already entered falls outside its range, the date isn't rewritten; its message shows next to it and Run stops on it (the DIA start's existing move inside its bounds stays as it is).
- **Never-touched fields.** A field the visitor hasn't left yet (for example a default the page filled) shows its range message only when a run stops on it or when another input pushes it out of range.
- **Locked inputs.** A Free visitor's locked annuity fields stay locked; the ranges don't unlock or change them.
- **Mobile.** Phones show their own date picker and may not allow typing; that's the browser's behaviour and stays as it is.
- **Browsers.** The behaviour is the same in current Chrome, Edge, Firefox and Safari as far as each browser's date field allows.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A planned annuity's purchase date MUST keep every digit the visitor types; the page MUST fill its default (the plan start date) only when the row is added, when Paid with changes to a balance, or when the visitor leaves the field empty.
- **FR-002**: The page MUST NOT write into a date field while the visitor is typing in it (while it has focus), except to apply what the visitor chose from its calendar.
- **FR-003**: Anything that follows a date (the job start following the plan start, the Social Security start following the birthdate, the annuity rows' ranges, the suggested annuity rate, the Graduated Withdrawals age line, the earnings-test note) MUST act only on a complete date whose year is 1900 through 2200, and otherwise leave things as they were.
- **FR-004**: All 11 date fields MUST use one shared behaviour, so a later date field gets FR-002 and FR-003 by using it.
- **FR-005**: Every date field MUST have an earliest and a latest date, so the year can't exceed four digits and the calendar opens within range:
  - Birthdate: 100 years before today to today (the earliest moves each day).
  - Plan start: the server's existing rule (no earlier than the first tax year modeled and after the birthdate, before age 100).
  - Social Security start: the 62nd to the 70th birthday.
  - Job start: from the birthdate to the day before the plan ends (a job already running may start before the plan).
  - Job end: after the plan start, to the plan's end.
  - Purchase date: the plan start to the day before the plan ends (as today).
  - Payments start: as today, plus a latest date of the plan's end for an annuity already owned.
  - Where a range depends on a field that isn't a valid date yet, the field MUST still have an earliest and latest date that keep the year to four digits.
- **FR-006**: A date outside its range MUST be pointed out with a message in the page's language naming the allowed dates:
  - shown next to the field as soon as the visitor leaves it, and removed when they leave it with a date in range;
  - not shown while the visitor is still typing in it;
  - and, as the Employment tab's messages do today, stopping a run (Run, Optimize, Optimize Social Security, Find optimal), opening the field's tab.
- **FR-007**: Clicking a date field MUST NOT open its calendar; the calendar opens from the field's icon or the browser's keyboard shortcut.
- **FR-008**: Every date field on both pages MUST be the same width.
- **FR-009**: Every new message MUST have its Spanish.
- **FR-010**: What the server accepts and refuses doesn't change; the page's ranges match or sit inside the server's existing rules.

### Key Entities

- **Date field**: one of the 11 date inputs. It has an earliest and latest date (fixed or following other inputs), an optional default, and optionally fields that follow it.
- **Plausible date**: a complete date whose year is 1900 through 2200; the only kind a following field or lookup acts on.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Typing a purchase date digit by digit keeps the typed date in 10 out of 10 tries with dates containing zeros (today: 0 out of 10).
- **SC-002**: All 11 date fields accept a typed date and a calendar-picked date, checked by hand in a browser on both pages.
- **SC-003**: While any date is typed digit by digit, no following field ever shows a year before 1900 and no annuity rate is looked up for a half-typed date.
- **SC-004**: No date field accepts a 5-digit year.
- **SC-005**: All 11 date fields have the same width.
- **SC-006**: In all 11 fields, leaving the field with a date outside its range shows the message at once, and leaving it with a date in range removes it.
- **SC-007**: The automated tests pin the date check and that every date field has an earliest and latest date and uses the shared behaviour; the existing tests still pass.

## Assumptions

- The fields stay the browser's own date fields (typing plus a calendar icon); no custom date picker is added.
- The year range 1900-2200 for "plausible" covers every real input: birthdates from 100 years ago, plans running at most a horizon past their start.
- Range messages appear when the visitor leaves a field and when a run stops on it; nothing appears while typing.
- The Optimizer's purchase decision, the hand-off and shared links are unchanged in what they carry.
- Real typing can't be checked by the current automated tests (no browser in them); it's checked by hand until a browser test tool is added (#145).
- No model, engine or server behaviour changes; results for the same inputs are identical.
