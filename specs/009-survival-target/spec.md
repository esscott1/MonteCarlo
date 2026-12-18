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

- Q: What does "allocation" mean in "a monthly spend and allocation that achieves between 90 and 95%"? → A: (confirmed by the owner, 2026-12-18: "keep the mix as my input") The Optimizer's existing recommendations: the monthly spend, the Social Security start, the withdrawal order and Roth conversion line, and any annuity purchase (on the plan start date and with money arriving). The asset mix (the stocks/bonds/cash weights on the Asset Classes tab) stays the user's input, used as entered; choosing the asset mix for the user is out of scope. If the owner meant the asset mix, that is a separate, much larger feature (a search over mixes) and would need its own spec.
- Q: What does the user enter, and what are the limits? → A: (default chosen for the owner, to confirm) Two fields on the Optimal page, **Minimum survival** and **Maximum survival**, in whole percents, defaulting to 80 and 85. Both are required. Each must be from 50 to 99, and the minimum must be below the maximum. The server checks the same and refuses a bad value with a 400 whose error is keyed to that field (`survivalMin`, `survivalMax`); a fraction such as 90.5 gets that keyed 400 too, so the server reads each value as a number and checks that it's whole (bound as an integer, a fraction would fail before validation with the framework's unkeyed 400). A request that sends neither is read as 80 and 85, so callers that don't know about the range are unchanged; a request that sends only one is a 400 on the missing one.
- Q: Which survival does the Optimizer maximize? → A: (default chosen for the owner, to confirm) The midpoint of the range (82.5% for 80-85, 92.5% for 90-95), and the range's spends are read at the maximum and the minimum, exactly as the 85% and 80% spends are today. The recommendation is the spend at the midpoint.
- Q: Who can change the range? → A: (default chosen for the owner, to confirm) Plus and Pro, under the existing `optimizer-full` feature (the full Optimizer). A Free visitor sees both fields locked at 80 and 85 with the Plus badge, like the page's other locked inputs (the Roth conversions box, the returns), and the Free teaser is unchanged. The fields stay visible, unlike the Simulated markets choice and the 62/70 Social Security amounts, which Free doesn't see. The server refuses a Free visitor's request with any other value with a 403, each error keyed to its field, as a check of `/api/optimal`'s own beside `FreeTier.LockedOptimizerAnnuity` (`FreeTier.LockedInputs` is shared with the Scenario runner's endpoints, which have no range); validation's 400 comes first, as today. This differs on purpose from the other `optimizer-full` inputs, the 62/70 amounts and the path count, which `FreeTier.LimitOptimizer` quietly replaces before validation: a range is refused, as principle V asks of a paid input, not swapped. In Free Only mode the fields are greyed at 80 and 85 with no badge.
- Q: Which wording follows the range? → A: (default chosen for the owner, to confirm) Everything the Optimal page and its hand-off say about "80-85%" or "82.5%": the page's introduction and the Simulated markets hint, the recommendation card's spend line, its outside-the-range note and the card's colour, the claiming-age table's column headings, and the Scenario runner's hand-off note and, for the run the hand-off starts, the results' sentence comparing the survival with the range (whose wording, "the range the app aims for", may become the range chosen on the Optimizer; the plan words it). The introduction and the hint follow the fields as entered (the last valid range while a field is invalid); the card, its colour and note, and the table follow the range the shown result was found with. The progress line has no percentage and is unchanged. The runner's own Optimize button, Optimize Social Security, Gordon, the splash page's tile and introduction, the Strategy Lab and Model Info keep 80-85% (out of scope).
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
3. **Given** a value that isn't a whole number, **When** the request reaches the server, **Then** it's refused with a 400 keyed to that field.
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
2. **Given** that run's results, **When** the comparison sentence is chosen, **Then** a survival shown (rounded to a whole percent, as today) below 90% reads as below the range, from 90% to under 5 points above the maximum (90% to 99% here) as close to it, and from there up (100% here) as above it; with 80-85 these are exactly today's thresholds (below 80, 80 to under 90, 90 and up).
3. **Given** the visitor's next run (not the hand-off's), **When** its results are drawn, **Then** the comparison is with 80-85% as today.
4. **Given** a hand-off saved before this feature (no range in it), **When** the runner opens it, **Then** it reads as 80-85.

---

### Edge Cases

- A midpoint with a half percent (90-95 → 92.5%) is shown with one decimal as 82.5% is today; a whole midpoint (85-95 → 90%) is shown without one.
- High targets are read off few paths: at 167 simulated markets, the 99% spend is the second-lowest path's break-even. They're allowed; the Simulated markets hint already says fewer markets pin the range less precisely, and the verified survival note shows when the result lands outside the range.
- A low-volatility market where survival jumps from almost all to almost none: the existing note appears, naming the chosen range instead of 80-85%.
- A range like 50-51: valid; midpoint 50.5%.
- A one-point range at 167 markets can land just outside even in an ordinary market: each market is 0.6% of them, more than half the range. For 84-85, the 84.5% spend needs 142 of 167 markets to survive, which is 85.03%, so the card shows the warning. Today's note blames low volatility, which isn't the cause here; the note's wording must hold for both causes (FR-005). At 333 and 500 markets a one-point range is always reachable in an ordinary market.
- The verified survival can't fall below the midpoint in an ordinary market (the midpoint spend is a break-even that at least the midpoint's share of paths reach), so outside the range always means above the maximum.
- The verified survival exactly on the minimum or the maximum is inside the range, as today's 80% and 85% are.
- Re-running starts over as today: what the last purchase took from each balance is added back, whatever the range.
- The Free teaser's annuity estimate is computed at 80-85 as today.
- The runner's Optimize, which streams the same Optimizer, always uses 80-85; its requests have no range.
- A Free visitor's 62/70 Social Security amounts and path count are still replaced by `FreeTier.LimitOptimizer` as today; only the range is refused.
- Share scenario after the hand-off's run copies the runner's request, which has no range: the shared link opens with today's 80-85 comparison.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Optimal page MUST offer a minimum and a maximum survival rate, in whole percents, defaulting to 80 and 85, in view on every tab beside the Simulated markets choice (outside its fieldset, which is hidden for Free, so a Free visitor still sees the locked fields).
- **FR-002**: The page and the server MUST accept only whole percents from 50 to 99 with the minimum below the maximum; the server MUST refuse anything else with a 400 keyed `survivalMin` or `survivalMax`, MUST read a request with neither as 80 and 85, and MUST refuse a request with only one as a 400 on the missing one.
- **FR-003**: The Optimizer MUST recommend the spend at the range's midpoint survival, and read each claiming age's range spends at the maximum and the minimum, off the same sorted break-evens it uses today.
- **FR-004**: Everything else the Optimizer decides (the claiming age, the withdrawal order and conversion line for each age, the annuity screening, finalists and purchases on the plan start date and with money arriving) MUST be chosen against the midpoint spend, as it is against the 82.5% spend today.
- **FR-005**: The verified survival MUST be judged against the chosen range: inside it (ends included, judged on the unrounded rate as today) the card shows no note; outside it, the warning colour and the note naming the range, worded so it holds whether the cause is a low-volatility market or a range narrower than one market's share of the paths.
- **FR-006**: The recommendation card's spend line, its note, the claiming-age table's headings, the page's introduction and the Simulated markets hint MUST name the chosen range, not 80-85% or 82.5%: the card and table the range the shown result was found with; the introduction and the hint the range in the fields (the last valid one while a field is invalid).
- **FR-007**: Changing the range MUST be part of `optimizer-full` (Plus and Pro). A Free visitor MUST see both fields locked at 80 and 85 with the Plus badge (greyed without a badge in Free Only mode), and `/api/optimal` MUST refuse a Free visitor's request with another range with a 403 keyed to each changed field, after validation's 400 (a check of that endpoint's own, not of the shared `FreeTier.LockedInputs`).
- **FR-008**: The Free teaser MUST be unchanged.
- **FR-009**: The hand-off to the Scenario runner MUST carry the range; the runner's hand-off note MUST name its midpoint, and the comparison sentence of the run the hand-off starts MUST use its minimum and maximum, on the survival rounded to a whole percent (below the minimum; from the minimum to under 5 points above the maximum; from there up). A hand-off without a range MUST read as 80-85.
- **FR-010**: With 80 and 85, or neither field sent, every result MUST be bit-identical to today: the engine, the Optimizer's result and step counts for the Optimal page's defaults, the streamed response byte for byte, the runner's Optimize and Optimize Social Security, and the Strategy Lab (its engine fingerprint unchanged).
- **FR-011**: The number of steps the Optimizer reports MUST NOT depend on the range.
- **FR-012**: The runner's Optimize button, Optimize Social Security, Gordon, the splash page, the Strategy Lab and Model Info MUST keep 80-85%.
- **FR-013**: Every new or changed visible string, and the server's new messages, MUST be in English and Spanish, the server's messages translated on the page like the other server messages (`server.*` templates, and `field.*` names for the two fields).
- **FR-014**: The same PR MUST bring principle I of the constitution and CLAUDE.md's Goal into agreement with the feature: 80-85% stays the app's default and the range every model choice was measured at, and the Optimal page lets a Plus visitor aim for another range. The constitution's version and dates are raised per its governance (a MINOR raise, 1.1.0 to 1.2.0: the owner's decision, 2026-12-18, since the principle gains guidance rather than being redefined). CLAUDE.md's Optimizer and hand-off descriptions are updated likewise.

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

- "Allocation" in the request means the Optimizer's existing recommendations, not the asset mix (first clarification; confirmed by the owner, 2026-12-18).
- The Strategy Lab measured the app's withdrawal-order and conversion choices at 82.5%; they're assumed to remain the right choices at other targets. No lab rerun.
- The constitution (principle I) and CLAUDE.md describe the goal as the spend that survives 80-85%. That stays the default and the range every model choice was measured at; FR-014 updates their wording. Principle I's "a change that touches those choices reruns the lab" is read as not applying: the rules that make the choices are unchanged, and only the target they're judged at moves when the user moves it.
- The response keeps its shape and its field names: `spendAt85`, `spendAtMidpoint` and `spendAt80` (and `SpendAt85`/`SpendAt80` in `ClaimingAgeResult`) carry the spends at the maximum, the midpoint and the minimum of the range requested, so the stream at 80-85 stays byte for byte today's. The plan documents the names' new meaning. The page reads the range from the request it sent (`lastRequest`).
- The three survival fractions are derived so that 80 and 85 give exactly today's constants (0.85, 0.825, 0.80), e.g. one division each ((80 + 85) / 200 is exactly 0.825 in floating point); a test pins it.
- The range isn't remembered between visits, like the page's other inputs.
- No change to Core: the target only changes where the Optimizer reads its sorted break-evens.

## Review notes (2026-12-18)

**Checked against the code** (worktree `feature/126-survival-target` at `ada89e4`): `SpendingOptimizer` (the three constants, `SpendAtSurvival`'s index arithmetic, `BestCandidate`'s probe, `ScreenPurchases`, `BuyOnRetireOn`, `BuyWithArrival` and `OptimumFor`, all of which judge at `SpendAtMidpoint`; `TotalSteps`, which doesn't depend on the targets), `OptimizationModels` (`ClaimingAgeResult.SpendAt85/SpendAtMidpoint/SpendAt80`), `OptimalRequest` (`Paths` is `int?`), `FreeTier` (`LockedInputs` is generic and shared with the runner's endpoints; `LimitOptimizer` silently replaces the 62/70 amounts and path count before validation), `Program.cs` (`/api/optimal`: limit, 400, then the 403s; `/api/run/optimize` has no range), `OptimalStream`'s teaser (the midpoint spend of the plan without a purchase), `optimal.html` (the intro and `optimal.pathsHint` are the page's only static 80-85; the Simulated markets fieldset is `data-locked="hide"`), `optimal.js` (`renderCard`'s `inBand` on the unrounded rate at 0.8/0.85, `optimal.spendAbout`, the table's `spend85/825/80` headings, `simulatorHandoff`, `lastRequest`), `app.js` (`applySimulatorHandoff`, `handoffText`'s `runner.handoff`, `storyLines`/`fromOptimize`, which keeps the tip for the Optimal page's hand-off), `run-story.js`'s `tip` (rounded percent: below 80, under 90, else), and every 80-85 / 82.5 / 85% / 80% in `en.json` and `es.json`. The Optimal page's and hand-off's strings the spec lists are complete: `optimal.intro`, `optimal.pathsHint`, `optimal.table.spend85/825/80`, `optimal.bandNote`, `optimal.spendAbout`, `runner.handoff`, `story.tip.*`. The rest (`optimal.teaser`, `runner.optimized*`, `runner.optimizeTitle`, `gordon.*`, `splash.*`, `info.*`, `lab.*`) belong to Free, the runner's Optimize, Gordon, the splash or Model Info, which keep 80-85. Checked the arithmetic: (80 + 85) / 200, 85 / 100 and 80 / 100 equal today's constants exactly; at 167 markets the 99% spend is the second-lowest break-even, as the spec says.

**Changed:**
- Clarification 2, US2 scenario 3: a fraction gets the same keyed 400, and why the server must read the value as a number (an integer binding would give the framework's unkeyed 400).
- Clarification 4, FR-007, a new edge case: the Free 403 is `/api/optimal`'s own check (`LockedInputs` is shared with endpoints that have no range); the fields stay visible for Free, unlike the hidden markets choice; and refusing differs on purpose from `LimitOptimizer` quietly replacing the other `optimizer-full` inputs.
- FR-001: the fields sit outside the Simulated markets fieldset, which Free can't see; inside it, Free would never see the locked fields US3 describes.
- Clarification 5, FR-006: the introduction and hint follow the fields as entered (the last valid range while one is invalid), the card and table the result's range; the comparison sentence's "the app aims for" wording is flagged for the plan.
- US4 scenario 2, FR-009: the thresholds are on the rounded percent, "close" runs to *under* max + 5, and the "capped at 100" rule is dropped (it was ambiguous and adds nothing: with a maximum of 95 or more, 100% reads as above the range, which is true).
- FR-005, two new edge cases: a one-point range at 167 markets can land just outside in an ordinary market (84-85 gives 85.03%), so the outside-the-range note can't only blame low volatility; and outside the range always means above it.
- New edge case: Share scenario after the hand-off's run carries no range.
- FR-013: the `server.*` and `field.*` keys the new errors need.
- New FR-014, replacing the assumption that left it to the plan: the constitution's governance requires principle I and CLAUDE.md to agree with the code in the same PR, so updating them is a requirement, not an option.
- Assumptions: the response's field names stay (`spendAt85` carries the maximum's spend) to keep the 80-85 stream byte-identical; the fractions are derived so 80/85 give today's constants exactly; principle I's lab-rerun rule read as not applying, with the reason.

**For the owner to decide or confirm** (none blocks planning; each has a default):
- The first clarification: "allocation" read as the Optimizer's recommendations, not the asset mix. (Confirmed by the owner, 2026-12-18: the asset mix stays the user's input.)
- The other clarifications' defaults (50-99, Plus only, Free refused with a 403, scope limited to the Optimal page and its hand-off).
- The constitution change (FR-014): decided by the owner as a MINOR raise (2026-12-18). The goal becomes "80-85% by default, the user's range on the Optimizer".
- No Strategy Lab rerun: the order and conversion choices were measured only at 82.5%.
- Whether to require a minimum width (for example 2 points) so a range is always reachable at 167 markets. The spec allows one-point ranges and relies on the note.

**Verdict: APPROVED** — after the fixes above, the spec matches the code, its requirements are testable, and the clarifications, stories, requirements, success criteria and assumptions agree. It keeps the bit-identical promise at 80-85 and is consistent with principle V (the server refuses the paid input). Principle I's wording is handled by FR-014. What's left are the owner's confirmations of the defaults, none of which blocks the plan.
