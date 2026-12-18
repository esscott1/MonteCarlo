# Feature Specification: Let the Optimizer choose the stocks/bonds/cash mix

**Issue**: #130 (https://github.com/esscott1/MonteCarlo/issues/130)

**Feature Branch**: `feature/130-optimize-mix`

**Depends on**: #126 (`specs/009-survival-target`, PR #129, not yet merged): the user-chosen survival range whose midpoint this feature maximizes. The branch is cut from `feature/126-survival-target`.

**Created**: 2026-12-18

**Status**: Draft

**Input**: The owner's request (2026-12-18), filed as issue #130: "i want the optimizer to have a checkbox on the allocation input page where, if the check box is checked, the optimizer will adjust the Allocation % for Stocks, Bonds, and Cash to optimize the money available per the desired survival percentage range."
- **Why.** The Optimizer takes the asset mix (the share in stocks, bonds and cash) as the user's input. In #126 the owner chose to keep it that way ("keep the mix as my input"), so a household that doesn't know which mix suits its plan gets no help choosing one. This feature is the opt-in: tick a box and the Optimizer chooses the mix too.
- **What.** On the Optimal page's Asset Classes tab, a checkbox, unticked by default. Ticked, the Optimizer searches the stocks/bonds/cash percentages for the one fixed mix that allows the most monthly spending at the midpoint of the user's survival range, then recommends everything else (the range's spends, the Social Security start, the withdrawal order and conversion line, any annuity purchase) at that mix, as it does today at the user's mix.
- **Unchanged.** Unticked, every result is exactly today's. Each class's return and standard deviation and the stock-bond correlation stay the user's inputs. The Scenario runner's Optimize button, Optimize Social Security, Gordon, the Strategy Lab and Model Info are unchanged.

## Clarifications

### Session 2026-12-18

The owner couldn't answer questions while the spec was written, so each point below was settled with a default to confirm. The owner's earlier answer in #126 ("keep the mix as my input") stands: the mix is the user's unless they tick this box.

- Q: Where is the checkbox, and what does unticked mean? → A: (default chosen for the owner, to confirm) On the Optimal page's Asset Classes tab, under the allocation total and the blended line, labeled **Let the Optimizer choose the mix**, with a short hint that it finds the stocks/bonds/cash split allowing the most spending at the survival target while the returns, standard deviations and correlation stay the user's. Unticked by default, and not remembered between visits, like the page's other inputs. Unticked means bit-identical results to today: the engine, the Optimizer's result and step counts, the streamed response byte for byte (no new fields in it), and the Strategy Lab.
- Q: What does the Optimizer change? → A: (default chosen for the owner, to confirm) Only the three allocation percentages. Each class's return, its standard deviation and the stock-bond correlation stay as the user entered them. The result is one fixed mix for the whole plan, held in every account and rebalanced each year, as today; a mix that changes over time (a glide path) is out of scope.
- Q: What is it optimizing? → A: (default chosen for the owner, to confirm) The mix that maximizes the spend at the midpoint of the user's survival range (#126: 82.5% for the default 80-85). The range's two spends, the Social Security start, each age's withdrawal order and conversion line, and the annuity purchases are then all chosen at that mix, exactly as they're chosen at the user's mix today. The chosen mix replaces the user's only when it strictly raises the midpoint spend; a tie keeps the user's mix.
- Q: Which mixes are searched, and how fast must it be? → A: (default chosen for the owner, to confirm) Whole-percent mixes summing to 100 on a **5% grid** (each class 0%, 5%, ..., 100%: 231 mixes), plus the user's own mix, whatever its percentages. Proposed search, coarse then fine, like today's purchase search (screen cheaply, then search the finalists in full): (1) today's plan at the user's mix; (2) a coarse screen of the 66 mixes on the **10% grid**, every path run once at the user's-mix plan's midpoint spend, at its recommended claiming age with that age's withdrawal order and conversion line, ranked by the most paths surviving, then the after-tax money left; (3) a fine screen of the 5%-grid neighbours (each class within 5 points) of the coarse screen's best 3 mixes, ranked the same way; (4) the best 2 screened mixes searched in full (every weighed claiming age, every order and conversion line, as today's plan); the highest midpoint spend among them and the user's mix wins. The plan may refine the screen as long as the step count stays known up front and the run-time limit holds. Every mix is judged on the same simulated markets: path *i* draws the same random numbers for every mix and only the weights blending them differ, so mixes are compared fairly (today's draws already work this way: three normals a year, whatever the weights). Run-time limit: for the Optimal page's defaults at 500 markets on 12 cores (Release), a ticked run takes no more than **4×** the unticked run on the same inputs and machine, measured together. Baseline (CLAUDE.md's measurement): about 2.5 s with the purchase search and the stage for the $1M arriving in year 10 (65 steps), 0.9 s without purchases; so at most about 10 s and 3.6 s. The progress bar stays exact: the proposed search adds 2 + 2 × (claiming ages weighed) steps, known before the run (85 instead of 65 for the defaults).
- Q: How do annuity purchases fit in? → A: (default chosen for the owner, to confirm) The cheapest sound order: choose the mix on the plan without a purchase, then run today's full search, purchases included (on the plan start date and with money arriving), at that mix. Trade-off: an income annuity is bond-like, so with one bought the best mix may hold more stocks than the mix chosen without it; searching mixes and purchases together would multiply the purchase stages' cost by the number of mix finalists (about 3× their time). The result is still never worse than today's: the purchase search starts from a plan at least as good as the user's mix allows, and keeps a purchase only when it raises the spend.
- Q: What does the visitor see? → A: (default chosen for the owner, to confirm) The recommendation card names the chosen mix beside the spend (stocks, bonds and cash percentages and what they blend to: the expected return and standard deviation), with the spend at the user's own mix and at the chosen one (both before any annuity purchase, so the comparison is like for like); when no mix beat the user's, it says the user's mix was kept. The Asset Classes tab shows the chosen percentages in the allocation fields, its blended line following them, with a note giving the user's own mix. Re-running starts from the user's own mix, just as purchases are added back to the balances today, so the Optimizer never starts from its own previous choice. Editing an allocation field makes the fields as edited the user's own mix (the note goes); unticking the box puts the user's own mix back in the fields. Run in Scenario runner carries the chosen mix, and its note names it beside the user's own.
- Q: Who can tick it? → A: (default chosen for the owner, to confirm) Plus and Pro, under the existing `optimizer-full` feature (the full Optimizer). A Free visitor sees the checkbox locked unticked with the Plus badge (greyed without a badge in Free Only mode); the Free teaser is unchanged. The server refuses a Free visitor's request with it ticked with a 403 keyed `optimizeMix`, after validation's 400, as `/api/optimal`'s own check beside the survival range's (`FreeTier.LockedSurvivalRange`).
- Q: What else uses it? → A: (default chosen for the owner, to confirm) Only the Optimal page. The Scenario runner's Optimize button, Optimize Social Security, Gordon, the splash page, the Strategy Lab and Model Info are unchanged; the runner's requests have no such field.
- Q: Choosing the mix on the same markets it's judged on flatters the result. How is that handled? → A: (default chosen for the owner, to confirm) Picking the best of many mixes on 500 markets favours a mix that happened to do well on those particular markets, so its survival there reads a little high. Three measures: (1) the coarse 5% grid and only 2 full searches limit how many noisy comparisons are made; (2) a **check on fresh markets**: once the plan is chosen, its survival at the recommended spend is measured on as many markets again that the search never saw (the next paths after the search's), and the card shows it as a plain figure ("On 500 fresh simulated markets, this plan lasted in 82%"), with a footnote saying why it can differ from the target; it doesn't change the card's colour or the existing outside-the-range note, which still judge the verified survival on the search's markets; (3) the Scenario runner's random runs, which the hand-off starts, are a further independent check. The fresh-market check adds no progress step.
- Q: Languages? → A: (default chosen for the owner, to confirm) Everything visible, the checkbox, its hint, the card's lines, the tab's note, the hand-off sentence and the server's new message, in English and Spanish.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A Plus visitor lets the Optimizer choose the mix (Priority: P1)

A Plus visitor on the Optimal page, with the default 60/30/10 mix and the 80-85 range, ticks **Let the Optimizer choose the mix** on the Asset Classes tab and presses Find optimal. The progress line counts through the extra checks. The card recommends the monthly spend at 82.5% survival with the mix that allows the most, for example "Stocks 75%, bonds 20%, cash 5%: blends to 7.08% expected return, 14.35% std. dev." (with the default returns), and says what the spend was at the user's own 60/30/10. The Social Security start, the withdrawal order and conversion line, and any annuity purchase are chosen at the chosen mix.

**Why this priority**: This is the request: the Optimizer adjusts the allocation to get the most spending at the survival target.

**Independent Test**: Run the Optimizer on the same inputs with the box unticked and ticked; check that the ticked result's midpoint spend is at least the unticked one's (strictly higher whenever the chosen mix differs from the user's), that its mix sums to 100 in whole 5% steps (or is the user's own), that every other recommendation is what today's Optimizer gives for the chosen mix, and that unticked is byte for byte today's.

**Acceptance Scenarios**:

1. **Given** the Optimal page's defaults and the box ticked, **When** a Plus visitor presses Find optimal, **Then** the recommendation is the most spending at the range's midpoint over the mixes searched (the user's own included), and the card names the chosen mix and what it blends to.
2. **Given** the same result, **When** the card is drawn, **Then** it shows the spend at the user's own mix and at the chosen mix, both before any annuity purchase.
3. **Given** inputs where no searched mix beats the user's, **When** the Optimizer runs ticked, **Then** the user's mix is kept, the card says so, and the rest of the result is exactly the unticked result's.
4. **Given** the box unticked (or the request without the field), **When** the Optimizer runs, **Then** the result, the step count and every streamed byte are exactly today's.
5. **Given** the box ticked, **When** the Optimizer runs, **Then** the progress line's total is known from the start, never moves, and the count ends exactly at it.
6. **Given** a survival range of 90-95 (#126) and the box ticked, **When** the Optimizer runs, **Then** the mix chosen is the one that allows the most spending at 92.5%.
7. **Given** a result found with the box ticked, **When** the visitor switches the language, **Then** the card and the tab's note are redrawn in that language without re-running.

---

### User Story 2 - The chosen mix goes into the inputs, and re-running starts over (Priority: P1)

After a ticked run, the Asset Classes tab shows the chosen percentages, its blended line follows them, and a note under the table says "Chosen by the Optimizer. Your mix: stocks 60%, bonds 30%, cash 10%." The visitor presses Find optimal again without editing: the Optimizer starts from 60/30/10 again and reaches the same answer. If the visitor edits an allocation field, the fields as edited become their own mix; if they untick the box, 60/30/10 comes back.

**Why this priority**: Without it, a second run would start from the Optimizer's own choice, and the visitor couldn't tell their mix from the chosen one: the same problem the purchase add-back already solves for the balances.

**Independent Test**: In a browser, run ticked, check the fields and note; run again unedited and check the request carries the user's own mix and the result is identical; edit a field and check the note goes and the edit is sent as the user's mix; untick and check the user's mix returns to the fields.

**Acceptance Scenarios**:

1. **Given** a ticked result that chose a different mix, **When** it's shown, **Then** the allocation fields hold the chosen percentages, the blended line describes them, and the note gives the user's own mix.
2. **Given** that state, **When** the visitor presses Find optimal without editing, **Then** the request carries the user's own mix and the result is the same as the first run's.
3. **Given** that state, **When** the visitor edits any allocation field, **Then** the note goes and the three fields as they now stand are the user's own mix for the next run.
4. **Given** that state, **When** the visitor unticks the box, **Then** the user's own mix returns to the fields and the note goes.
5. **Given** a ticked result that kept the user's mix, **When** it's shown, **Then** the fields are unchanged and no note appears.

---

### User Story 3 - Run in Scenario runner carries the chosen mix (Priority: P2)

A Plus visitor with a ticked result presses Run in Scenario runner. The runner's Asset Classes tab holds the chosen mix, its runs use it, and its hand-off note adds that the Optimizer chose this mix and what the visitor's own was.

**Why this priority**: The runner is how a visitor checks a recommendation with random runs; running it on the user's mix instead would test a different plan.

**Independent Test**: Hand off a ticked result and check the runner's allocation fields, its request's mix and its note; hand off an unticked result and an older hand-off, and check both read exactly as today.

**Acceptance Scenarios**:

1. **Given** a ticked result that chose a different mix, **When** it's handed off, **Then** the runner's allocation fields hold the chosen mix and its run uses it.
2. **Given** that hand-off, **When** the runner's note is drawn, **Then** it names the chosen mix and the user's own mix.
3. **Given** a hand-off from an unticked result, a ticked result that kept the user's mix, or a hand-off saved before this feature, **When** the runner opens it, **Then** it reads exactly as today.

---

### User Story 4 - Free sees it locked (Priority: P2)

A Free visitor sees the checkbox locked unticked with the Plus badge. Their teaser is unchanged. A request from a Free visitor with it ticked is refused.

**Why this priority**: Paid features are enforced by the server (constitution, principle V).

**Independent Test**: As a Free visitor, check the checkbox is locked with the badge; post a ticked request and check for a 403 keyed `optimizeMix`; post an unticked one and check the teaser is today's.

**Acceptance Scenarios**:

1. **Given** a Free visitor, **When** the Optimal page loads, **Then** the checkbox is unticked, can't be ticked, and carries the Plus badge (greyed with no badge in Free Only mode).
2. **Given** a Free visitor's valid request with the box ticked, **When** it reaches the server, **Then** it's refused with a 403 keyed `optimizeMix`.
3. **Given** a Free visitor's invalid request with the box ticked, **When** it reaches the server, **Then** the 400 comes first, as for other inputs.
4. **Given** a Free visitor's request unticked or without the field, **When** it runs, **Then** the teaser is exactly today's.
5. **Given** a Free visitor who enters a Plus code in another tab, **When** the page unlocks, **Then** the checkbox becomes usable in place, still unticked.

---

### User Story 5 - The visitor sees how the plan does on fresh markets (Priority: P3)

Beside the chosen mix, the card says how the chosen plan did on as many simulated markets again that the search never saw: "On 500 fresh simulated markets, this plan lasted in 81%." A footnote explains that choosing the best of many mixes on one set of markets favours mixes that suited those markets, so a fresh set gives a fairer read, and that it varies by a point or two either way by chance alone.

**Why this priority**: It keeps the recommendation honest about a bias the search itself introduces, but the recommendation is usable without it.

**Independent Test**: Run ticked and check the figure equals the share of paths after the search's (the same count) that survive the recommended plan at its recommended spend; check it adds no progress step and doesn't change the card's colour or note.

**Acceptance Scenarios**:

1. **Given** a ticked result, **When** the card is drawn, **Then** it shows the plan's survival on fresh markets, the count of fresh markets equal to the Simulated markets choice.
2. **Given** a fresh-market survival outside the range, **When** the card is drawn, **Then** the card's colour and the outside-the-range note still follow only the verified survival on the search's markets.
3. **Given** an unticked result, **When** the card is drawn, **Then** no fresh-market figure is shown or sent.

---

### Edge Cases

- The user's own mix isn't on the 5% grid (say 63/27/10, or fractional percents, which the fields allow): it's always a candidate, and a grid mix replaces it only by strictly raising the midpoint spend.
- Two searched mixes tie on the midpoint spend: the user's mix wins a tie; between grid mixes, the one with the lower blended standard deviation (the steadier one).
- A corner mix wins (100% stocks, or 0% bonds): allowed; any whole-5% mix summing to 100 is a candidate.
- Unusual return inputs (cash with the highest return and the lowest standard deviation, a Plus visitor's own figures): the Optimizer may choose all cash. With almost no volatility, survival can jump from almost every market to almost none, and today's outside-the-range note appears as it does for such a mix entered by hand.
- The allocation must still total 100% with the box ticked: the user's mix is validated as today (it's the starting point and the comparison), with the same messages and 400.
- Purchases switched off (**Consider buying an annuity** unticked) or the plan already holding three annuities: the mix search runs the same; the stages after it are today's.
- A job still paying: the mix search weighs the same claiming ages as the rest of the Optimizer (`AgesWeighed`), and its step count follows them.
- 167 or 333 simulated markets: the search and the fresh-market check use that count.
- The visitor closes the tab mid-search: the work stops, as today.
- A ticked result is shown and the visitor edits other inputs (balances, ages) without re-running: the card and tab still describe the result shown; the next run starts from the user's own mix.
- The runner's Share scenario after a ticked hand-off copies the runner's request, whose mix is the chosen one: the link opens with that mix, as any runner mix would.
- The verified survival can't fall below the midpoint in an ordinary market, with or without the mix search; the mix doesn't change how the card judges it.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Optimal page's Asset Classes tab MUST offer a checkbox, **Let the Optimizer choose the mix**, with a hint, unticked by default and not remembered between visits.
- **FR-002**: The request MUST carry the choice as `optimizeMix` (true or false; missing means false); a value that isn't true or false MUST be a 400 keyed `optimizeMix`.
- **FR-003**: Unticked or missing, every result MUST be bit-identical to today: the engine, the Optimizer's result and step counts, the streamed response byte for byte (no new fields), the runner's Optimize and Optimize Social Security, and the Strategy Lab (its engine fingerprint unchanged).
- **FR-004**: Ticked, the Optimizer MUST vary only the three allocation percentages; each class's return and standard deviation and the stock-bond correlation stay the user's, and the result is one fixed mix rebalanced yearly.
- **FR-005**: The candidates MUST be the user's own mix and whole-percent mixes on a 5% grid summing to 100, searched coarse then fine (screen, then a full search of the finalists); the search's step count MUST be known before the run.
- **FR-006**: The chosen mix MUST be the candidate searched in full with the highest spend at the survival range's midpoint; it replaces the user's mix only when strictly higher, ties going to the user's mix, then to the lower blended standard deviation.
- **FR-007**: Every candidate mix MUST be judged on the same simulated markets: path *i* uses the same random draws for every mix, only the weights differ.
- **FR-008**: At the chosen mix, the range's spends, the Social Security start, each age's withdrawal order and conversion line, and the annuity purchases (on the plan start date and with money arriving) MUST be chosen exactly as today; the purchase search runs after the mix is chosen.
- **FR-009**: The progress bar MUST stay exact: the total is reported at the start, never changes, and the count ends exactly at it.
- **FR-010**: For the Optimal page's defaults at 500 markets on 12 cores, a ticked run MUST take no more than 4× the unticked run on the same inputs and machine, with purchases weighed and without.
- **FR-011**: A ticked result MUST include the chosen plan's survival at its recommended spend on as many fresh markets as the search used (paths the search never ran), shown on the card with an explanatory footnote; it adds no progress step and doesn't change the card's colour or the outside-the-range note.
- **FR-012**: The card MUST name the chosen mix and what it blends to, and show the spend at the user's own mix and at the chosen mix (both before any purchase), or say that the user's mix was kept.
- **FR-013**: The Asset Classes tab MUST show the chosen percentages with the blended line following them and a note giving the user's own mix; re-running MUST send the user's own mix; editing an allocation field MUST make the fields as edited the user's own mix; unticking MUST restore the user's own mix to the fields.
- **FR-014**: Run in Scenario runner MUST carry the chosen mix into the runner's allocation, and the runner's note MUST name it beside the user's own mix; hand-offs without a chosen mix MUST read as today.
- **FR-015**: Ticking MUST be part of `optimizer-full` (Plus and Pro). A Free visitor MUST see it locked unticked with the Plus badge (greyed without one in Free Only mode), `/api/optimal` MUST refuse a Free visitor's ticked request with a 403 keyed `optimizeMix` after validation's 400, and the Free teaser MUST be unchanged.
- **FR-016**: The runner's Optimize button, Optimize Social Security, Gordon, the splash page, the Strategy Lab and Model Info MUST be unchanged.
- **FR-017**: Closing the page mid-run MUST stop the mix search, as it stops the rest of the Optimizer today.
- **FR-018**: Every new visible string and the server's new message MUST be in English and Spanish, the server's message translated on the page like the other server messages (a `server.*` template, and a `field.*` name for `optimizeMix`).
- **FR-019**: The same PR MUST update CLAUDE.md's Optimizer description (the market is the template's own unless the mix is optimized; the mix search, its steps and its run time; the hand-off's chosen mix).

### Key Entities

- **Candidate mix**: a split of the portfolio into stocks, bonds and cash in whole percents summing to 100 (5% steps), or the user's own mix; blended with the user's own returns, standard deviations and correlation.
- **Mix decision**: the chosen mix, the user's own mix, the midpoint spend at each (before any purchase), whether the user's was kept, and the chosen plan's survival on fresh markets.
- **Recommendation**: as today (the spend at the midpoint, the range's spends, the Social Security start, the order and conversion line, any purchases, the verified survival), found at the chosen mix.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For the Optimal page's defaults at 500 markets, a ticked run's recommended spend is at least the unticked run's, its mix sums to 100%, and its verified survival is inside the survival range.
- **SC-002**: Unticked, 100% of Optimizer results, streams and step counts are identical to before the change, and the Strategy Lab's engine fingerprint is unchanged.
- **SC-003**: For the Optimal page's defaults at 500 markets on 12 cores, a ticked run takes no more than 4× the unticked run's time, with purchases and without (baseline about 2.5 s and 0.9 s).
- **SC-004**: In 100% of runs the progress count ends exactly at the total announced at the start.
- **SC-005**: Running ticked twice on the same inputs, without editing, gives the same mix and the same result both times.
- **SC-006**: 100% of Free visitors' ticked requests are refused as a paid input, and the Free teaser is identical to before.
- **SC-007**: On the Spanish page, none of the feature's text appears in English.

## Assumptions

- The mix is a user input the user may hand to the Optimizer, not a choice about which account pays for spending or taxes, so principle I's Strategy Lab rule doesn't apply and the constitution is unchanged. The withdrawal order and conversion line are still chosen per household, now at the chosen mix; that the lab's findings (measured over its households' markets) hold at the chosen mix is an assumption, with no lab rerun.
- The model's existing assumptions carry over to any mix: every account holds the same mix, rebalanced yearly, with no gains realized by rebalancing.
- A 5% grid is fine enough: near the best mix the spend changes little from one 5% step to the next, so a finer grid would mostly fit noise in the markets (see the honesty clarification).
- Screening the mixes at one claiming age (the user's-mix plan's recommended one) finds the finalists well enough; the finalists' full searches weigh every claiming age.
- The fresh markets are the paths right after the search's (for 500 markets, paths 500 to 999), drawn the same way for the chosen mix.
- The response's names for the new figures are left to the plan; unticked, the response has none of them, so it stays byte for byte today's.
- The hand-off stays readable by older pages' rules: a hand-off without a chosen mix reads as today.
