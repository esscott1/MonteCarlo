# Feature Specification: Play the game - dashboard fixes (two speedometers with fixed scales, balance arrow, shorter spend wording) and overhead life-phase signs

**Issue**: #197 (https://github.com/esscott1/MonteCarlo/issues/197)

**Feature Branch**: `feature/197-game-dashboard`

**Created**: 2027-01-01

**Status**: Approved by the owner 2027-01-01

**Input**: The owner's confirmed summary of 2027-01-01 (the issue as the owner filed it). Where this differs from the issue's text, this spec rules.

## Clarifications

### Session 2027-01-01

- Q: What is the speedometer's maximum? → A: 4 times the starting amount, with 0 at the bottom left and the maximum at the bottom right. (Now the future-dollars speedometer's; see the next answer.)
- Q: One speedometer or two? → A: Two, side by side in the lower right. The one at the far right is in future dollars, which rise with inflation; its maximum is 4 times the starting monthly spend. The one just left of it is in the plan's starting (present-day) dollars throughout the game; the starting spend sits in the middle of its scale and its maximum is twice that ($8,000 a month to start: middle $8,000, maximum $16,000). It reads the starting spend until the visitor raises or lowers the spend.
- Q: How is the maximum written? → A: As a number with K: 10,000 reads "10K".
- Q: What does the text between the minus and plus buttons say? → A: Only the amount a month in today's dollars; the phrase "Planned spend from {year}" is removed.
- Q: What colours are the balance arrows? → A: Up is green, down is red.
- Q: Where do the life phase and event signs stand? → A: Overhead, above the road: the support starts at the left-hand side, goes up and goes across, and the board hangs over the road, not at the roadside like the other signs. (Added by the owner at the plan review.)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Two speedometers that move the way the dollars move (Priority: P1)

A Plus visitor driving their plan sees two speedometers in the lower right. The one at the far right is in **future dollars**: the year's spending as it will actually be paid, rising with inflation, on a scale from 0 to 4 times the plan's starting monthly spend. The one just left of it is in **today's dollars**, the dollars the plan was set up in: the same spending with inflation taken out, on a scale from 0 to twice the starting spend, so the starting spend sits in the middle. A plan that starts at $8,000 a month reads $8,000, needle straight up, year after year, until the visitor presses minus or plus; then it moves left or right. Both scales stay the same for the whole trip. Today there is one speedometer whose scale is worked out again after every decision, so lowering the spend shrinks the scale and the needle swings right.

**Why this priority**: The gauge says the opposite of what the visitor just did, and one gauge in future dollars hides whether the visitor is really spending more or only paying for inflation.

**Independent Test**: Drive a plan as a Plus visitor without deciding anything: the today's-dollars needle stays in the middle while the future-dollars needle drifts right. Press minus: nothing on either speedometer moves right. Press plus: nothing moves left. Each speedometer's ends read "0" and its maximum with K.

**Acceptance Scenarios**:

1. **Given** a plan set up to spend $8,000 a month, **When** the road opens, **Then** the today's-dollars speedometer is labelled "0" and "16K" with its needle in the middle, and the future-dollars speedometer, to its right, is labelled "0" and "32K".
2. **Given** a plan with no spending events and no decisions, in years that meet their plan, **When** the trip is driven, **Then** the today's-dollars speedometer reads the starting spend in every year, while the future-dollars one rises with inflation.
3. **Given** a trip under way, **When** the visitor presses minus, **Then** on both speedometers neither the needle nor the planned-spend mark is further right than before, in the current year and in every later year compared with the same year before the press.
4. **Given** a trip under way, **When** the visitor presses plus, **Then** on both speedometers neither the needle nor the planned-spend mark is further left than before, in the same sense.
5. **Given** several decisions made on the road, **When** the visitor looks at the speedometers' ends, **Then** they read what they read when the road opened.
6. **Given** a spend above a speedometer's maximum, **When** that year is driven, **Then** its needle rests at the right end and the figure under it still gives the real amount.
7. **Given** the two speedometers, **When** the visitor reads them, **Then** each says which dollars it is in, in English or Spanish.
8. **Given** a Free visitor's preview, **When** the road opens, **Then** both speedometers show with the same scales and labels.
9. **Given** a narrow window, such as a phone, **When** the road opens, **Then** both speedometers and the balance gauge are all readable, with nothing cut off or overlapping.

---

### User Story 2 - An arrow says whether the balance is rising or falling (Priority: P2)

Beside the balance in the lower left, the visitor sees an up arrow in green in a year whose balance ends higher than the year before, and a down arrow in red in a year whose balance ends lower.

**Why this priority**: The gauge shows the balance's level but not its direction, which is what a visitor watches for once they start making decisions.

**Independent Test**: Drive a plan a year at a time and compare each year's arrow with that year's balance and the year before's.

**Acceptance Scenarios**:

1. **Given** a year whose balance is higher than the year before's, **When** the car is in that year, **Then** a green up arrow shows beside the balance.
2. **Given** a year whose balance is lower than the year before's, **When** the car is in that year, **Then** a red down arrow shows beside the balance.
3. **Given** the first year of the trip, or a year whose balance equals the year before's as shown, **When** the car is in that year, **Then** no arrow shows.
4. **Given** a visitor using a screen reader, **When** an arrow shows, **Then** the direction is announced in words, in English or Spanish.
5. **Given** a decision that changes later years' balances, **When** those years are driven, **Then** each arrow follows the replayed balances.

---

### User Story 3 - The spend control says only the amount (Priority: P3)

Between the minus and plus buttons the visitor reads just the amount, "$5,000 a month, in today's dollars", not "Planned spend from 2031: $5,000 a month, in today's dollars".

**Why this priority**: A wording trim; the control works either way.

**Independent Test**: Open the road as a Plus visitor and read the text between the two buttons, in English and in Spanish.

**Acceptance Scenarios**:

1. **Given** a trip under way, **When** the visitor reads the text between minus and plus, **Then** it gives the monthly amount in today's dollars and names no year and no "planned spend".
2. **Given** the page in Spanish, **When** the visitor reads it, **Then** it says the same in Spanish.
3. **Given** a press of minus or plus, **When** the replay comes back, **Then** the amount shown is the new one.

---

### User Story 4 - Life phases and events on a sign over the road (Priority: P2)

The green sign for a life phase (Working, Go-go, Slow-go, Later-life care) and for the visitor's own events (a mortgage paid off, Medicare starting) hangs over the road on a gantry: a post at the left-hand roadside goes up, an arm goes across, and the board sits above the lanes, so the car drives under it. Every other sign (the mile markers, the returns, rough road, the decisions) stays at the roadside.

**Why this priority**: The phases and events are the trip's chapters; a sign over the road sets them apart from the yearly roadside signs.

**Independent Test**: Drive a plan with a job and an event; each life sign is drawn with a post at the left, an arm across and its board centred over the road, and the car passes under it.

**Acceptance Scenarios**:

1. **Given** a year in which a phase or an event starts, **When** its sign comes into view, **Then** its board is over the road, held by a post at the left-hand roadside and an arm across, and it is not at the roadside.
2. **Given** the next phase or event ahead, **When** it is still far off, **Then** its overhead sign waits on the horizon and says how many years off it is, as the roadside one does today.
3. **Given** the car reaches the sign, **When** it passes, **Then** the board goes over the top of the view and no part of it covers the dashboard or the mirror.
4. **Given** a year with several phases and events, **When** its sign is drawn, **Then** they share one overhead board, as they share one board today.
5. **Given** the overhead sign and a roadside sign of the same year, **When** both are in view, **Then** every line of each can be read.
6. **Given** a Free visitor's preview, **When** a phase starts in its years, **Then** the phase's sign is overhead too; event signs stay left out of the preview.

---

### Edge Cases

- A long name on an event (up to 40 characters) fits on the overhead board without running past its edges.
- At phone width the overhead board still fits within the view's width.

- A plan whose starting monthly spend is 0 (spending is entirely events or nothing): the scales have no sensible maximum, so each speedometer keeps one that shows the trip's spending (from the largest planned monthly spend of the trip as set up, in its own dollars), still fixed for the trip and labelled the same way.
- A spending event (a mortgage paid off, Medicare starting) changes the year's spending, so the today's-dollars needle moves in that year without a decision; an event in future dollars, which never rises, slowly shrinks in today's dollars.
- A maximum that isn't a whole thousand shows one decimal ("13.2K" for a $3,300 start); one below 1,000 shows as whole dollars.
- A short year (rough road), where less is spent than planned: on both speedometers the needle is left of the planned-spend mark.
- Start over, another market, or a new plan: the scale is set again from that plan's starting spend; the arrows follow the new trip.
- Previous year and Next year, the progress bar and a language switch: the arrow, the labels and the wording follow the year on screen.
- Later years' spending rises with inflation, so the future-dollars needle moves right over the years without any decision; that's the dollars going up and is expected. The today's-dollars needle doesn't.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The dashboard MUST show two speedometers in the lower right: at the far right one in future dollars (each year's amounts as paid in that year), and just left of it one in today's dollars (the same amounts with inflation taken out, in the dollars the plan was set up in). Each MUST say which dollars it is in.
- **FR-002**: Each scale MUST run from 0 at its bottom-left end to a maximum at its bottom-right end. The future-dollars maximum MUST be 4 times the plan's starting monthly spend, and the today's-dollars maximum twice it, so the starting spend is at the middle of the today's-dollars scale. The starting monthly spend is the one the plan was set up with, before any decision on the road.
- **FR-003**: Both scales MUST stay the same from the start of a trip to its end, whatever decisions are made; they change only with a new trip of a different plan.
- **FR-004**: The ends of each scale MUST be labelled: "0" at the left and the maximum at the right, written in thousands with K ("16K"), with one decimal when it isn't a whole thousand.
- **FR-005**: On each speedometer the needle (the year's spending) and the planned-spend mark MUST sit at their amount's place on its scale, so a smaller amount is never further right than a larger one; an amount above the maximum rests at the right end. The figures under each speedometer MUST give the real amounts in its dollars, including above the maximum.
- **FR-006**: The balance gauge MUST show a green up arrow in a year whose balance is higher than the year before's, a red down arrow in one whose balance is lower, and no arrow in the first year or when the two are equal as shown.
- **FR-007**: The arrow's direction MUST be available in words to assistive technology, in English and Spanish, and MUST NOT rely on colour alone (the arrow's shape gives the direction).
- **FR-008**: The text between the minus and plus buttons MUST give only the monthly amount in today's dollars, in English and Spanish, with no year and no "planned spend".
- **FR-009**: The green and the red MUST read on the dashboard in both light and dark mode.
- **FR-011**: The sign for a year's life phases and events MUST hang over the road: its support starts at the left-hand roadside, rises, and crosses above the road, with the board over the lanes. All other signs MUST stay at the roadside.
- **FR-012**: The overhead sign MUST keep what the sign says and does today: the same names, ages and years-ahead line, one board for a year's phases and events together, waiting on the horizon until the road brings it near, in English and Spanish.
- **FR-013**: The overhead sign MUST NOT cover the dashboard or the mirror, and every sign in view MUST stay readable.
- **FR-010**: Nothing else about the trip MUST change: the same years, spending, balances, decisions, offers, endings and saved plans as before.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In every test drive, pressing minus never moves either speedometer right and pressing plus never moves either left (0 wrong-way moves).
- **SC-002**: Each scale's end labels are the same at the last year of a trip as at the first, after any number of decisions.
- **SC-003**: In every year driven, the arrow agrees with the balance shown for that year and the year before.
- **SC-004**: The text between minus and plus is at most half as long as before for the same amount.
- **SC-005**: A trip's figures (each year's spending and balance, and the plan saved) are identical to those before this change.
- **SC-007**: In every test drive, each life phase and event sign is over the road (its board's centre within the road's width) and every other sign is outside the road's edges.
- **SC-006**: With no events and no decisions, the today's-dollars speedometer reads the starting spend, to the dollar, in every year that meets its plan.

## Assumptions

- "Life phase events" means the green sign that a year's life phases and the visitor's events share today; both go overhead.
- Only Play the game's road and dashboard change. The Scenario runner's Game tab keeps its one speedometer and its gauge as they are.
- "The starting amount" is the plan's monthly spend as set up, in today's dollars; spending events, decisions and (in future dollars) inflation move the needles but never the scales.
- "Present-day" or "starting plan" dollars are today's dollars, the ones every plan is entered in, so a plan entered at $8,000 a month reads exactly $8,000; the page already calls them "today's dollars" beside the minus and plus buttons.
- Over a long plan inflation about doubles prices, which is why the future-dollars scale has room for 4 times the starting spend.
- "The year before" for the arrow is the previous year's ending balance; the first year shows none, as the issue says.
- The arrow compares the balances as shown (whole dollars), so a change too small to see gives no arrow.
- The change is to what the page draws and says. The trip itself is untouched; the only addition behind the page is that a result also reports each year's inflation, which the today's-dollars speedometer needs.
- The same dashboard, both speedometers included, is shown to a Free visitor's preview, which has no minus and plus buttons.
