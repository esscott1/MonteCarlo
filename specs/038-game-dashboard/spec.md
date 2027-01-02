# Feature Specification: Play the game - dashboard fixes (speedometer scale and direction, balance arrow, shorter spend wording)

**Issue**: #197 (https://github.com/esscott1/MonteCarlo/issues/197)

**Feature Branch**: `feature/197-game-dashboard`

**Created**: 2027-01-01

**Status**: Draft

**Input**: The owner's confirmed summary of 2027-01-01 (the issue as the owner filed it). Where this differs from the issue's text, this spec rules.

## Clarifications

### Session 2027-01-01

- Q: What is the speedometer's maximum? → A: 4 times the starting amount, with 0 at the bottom left and the maximum at the bottom right.
- Q: How is the maximum written? → A: As a number with K: 10,000 reads "10K".
- Q: What does the text between the minus and plus buttons say? → A: Only the amount a month in today's dollars; the phrase "Planned spend from {year}" is removed.
- Q: What colours are the balance arrows? → A: Up is green, down is red.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The speedometer moves the way the dollars move (Priority: P1)

A Plus visitor driving their plan presses minus to spend less from next year, or plus to spend more. The speedometer in the lower right has a scale that stays the same for the whole trip, from 0 at the bottom left to 4 times the plan's starting monthly spend at the bottom right, so a lower spend always puts the needle and the planned-spend mark further left and a higher spend further right. Today the scale is worked out again from the trip after every decision, so lowering the spend shrinks the scale and the needle swings right.

**Why this priority**: It's the one thing on the dashboard that reads wrong: the gauge says the opposite of what the visitor just did.

**Independent Test**: Drive a plan as a Plus visitor, press minus, and see that nothing on the speedometer moves right; press plus, and see that nothing moves left. The two ends of the scale read "0" and the maximum with K.

**Acceptance Scenarios**:

1. **Given** a plan set up to spend $5,000 a month, **When** the road opens, **Then** the speedometer's left end is labelled "0" and its right end "20K".
2. **Given** a trip under way, **When** the visitor presses minus, **Then** neither the needle nor the planned-spend mark is further right than before, in the current year and in every later year compared with the same year before the press.
3. **Given** a trip under way, **When** the visitor presses plus, **Then** neither the needle nor the planned-spend mark is further left than before, in the same sense.
4. **Given** several decisions made on the road, **When** the visitor looks at the speedometer's ends, **Then** they read what they read when the road opened.
5. **Given** a spend raised past 4 times the starting spend, **When** that year is driven, **Then** the needle rests at the right end and the figure under the speedometer still gives the real amount.
6. **Given** a Free visitor's preview, **When** the road opens, **Then** the speedometer has the same scale and labels.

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

### Edge Cases

- A plan whose starting monthly spend is 0 (spending is entirely events or nothing): the scale has no sensible maximum, so the speedometer keeps a maximum that shows the trip's spending (at least the largest planned monthly spend of the trip as set up), still fixed for the trip and labelled the same way.
- A maximum that isn't a whole thousand shows one decimal ("13.2K" for a $3,300 start); one below 1,000 shows as whole dollars.
- A short year (rough road), where less is spent than planned: the needle is left of the planned-spend mark, as today.
- Start over, another market, or a new plan: the scale is set again from that plan's starting spend; the arrows follow the new trip.
- Previous year and Next year, the progress bar and a language switch: the arrow, the labels and the wording follow the year on screen.
- Later years' spending rises with inflation, so the needle moves right over the years without any decision; that's the dollars going up and is expected.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The speedometer's scale MUST run from 0 at its bottom-left end to a maximum at its bottom-right end, and the maximum MUST be 4 times the plan's starting monthly spend: the monthly spend the plan was set up with, before any decision on the road.
- **FR-002**: The scale MUST stay the same from the start of a trip to its end, whatever decisions are made; it changes only with a new trip of a different plan.
- **FR-003**: The two ends MUST be labelled: "0" at the left and the maximum at the right, written in thousands with K ("10K"), with one decimal when it isn't a whole thousand.
- **FR-004**: The needle (the year's spending) and the planned-spend mark MUST sit at their amount's place on that scale, so a smaller amount is never further right than a larger one; an amount above the maximum rests at the right end.
- **FR-005**: The figures under the speedometer MUST keep giving the real amounts, including above the maximum.
- **FR-006**: The balance gauge MUST show a green up arrow in a year whose balance is higher than the year before's, a red down arrow in one whose balance is lower, and no arrow in the first year or when the two are equal as shown.
- **FR-007**: The arrow's direction MUST be available in words to assistive technology, in English and Spanish, and MUST NOT rely on colour alone (the arrow's shape gives the direction).
- **FR-008**: The text between the minus and plus buttons MUST give only the monthly amount in today's dollars, in English and Spanish, with no year and no "planned spend".
- **FR-009**: The green and the red MUST read on the dashboard in both light and dark mode.
- **FR-010**: Nothing else about the trip MUST change: the same years, spending, balances, decisions, offers, endings and saved plans as before.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In every test drive, pressing minus never moves the speedometer right and pressing plus never moves it left (0 wrong-way moves).
- **SC-002**: The scale's end labels are the same at the last year of a trip as at the first, after any number of decisions.
- **SC-003**: In every year driven, the arrow agrees with the balance shown for that year and the year before.
- **SC-004**: The text between minus and plus is at most half as long as before for the same amount.
- **SC-005**: A trip's figures (each year's spending and balance, and the plan saved) are identical to those before this change.

## Assumptions

- Only Play the game's road dashboard changes. The Scenario runner's Game tab keeps its speedometer and gauge as they are.
- "The starting amount" is the plan's monthly spend as set up, in today's dollars; spending events and inflation move the needle but not the scale.
- "The year before" for the arrow is the previous year's ending balance; the first year shows none, as the issue says.
- The arrow compares the balances as shown (whole dollars), so a change too small to see gives no arrow.
- The change is to what the page draws and says; the trip itself and what the server works out are untouched.
- The same dashboard is shown to a Free visitor's preview, which has no minus and plus buttons.
