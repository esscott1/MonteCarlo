# Feature Specification: Carry on past a run's first shortfall

**Issue**: #187 (https://github.com/esscott1/MonteCarlo/issues/187)

**Feature Branch**: `feature/187-carry-on-past-shortfall`

**Created**: 2027-01-01

**Status**: Approved by the owner 2027-01-01

**Input**: The owner's confirmed summary of 2027-01-01, with the owner's answers of the same day. Where this differs from the issue's text, this spec rules.

- **Need.** A simulated run ends in the first year its money falls short of the planned spending. In real life that year isn't the end: Social Security, an annuity or a job may still pay, and money locked before 59½ opens up later. A visitor can't see what they could still spend afterwards, or whether the plan recovers.
- **What changes.** A run carries on to the end of the plan, spending each year what it can, up to the plan. The year tables show the later years, and the Game tab drives on through them.
- **What doesn't change.** A run that fell short still didn't survive. Every survival rate, every answer from the Spending Optimizer, and the balance chart and summary figures stay as they are.
- **Also in this work, for the Game tab:** a 0.5× speed that the trip opens at, the visitor's age beside the year on each mile marker, a progress bar to rewind and fast-forward, negative returns in red on the returns signs, and the monthly dollars beside each source that recharges the gauge.
- **Who it's for.** The later years in the year tables are for every tier. The Game tab stays a Plus and Pro feature, with its Free preview.

## Clarifications

### Owner's answers 2027-01-01

- Q: After a shortfall, what do the balance chart, the average ending balance and lifetime tax show? → A: They stay as they are: a run that fell short counts as $0 from that year on.
- Q: Who sees the later years? → A: Every tier, in the year tables. Years where the amount falls short get an orange background, and the run's summary still says "fell short in year X", for example "fell short in year 25".
- Q: What does a year that can't meet the plan do? → A: It spends everything it can reach and makes no Roth conversion, no 0% gain harvest and no Roth contribution.
- Q: Which age goes on the mile marker? → A: The age reached in that calendar year, for example "2035 (63 yrs old)".
- Q: Which speed does the trip open at? → A: 0.5×.
- Q: What about the Free preview? → A: It shows the age too, and carries on past a shortfall inside its three years.
- Q: One pull request or several? → A: One, all under issue #187.
- Q: Anything else for the Game tab? → A: A progress bar at the bottom, like a video player's: the visitor grabs the dot on the line and moves it left or right to rewind or fast-forward.
- Q: How do negative returns show on the returns signs? → A: In red text.
- Q: What does the recharge line under the charge gauge say? → A: Each source with its monthly dollars, for example "Recharging: Social Security ($3,500), Annuity ($2,300)".

### Session 2027-01-01

The owner confirmed the draft's defaults.

- Found while planning: today a run's first short year can still convert to Roth and harvest gains. The owner's answer above (a year that can't meet the plan does neither) now covers that year too, so its figures can differ from today's (FR-009). Otherwise a conversion made in a short year before 59½ would unlock money the next year.

- Q: When does the car hit the wall? → A: In the first year from which the portfolio is at $0 and no income or money arrives again, to the end of the plan. A year with nothing to spend while income starts later is driven at $0 with smoke.
- Q: Does a year that meets the plan again go back to normal? → A: Yes. It converts, harvests and contributes like any other year; only short years skip those.
- Q: Does the year table say the chart and averages count the run as $0? → A: Yes, one line under the year table of a run that fell short.
- Q: What does the end sign say for a run that fell short but reached the end? → A: The year, the age, the balance left and how many years fell short. The engine's fire goes away.
- Q: What happens when the visitor lets go of the progress dot? → A: A trip that was playing carries on from there; a paused trip stays paused; moving back from the ending clears it.
- Q: What is the amount beside each recharge source? → A: One payment's amount that year, before tax; several annuities as one; money arriving as its whole amount.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See what I could still spend after the money falls short (Priority: P1)

A visitor runs a scenario in which some markets fall short. They open one of those runs. Today its year table ends in the year of the shortfall. Now it goes on to the end of the plan: each later year shows what was actually spent against what was planned, from Social Security, annuities, pay and whatever money can still be reached. Every year that fell short has an orange background.

**Why this priority**: This is the request. The first shortfall isn't the end of a retirement, and the visitor can't see the rest of it today.

**Independent Test**: Run a scenario with a high withdrawal and Social Security, open a run that fell short, and check that its year table runs to the plan's last year, with each short year in orange showing what was spent and how far short it was.

**Acceptance Scenarios**:

1. **Given** a run whose money runs out in its 25th year while Social Security pays, **When** the visitor opens its year table, **Then** the table has a row for every year to the end of the plan, and each year after the 25th shows the spending that Social Security (and any annuity or pay) provided after tax.
2. **Given** a year in which spending was below the plan, **When** the visitor reads its row, **Then** the row has an orange background and says how far short of the plan the year fell, in dollars and as a share, as the year of the first shortfall does today.
3. **Given** a run that fell short, **When** the visitor reads its line in the per-run table, **Then** it still says the run fell short in its first short year, and its other figures are what they are today.
4. **Given** a visitor on the Free tier, **When** they open a run that fell short, **Then** they see the later years too, with the same tax-detail preview as in any other year.
5. **Given** a run that lasted the plan, **When** the visitor opens it, **Then** nothing about it has changed.

---

### User Story 2 - See a plan recover once locked money opens up (Priority: P1)

A visitor plans to stop work at 55 with most of their money in accounts they can't draw from until 59½. In weak markets the money they can reach runs out at 57. Today the run ends there. Now it carries on: two or three short years, then from 59½ the run draws on the rest and meets the plan again. The short years are orange; the years after are not.

**Why this priority**: It's the second case the issue names, and the one where stopping at the first shortfall hides the most: the run still holds most of its money.

**Independent Test**: Run a scenario that starts before 59½ with little money outside Tax Deferred, open a run that fell short before 59½, and check that the years from 59½ meet the plan with no orange background.

**Acceptance Scenarios**:

1. **Given** a run that falls short at 57 with most of its money locked, **When** the visitor opens its year table, **Then** the years before 59½ show the little that could be spent, in orange, and the balances still show the locked money growing.
2. **Given** the same run, **When** it reaches the first year the money can be withdrawn, **Then** that year and the years after meet the plan, have no orange background, and convert, harvest and contribute as any year that meets its plan does.
3. **Given** the same run, **When** the visitor reads the results summary, **Then** the run still counts as one that didn't survive, and the survival rate is what it would have been before.

---

### User Story 3 - The trip drives on past a shortfall (Priority: P1)

A Plus visitor plays a run that falls short. Today the car stops with its engine on fire. Now it drives on: the road turns rough and smoke comes from under the hood while spending is below the plan, and the road is smooth again if the run recovers. The car reaches the end of the plan, or crashes into a brick wall in the year the money is gone and nothing else is coming in.

**Why this priority**: The Game tab was built to show the journey, and issue #185 left this part of it for this work.

**Independent Test**: Play the worst-case trip of a scenario with Social Security and a high withdrawal, and check that the car drives on through the short years with smoke on a rough road and arrives at the end of the plan.

**Acceptance Scenarios**:

1. **Given** a run that falls short in a year while income still arrives, **When** the car enters that year, **Then** the road turns rough, smoke comes from under the hood, the speedometer shows the lower spend against the plan's, and the car keeps driving.
2. **Given** a run that recovers, **When** the car enters the first year that meets the plan again, **Then** the road is smooth and the smoke stops.
3. **Given** a run that fell short but reached the plan's last year, **When** the car passes the last marker, **Then** it arrives at an end sign that gives the year, the age, the balance left and how many years fell short.
4. **Given** a run whose portfolio is at $0 with no Social Security, annuity, pay or money arriving from some year on, **When** the car reaches that year, **Then** it crashes into a brick wall, the trip ends there, and a sign gives the year and the age.
5. **Given** a run with a year of nothing to spend but income starting later (the money gone at 60, Social Security from 62), **When** the car drives those years, **Then** it crawls on with smoke at a spend of $0 and picks up when the income starts; it doesn't hit the wall.
6. **Given** a Free visitor's preview whose run falls short inside its three years, **When** it plays, **Then** it drives on through the short years the same way and ends at the preview's closing sign.

---

### User Story 4 - Rewind and fast-forward the trip (Priority: P2)

Under the trip is a progress bar like a video player's: a line for the whole trip with a dot where the car is. The dot moves as the trip plays. The visitor drags it left to go back to a year they want to see again, or right to skip ahead.

**Why this priority**: A long plan takes minutes to play. Without it, seeing one year again means replaying from the start.

**Independent Test**: Play a trip to about halfway, drag the dot back to an earlier year and check that the car, the signs and both gauges show that year; drag it to the end and check the ending shows.

**Acceptance Scenarios**:

1. **Given** a trip being played, **When** time passes, **Then** the dot moves along the line in step with the car, from the start of the plan to the trip's end.
2. **Given** a trip at any point, playing or paused, **When** the visitor drags the dot or clicks a place on the line, **Then** the trip moves to that point: the car, the mile markers and signs, the road, the speedometer and the charge gauge all show it.
3. **Given** a trip that was playing, **When** the visitor lets go of the dot, **Then** it carries on playing from there; a paused trip stays paused.
4. **Given** a trip that has ended, **When** the visitor drags the dot back, **Then** the ending goes away and the trip can be played on from that point.
5. **Given** the keyboard, **When** the visitor focuses the bar and presses the left or right arrow, **Then** the trip moves a year back or forward; Home goes to the start and End to the end. The bar reads out the year and age it is on.
6. **Given** the Free preview, **When** the visitor uses the bar, **Then** it covers only the preview's years.
7. **Given** a visitor who asked for reduced motion, **When** they use the bar, **Then** the trip jumps to the chosen year with no animation, as Previous year and Next year do.

---

### User Story 5 - A slower trip (Priority: P2)

The trip opens at 0.5×, half the speed it had, so each year stays on screen long enough to read its signs. The speed button steps through 0.5×, 1×, 2× and 4×.

**Why this priority**: The owner found the trip too fast to take in at its first speed.

**Independent Test**: Open the Game tab after a run and check that the speed button reads 0.5× and that pressing it steps to 1×, 2×, 4× and back to 0.5×.

**Acceptance Scenarios**:

1. **Given** a page just loaded and a run finished, **When** the visitor opens the Game tab, **Then** the speed is 0.5× and a year takes about four seconds.
2. **Given** the speed button, **When** the visitor presses it, **Then** the speed steps 0.5× → 1× → 2× → 4× → 0.5×, and a trip being played changes speed at once without losing its place.

---

### User Story 6 - My age on each mile marker (Priority: P2)

Each mile marker shows the visitor's age beside the year: "2035 (63 yrs old)". The visitor thinks about retirement in ages, not calendar years.

**Why this priority**: A small change that makes every marker easier to place.

**Independent Test**: Play a trip for a visitor born in 1972 and check that the 2035 marker reads "2035 (63 yrs old)".

**Acceptance Scenarios**:

1. **Given** a birthdate in 1972, **When** the car passes the 2035 marker, **Then** the marker reads "2035 (63 yrs old)" above the money spent that year.
2. **Given** the page in Spanish, **When** the marker shows, **Then** the age is in Spanish.
3. **Given** the Free preview, **When** it plays, **Then** its markers show the age too.

---

### User Story 7 - Spot the bad years at a glance (Priority: P3)

On each year's returns sign, a return below zero is in red text. The visitor sees which years the markets fell without reading every figure.

**Why this priority**: A small change to a sign that already exists.

**Independent Test**: Play a trip with a year in which stocks fell and bonds rose, and check that the stock figure is red and the bond figure isn't.

**Acceptance Scenarios**:

1. **Given** a year in which stocks returned -12.4% and bonds 3.1%, **When** its returns sign shows, **Then** the stock figure is in red with its minus sign and the bond figure is in the sign's usual colour.
2. **Given** a return that shows as 0.0%, **When** its sign shows, **Then** it isn't red.
3. **Given** the dark theme, **When** a negative return shows, **Then** it is in a red that is easy to read on the sign.

---

### User Story 8 - See how much each income adds (Priority: P3)

Under the charge gauge, the recharge line names each income of the year with its monthly amount: "Recharging: Social Security ($3,500), Annuity ($2,300)". The visitor sees not just that income is arriving but how much.

**Why this priority**: A small addition to a line that already exists, and it matters more now that trips drive on with income alone.

**Independent Test**: Play a trip to a year with Social Security and an annuity, and compare the two amounts on the recharge line with that year's table.

**Acceptance Scenarios**:

1. **Given** a year in which Social Security pays 12 times for 42,000 in all and an annuity 12 times for 27,600, **When** the car drives through it, **Then** the line reads "Recharging: Social Security ($3,500), Annuity ($2,300)".
2. **Given** the first year of Social Security, with 5 payments, **When** the line shows, **Then** its amount is one payment's, not the year's total spread over twelve months.
3. **Given** a year in which money arrives, **When** the line shows, **Then** the money arriving has its whole amount, since it comes once.
4. **Given** a year with no income and no money arriving, **When** the car drives through it, **Then** there is no recharge line, as today.
5. **Given** the page in Spanish, **When** the line shows, **Then** its words are in Spanish and its amounts are formatted as the rest of the page's.

---

### Edge Cases

- **A shortfall in the plan's last year.** Nothing comes after it. The year table ends as it does today, and the car arrives at the end sign having fallen short in one year.
- **A shortfall in the first year.** Every later year is still played and listed.
- **A run that falls short, recovers, and falls short again.** Each short year is orange and rough; each year that meets the plan isn't. The summary names the first.
- **A year that falls short by a few dollars.** It's a short year like any other: it spends what it can reach and makes no conversion, harvest or contribution.
- **A year with nothing to spend.** The row shows $0 spent against the plan, in orange.
- **Money arriving after the portfolio is empty** (an inheritance in year 10). It lands as it does today, and the years after it draw on it; the car doesn't hit the wall before it arrives.
- **A planned annuity purchase dated after a shortfall.** It's bought with what the run holds on its date, in full or in part, as it is today in any run.
- **The required minimum distribution and the Medicare surcharge** apply in the later years as in any year.
- **A job that is still paying when the money falls short.** The pay carries on and is spent, up to the plan.
- **A desired spend of $0 in a year** (events can take it there). The year meets its plan: no orange, a smooth road.
- **The wall in the Free preview.** A preview run that reaches the wall inside its three years ends there, not at the closing sign.
- **Dragging the dot during the rough stretch or past the wall's year.** The scene shows whatever that point of the trip holds; the bar's far end is the trip's ending.
- **A new result, another market button, a language switch or a theme switch while dragging.** The bar follows the trip: a new result or market starts it over; a language or theme switch keeps its place.
- **A narrow window.** The bar stays usable at phone width, and its dot is large enough to grab by touch.
- **Every run falls short early.** The results hold a full plan of years for every run, as they do today when every run lasts.

## Requirements *(mandatory)*

### Functional Requirements

**Carrying on**

- **FR-001**: A run that falls short of its planned spending in a year MUST carry on through every later year to the end of the plan.
- **FR-002**: In each year, the run MUST spend the planned amount when it can. When it can't, it MUST spend everything it can reach that year: its income after tax (Social Security, annuities, pay) and whatever it is allowed to withdraw, after the tax on withdrawing it.
- **FR-003**: A year that can't meet its plan MUST make no Roth conversion, no 0% gain harvest and no Roth contribution. A later year that meets its plan behaves as any year does today.
- **FR-004**: No balance may fall below $0 in any year of a run that has carried on.
- **FR-005**: The rules of each year apply after a shortfall as before it: returns, the 59½ rule, required minimum distributions, the Medicare surcharge, money arriving, planned annuity purchases, pay and Social Security.
- **FR-006**: A run's results MUST hold, for every year, what was planned and what the year received, and MUST say which years fell short, so that what was actually spent can be shown for each.

**What stays the same**

- **FR-007**: A run that fell short in any year MUST count as one that didn't survive, and its failure year MUST be its first short year.
- **FR-008**: These MUST be identical to before for the same inputs and markets: every survival rate; the Spending Optimizer's, the runner's Optimize's, Optimize Social Security's and the stop-work solver's answers; the Strategy Lab's measurements; and the withdrawal order and conversion line the app picks.
- **FR-009**: The balance chart, the average ending balance, the average failure year, lifetime tax, the Medicare surcharge total and every other summary figure MUST be calculated as today: from a run's years up to and including its first short year, with the run counted as $0 from then on. One thing in them moves: today a run's first short year can still make a Roth conversion and a gain harvest, and under FR-003 it no longer does, so that one year's taxes and balances, and the run's totals that include them, can differ. Every year before it, and whether and when the run fell short, are identical.
- **FR-010**: A run's line in the per-run table MUST keep today's figures and still say it fell short in its first short year. Sorting that table MUST order runs as today.
- **FR-011**: The results summary's plain-words account of the run, the failure trace and what Gordon says MUST stay about the first short year, worded as today.
- **FR-012**: A run that lasted the plan MUST be identical to before in every figure.

**The year tables**

- **FR-013**: The year table of a run that fell short MUST list every year to the end of the plan, for every tier.
- **FR-014**: Every year that fell short, the first included, MUST have an orange background in the light and dark themes, with its text still easy to read.
- **FR-015**: Every short year's row MUST say how far short of the plan it fell, in dollars and as a share, so the colour is never the only sign. The first short year keeps today's full sentence, with what the year still received.
- **FR-016**: A Free visitor's later years MUST follow the same tax-detail preview as the rest of the table.
- **FR-016a**: Under the year table of a run that fell short, one line MUST say that the chart and the averages count the run as $0 from its first short year on, naming that year.

**The Game tab: driving on**

- **FR-017**: A trip MUST play every year of its run, to the end of the plan or to the wall.
- **FR-018**: In a short year the road MUST be rough and smoke MUST come from under the hood, and the speedometer MUST show the year's lower spend against the plan's. In a year that meets the plan the road is smooth with no smoke. The car no longer stops with its engine on fire.
- **FR-019**: A run that reaches the plan's last year having fallen short MUST end at an end sign with the year, the age, the balance left and the number of years that fell short. A run that never fell short ends at the finish sign as today.
- **FR-020**: A trip MUST end at a brick wall in the first year from which, to the end of the plan, the portfolio is at $0 and no Social Security, annuity payment, pay or money arriving comes in. The car crashes into the wall, and a sign gives the year and the age. No later year is played.
- **FR-021**: A year with nothing to spend that isn't the wall's year MUST be played as a short year at a spend of $0.
- **FR-022**: The charge gauge MUST show the run's real balance in every year, locked money included.
- **FR-023**: The market buttons MUST pick the same runs as today.
- **FR-024**: The Free preview MUST drive on past a shortfall inside its three years and end at its closing sign, or at the wall if that comes first.

**The Game tab: speed**

- **FR-025**: The speeds MUST be 0.5×, 1×, 2× and 4×, in that order on the speed button, going round to 0.5× after 4×. At 1× a year takes about two seconds, as today.
- **FR-026**: The trip MUST open at 0.5× on every page load. A speed the visitor chose stays through new results, market buttons and language switches until the page is loaded again.

**The Game tab: age**

- **FR-027**: Each mile marker MUST show, beside its year, the age the visitor reaches in that calendar year (the year less the birth year), as "2035 (63 yrs old)", in English and Spanish. The Free preview shows it too.

**The Game tab: returns signs**

- **FR-027a**: On a returns sign, a return that shows as below zero MUST be in red text, in the light and dark themes, and keep its minus sign, so the colour is never the only sign. A return that shows as zero or above keeps the sign's usual colour. The Free preview's returns signs show no figures, so nothing changes there.

**The Game tab: recharge line**

- **FR-027b**: The recharge line under the charge gauge MUST give, after each source's name, its monthly amount in that year in brackets, in whole dollars: "Recharging: Social Security ($3,500), Annuity ($2,300)". The amount is one payment's: the year's total from that source divided by the number of payments it made that year. Several annuities show as one source with their payments added together. Money arriving shows its whole amount. The amounts are before tax and in the same dollars as the year table. The Free preview shows them too.

**The Game tab: progress bar**

- **FR-028**: Under the trip there MUST be a progress bar: a line for the whole trip, from the start of the plan to the trip's ending, with a dot at the trip's current point. The dot MUST move as the trip plays.
- **FR-029**: The visitor MUST be able to move the trip to any point by dragging the dot or by clicking or tapping the line. While the dot moves, the car, the road, the markers and signs and both gauges MUST show that point.
- **FR-030**: After the visitor lets go, a trip that was playing MUST carry on from there, and a paused one stays paused. Moving back from the trip's ending MUST clear the ending and let the trip be played on.
- **FR-031**: The bar MUST work from the keyboard: left and right arrows move a year, Home goes to the start and End to the end. It MUST have a name and read out the year and age it is on.
- **FR-032**: In the Free preview the bar MUST cover only the preview's years.
- **FR-033**: For a visitor who asked for reduced motion, the bar MUST move the trip a whole year at a time with no animation, beside Previous year and Next year.
- **FR-034**: Before the first run the bar is shown empty and can't be moved.

**Everything else**

- **FR-035**: Every new text MUST be in English and Spanish and change with the language switch without a new run.
- **FR-036**: Everything new MUST follow the light and dark themes and stay usable at phone width.
- **FR-037**: Nothing about the Game tab is saved, shared or sent. Saved inputs, shared links, the hand-off and the Spending Optimizer's page stay as they are.

### Key Entities

- **Short year**: a year of a run in which spending was below the plan. It has the planned spending, the actual spending and the gap between them.
- **First short year**: a run's failure year, as today. It decides survival and every summary figure.
- **Later years**: the years after a run's first short year, to the end of the plan. Each meets its plan or is a short year.
- **The wall's year**: the first year from which the portfolio is empty and no income or money arrives, to the end of the plan. Most runs that fall short have none.
- **Trip point**: a place in a trip, from its start to its ending, which the progress bar shows and sets.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For the same inputs and markets, 100% of survival rates and failure years, and every figure of every year before a run's first short year, are identical to before. Chart points are identical. A run's first short year, and the totals that include it, differ only where that year used to convert or harvest (FR-009).
- **SC-002**: The Spending Optimizer's default result, the stop-work solver's answers and the Strategy Lab's engine check are identical to before.
- **SC-003**: 100% of runs that fell short have a year table that reaches the plan's last year.
- **SC-004**: In 100% of later years: spending is never above the plan, no balance is below $0, and the money spent, taxes and withdrawals add up as they do in every other year.
- **SC-005**: In 100% of short years, no conversion, harvest or Roth contribution is made, and nothing the run could have reached that year is left unspent.
- **SC-006**: Every short year in a year table is orange and says how far short it fell; no year that met its plan is orange.
- **SC-007**: A trip of a run that fell short plays every year of its results, and its short years are exactly the year table's orange years.
- **SC-008**: The wall appears only in runs with a year from which nothing is left and nothing comes in, and always in that year.
- **SC-009**: Moving the progress bar to any year shows, within a quarter of a second, the same marker, gauges and signs as playing to that year does.
- **SC-010**: A 38-year plan plays in about two and a half minutes at 0.5× and about 75 seconds at 1×.
- **SC-011**: Every mile marker's age equals its year less the birth year.
- **SC-011a**: On every returns sign, every figure that shows as below zero is red and no other figure is.
- **SC-011b**: Every amount on the recharge line matches that year's table: the source's total divided by its payments, as the page rounds it.
- **SC-012**: A visitor can reach and use the progress bar and the speed button with the keyboard alone.
- **SC-013**: The searches (the Spending Optimizer, Optimize, the stop-work solver) take no longer than before. A scenario run in which every run lasts takes no longer than before, and a run in which many fall short takes no longer, and sends no more, than a run of the same plan in which every run lasts.
- **SC-014**: Every new text appears in both languages.

## Assumptions

- **Money spent in a short year** is what reaches the visitor after tax that year. A Medicare surcharge due that year is paid first, as it is today.
- **"Everything it can reach"** follows today's rules for what a year may withdraw: before 59½, Brokerage and the Roth's contributions only.
- **Which years are short.** A year is short when its spending is below the plan by any amount, judged as today's first shortfall is. A year that today fails for another reason in the same rules (a planned purchase's tax that can't be paid) counts as short too.
- **Random markets.** The later years' returns are drawn apart from the rest, so every run sees the same market up to its first short year as it would have before, and the runs after it are untouched.
- **The searches stop at the first shortfall**, as today: they only need to know whether a run survived.
- **The chart's and summary's $0** after a failure stays a deliberate simplification, even where the year table now shows money in those years. The line under such a run's year table says so (FR-016a).
- **The per-run table's ending balance** for a run that fell short stays today's figure, not the balance at the end of the plan.
- **The engine's fire goes away.** Smoke and the rough road mark a short year; the wall is the only crash.
- **The end sign for a run that fell short** counts short years, not how far short in total.
- **Married households** have one birthdate, so one age on the marker.
- **The bar's scale is time**: each year takes the same length of line, a partial first or last year its share.
- **Nothing is remembered** across page loads: the speed opens at 0.5× and the trip at its start.
- **The Optimizer's page, Gordon and Model Info** gain nothing from this work.
