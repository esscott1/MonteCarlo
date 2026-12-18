# Feature Specification: Let the Optimizer aim for a survival range the user chooses

**Issue**: #126 (https://github.com/esscott1/MonteCarlo/issues/126)

**Feature Branch**: `feature/126-survival-target`

**Created**: 2026-12-18

**Status**: Draft

**Input**: The owner's request (2026-12-18), filed as issue #126: "i want the Optimizer to have the target survival rate to be configurable. currently the survival rate on optimization is 80 - 85 %. I want the user to be able to enter the survival rate they want the optimizer to optimize for. they should be able to enter a min and a max for the survival rate. for example, if the user enters 90 as min and 95 for max the optimizer should return a monthly spend and allocation that achieves between 90 and 95 % scenario success."
- **Why.** The Optimizer always looks for the spend that survives 80-85% of simulated markets. A cautious household may want more certainty (say 90-95%) and accept a smaller spend for it; another may accept less. Today they can only get the 80-85% answer.
- **What.** On the Optimal page, a minimum and a maximum survival rate. The Optimizer recommends the spend at the range's midpoint, with the range's two ends as the spend's bounds, and everything else it recommends (Social Security start, withdrawal order and conversion line, any annuity purchase) chosen for that target, exactly as it does today for 80-85%.
- **Unchanged.** With 80 and 85 (the defaults), every result is exactly today's. The Scenario runner's own Optimize button, Optimize Social Security, Gordon, the Strategy Lab and Model Info keep 80-85%.

## Clarifications

### Session 2026-12-18

The owner couldn't answer questions while the spec was written, so each point below was settled with a default to confirm.

- Q: What does "allocation" mean in "a monthly spend and allocation that achieves between 90 and 95%"? → A: (default chosen for the owner, to confirm; **the first item to confirm**, since it decides the feature's size) The Optimizer's existing recommendations: the monthly spend, the Social Security start, the withdrawal order and Roth conversion line, and any annuity purchase (on the plan start date and with money arriving). The asset mix (the stocks/bonds/cash weights on the Asset Classes tab) stays the user's input, used as entered; choosing the asset mix for the user is out of scope. If the owner meant the asset mix, that is a separate, much larger feature (a search over mixes) and would need its own spec.
- Q: What does the user enter, and what are the limits? → A: (default chosen for the owner, to confirm) Two fields on the Optimal page, **Minimum survival** and **Maximum survival**, in whole percents, defaulting to 80 and 85. Both are required. Each must be from 50 to 99, and the minimum must be below the maximum. The server checks the same and refuses a bad value with a 400 whose error is keyed to that field (`survivalMin`, `survivalMax`). A request that sends neither is read as 80 and 85, so callers that don't know about the range are unchanged; a request that sends only one is a 400 on the missing one.
- Q: Which survival does the Optimizer maximize? → A: (default chosen for the owner, to confirm) The midpoint of the range (82.5% for 80-85, 92.5% for 90-95), and the range's spends are read at the maximum and the minimum, exactly as the 85% and 80% spends are today. The recommendation is the spend at the midpoint.
- Q: Who can change the range? → A: (default chosen for the owner, to confirm) Plus and Pro, under the existing `optimizer-full` feature (the full Optimizer). A Free visitor sees both fields locked at 80 and 85 with the Plus badge, like the page's other locked inputs, and the Free teaser is unchanged. The server refuses a Free visitor's request with any other value with a 403, each error keyed to its field, like `FreeTier.LockedInputs`' other refusals; validation's 400 comes first, as today. In Free Only mode the fields are greyed at 80 and 85 with no badge.
- Q: Which wording follows the range? → A: (default chosen for the owner, to confirm) Everything the Optimal page and its hand-off say about "80-85%" or "82.5%": the page's introduction and the Simulated markets hint, the recommendation card's spend line, its outside-the-range note and the card's colour, the claiming-age table's column headings, and the Scenario runner's hand-off note and, for the run the hand-off starts, the results' sentence comparing the survival with the range. The progress line has no percentage and is unchanged. The runner's own Optimize button, Optimize Social Security, Gordon, the splash page's tile and introduction, the Strategy Lab and Model Info keep 80-85% (out of scope).
- Q: Are the withdrawal order and conversion line still the app's choice? → A: (default chosen for the owner, to confirm) Yes: chosen per household exactly as today, but at the new target's spend (the per-age candidate search and the annuity screening probe at the midpoint spend, and keep what raises it). The Strategy Lab measured those choices at 82.5%; that they remain good choices at other targets is an assumption, with no lab rerun in this feature.
- Q: What must not change? → A: (default chosen for the owner, to confirm) With 80 and 85, every result is bit-identical to today: the engine, the Optimizer's default result and its step counts, the streamed response byte for byte, and the Strategy Lab. All new visible text is in English and Spanish.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A Plus visitor asks for more certainty (Priority: P1)

A Plus visitor on the Optimal page enters 90 as the minimum survival and 95 as the maximum, and presses Find optimal. The card recommends the monthly spend that survives 92.5% of the simulated markets, "between X at 95% survival and Y at 90%", with the Social Security start, withdrawal order, conversion line and any annuity purchase that allow the most spending at 92.5%. The claiming-age table's columns read "Spend/mo @ 95%", "@ 92.5%" and "@ 90%". The recommended spend is lower than the 80-85 answer for the same inputs.

**Why this priority**: This is the request: the user picks the certainty they want and gets the Optimizer's full answer for it.

**Independent Test**: Run the Optimizer on the same inputs with 80-85 and with 90-95; check that the 90-95 result's recommended spend is the 92.5% spend read off the same paths' break-evens, that its verified survival is between 90% and 95% for an ordinary market, and that the page shows 95/92.5/90 everywhere it showed 85/82.5/80.

**Acceptance Scenarios**:

1. **Given** the Optimal page's default inputs and a range of 90-95, **When** a Plus visitor presses Find optimal, **Then** the recommended spend is the most spending that survives 92.5% of the simulated markets at the best claiming age, and the range shown is the spends at 95% and at 90%.
2. **Given** the same result, **When** the card is drawn, **Then** it reports the verified survival against 90-95%: inside it, the card is in its normal colour with no note; outside it, the warning colour and the note naming 90-95%.
3. **Given** the same result, **When** the claiming-age table is drawn, **Then** each age's three spends are read at 95%, 92.5% and 90%, and the headings say so.
4. **Given** a range of 80-85 (or the fields untouched), **When** the Optimizer runs, **Then** the result and every streamed byte are exactly today's.
5. **Given** a result found with 90-95, **When** the visitor edits the range without running again, or switches the language, **Then** the card and table still describe 90-95 (the range the result was found with).
6. **Given** any range, **When** the Optimizer runs, **Then** the progress line counts the same number of steps as it would for 80-85 with the same inputs.

---

### User Story 2 - The range is checked (Priority: P1)

A visitor enters a minimum of 95 and a maximum of 90, or leaves a field empty, or enters 100, and presses Find optimal. The page marks the field and says what's allowed ("Survival must be a whole percent from 50 to 99." / "The minimum must be below the maximum."), and nothing is sent. A request sent anyway is refused with the same field error.

**Why this priority**: A target the Optimizer can't read (100% survival, a reversed range) would give a misleading or meaningless answer; the server must enforce what the page shows.

**Independent Test**: Post requests with a reversed range, an out-of-range value, a fraction and one field missing, and check each is a 400 keyed to the right field; in a browser, check each shows the message on its field and doesn't submit.

**Acceptance Scenarios**:

1. **Given** a minimum below 50 or above 99, or a maximum below 50 or above 99, **When** the request reaches the server, **Then** it's refused with a 400 whose error is keyed to that field.
2. **Given** a minimum equal to or above the maximum, **When** the request reaches the server, **Then** it's refused with a 400 keyed to the minimum.
3. **Given** a value that isn't a whole number, **When** the request reaches the server, **Then** it's refused with a 400.
4. **Given** a request with neither field, **When** it reaches the server, **Then** it runs with 80 and 85.
5. **Given** a request with only one of the fields, **When** it reaches the server, **Then** it's refused with a 400 keyed to the missing one.
6. **Given** an invalid range on the page, **When** the visitor presses Find optimal, **Then** the field shows its message, in the page's language, and nothing is sent.

---

### User Story 3 - Free keeps 80-85 (Priority: P2)

A Free visitor sees the two fields locked at 80 and 85 with the Plus badge. Their teaser ("You could spend about $X-$Y a month and still have the money last in 80-85% of simulated markets") is unchanged. A request from a Free visitor with any other range is refused.

**Why this priority**: Paid features are enforced by the server (constitution, principle V); without this, the range would be free to anyone calling the API.

**Independent Test**: As a Free visitor, check the fields are locked with the badge; post a request with 90-95 and check for a 403 keyed to the fields; post one with 80-85 or neither field and check the teaser is today's.

**Acceptance Scenarios**:

1. **Given** a Free visitor, **When** the Optimal page loads, **Then** both fields show 80 and 85, can't be changed, and carry the Plus badge (no badge in Free Only mode).
2. **Given** a Free visitor's request with a valid range other than 80-85, **When** it reaches the server, **Then** it's refused with a 403, each changed field keyed.
3. **Given** a Free visitor's request with an invalid range, **When** it reaches the server, **Then** it's refused with the 400 first, as other inputs are.
4. **Given** a Free visitor's request with 80-85 or neither field, **When** it runs, **Then** the teaser is exactly today's.
5. **Given** a Free visitor who enters a Plus code in another tab, **When** the page unlocks, **Then** the fields become editable in place, keeping 80 and 85.

---

### User Story 4 - The hand-off carries the range (Priority: P2)

A Plus visitor who found the 90-95 answer presses Run in Scenario runner. The runner's note says the spend survived 92.5% of the Optimizer's markets and that this run's survival will be close to, not exactly, 92.5%. The results' sentence comparing the survival with the range compares it with 90-95%.

**Why this priority**: Without it, the runner would say "82.5%" about a spend found for 92.5%, and call a 92% survival "above the range".

**Independent Test**: Hand off a 90-95 result and check the note's two percentages and the comparison sentence's thresholds; hand off an 80-85 result, and an older hand-off with no range, and check both read exactly as today.

**Acceptance Scenarios**:

1. **Given** a hand-off from a 90-95 result, **When** the runner fills its form and runs, **Then** its note names 92.5% where it now says 82.5%.
2. **Given** that run's results, **When** the comparison sentence is chosen, **Then** a survival shown below 90% reads as below the range, from 90% up to 5 points above the maximum (100% here) as close to it, and higher as above it; with 80-85 these are exactly today's thresholds (below 80, 80 to under 90, 90 and up).
3. **Given** the visitor's next run (not the hand-off's), **When** its results are drawn, **Then** the comparison is with 80-85% as today.
4. **Given** a hand-off saved before this feature (no range in it), **When** the runner opens it, **Then** it reads as 80-85.

---

### Edge Cases

- A midpoint with a half percent (90-95 → 92.5%) is shown with one decimal as 82.5% is today; a whole midpoint (85-95 → 90%) is shown without one.
- High targets are read off few paths: at 167 simulated markets, the 99% spend is the second-lowest path's break-even. They're allowed; the Simulated markets hint already says fewer markets pin the range less precisely, and the verified survival note shows when the result lands outside the range.
- A low-volatility market where survival jumps from almost all to almost none: the existing note appears, naming the chosen range instead of 80-85%.
- A range like 50-51: valid; midpoint 50.5%.
- The verified survival exactly on the minimum or the maximum is inside the range, as today's 80% and 85% are.
- Re-running starts over as today: what the last purchase took from each balance is added back, whatever the range.
- The Free teaser's annuity estimate is computed at 80-85 as today.
- The runner's Optimize, which streams the same Optimizer, always uses 80-85; its requests have no range.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Optimal page MUST offer a minimum and a maximum survival rate, in whole percents, defaulting to 80 and 85, in view on every tab with the Simulated markets choice.
- **FR-002**: The page and the server MUST accept only whole percents from 50 to 99 with the minimum below the maximum; the server MUST refuse anything else with a 400 keyed `survivalMin` or `survivalMax`, MUST read a request with neither as 80 and 85, and MUST refuse a request with only one as a 400 on the missing one.
- **FR-003**: The Optimizer MUST recommend the spend at the range's midpoint survival, and read each claiming age's range spends at the maximum and the minimum, off the same sorted break-evens it uses today.
- **FR-004**: Everything else the Optimizer decides (the claiming age, the withdrawal order and conversion line for each age, the annuity screening, finalists and purchases on the plan start date and with money arriving) MUST be chosen against the midpoint spend, as it is against the 82.5% spend today.
- **FR-005**: The verified survival MUST be judged against the chosen range: inside it (ends included) the card shows no note; outside it, the warning colour and the note naming the range.
- **FR-006**: The recommendation card's spend line, its note, the claiming-age table's headings, the page's introduction and the Simulated markets hint MUST name the chosen range (the card and table: the range the shown result was found with), not 80-85% or 82.5%.
- **FR-007**: Changing the range MUST be part of `optimizer-full` (Plus and Pro). A Free visitor MUST see both fields locked at 80 and 85 with the Plus badge (greyed without a badge in Free Only mode), and the server MUST refuse a Free visitor's request with another range with a 403 keyed to each changed field, after validation's 400.
- **FR-008**: The Free teaser MUST be unchanged.
- **FR-009**: The hand-off to the Scenario runner MUST carry the range; the runner's hand-off note MUST name its midpoint, and the comparison sentence of the run the hand-off starts MUST use its minimum and maximum (below the minimum; from the minimum to 5 points above the maximum, capped at 100; above that). A hand-off without a range MUST read as 80-85.
- **FR-010**: With 80 and 85, or neither field sent, every result MUST be bit-identical to today: the engine, the Optimizer's result and step counts for the Optimal page's defaults, the streamed response byte for byte, the runner's Optimize and Optimize Social Security, and the Strategy Lab (its engine fingerprint unchanged).
- **FR-011**: The number of steps the Optimizer reports MUST NOT depend on the range.
- **FR-012**: The runner's Optimize button, Optimize Social Security, Gordon, the splash page, the Strategy Lab and Model Info MUST keep 80-85%.
- **FR-013**: Every new or changed visible string, and the server's new messages, MUST be in English and Spanish, the server's messages translated on the page like the other server messages.

### Key Entities

- **Survival range**: a minimum and a maximum share of simulated markets in which the money lasts the full horizon, in whole percents (80 and 85 by default); its midpoint is the target the Optimizer maximizes.
- **Recommendation**: the spend at the midpoint, the spends at the maximum and minimum, the Social Security start, the withdrawal order and conversion line, and any annuity purchases, with the verified survival at the recommended spend.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For the Optimal page's default inputs at 500 markets, a 90-95 range gives a recommended spend whose verified survival is between 90% and 95%, and lower than the 80-85 recommendation.
- **SC-002**: With 80 and 85 (or neither sent), 100% of Optimizer results, streams and step counts are identical to before the change, and the Strategy Lab's engine fingerprint is unchanged.
- **SC-003**: 100% of requests with an invalid range are refused with a field error, and 100% of Free visitors' requests with a range other than 80-85 are refused as paid inputs.
- **SC-004**: With 90 and 95 entered and a result shown, no text on the Optimal page or in the hand-off's note and comparison sentence states 80-85% or 82.5%.
- **SC-005**: A Plus visitor can change the range and get a new recommendation with no more steps than today's run on the same inputs.

## Assumptions

- "Allocation" in the request means the Optimizer's existing recommendations, not the asset mix (first clarification, to confirm).
- The Strategy Lab measured the app's withdrawal-order and conversion choices at 82.5%; they're assumed to remain the right choices at other targets. No lab rerun.
- The constitution (principle I) and CLAUDE.md describe the goal as the spend that survives 80-85%. That stays the default and the range every model choice was measured at; the plan should decide whether principle I needs a wording change (a PATCH) to mention the user's range on the Optimizer.
- The response keeps its shape: its three spends per claiming age are read at the maximum, the midpoint and the minimum of the range requested, so the page reads the range from the request it sent.
- The range isn't remembered between visits, like the page's other inputs.
- No change to Core: the target only changes where the Optimizer reads its sorted break-evens.
