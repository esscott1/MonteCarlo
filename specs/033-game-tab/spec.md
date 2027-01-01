# Feature Specification: Game tab - a road trip through one run of the plan

**Issue**: #185 (https://github.com/esscott1/MonteCarlo/issues/185)

**Feature Branch**: `feature/185-game-tab`

**Created**: 2027-01-01

**Status**: Approved by the owner 2027-01-01

**Input**: The owner's confirmed summary of 2027-01-01, with the owner's answers of the same day. Where this differs from the issue's text, this spec rules.

- **Need.** The Scenario Runner's balance chart shows where the runs end up, not the journey. A visitor can't see, year by year, what they spent, what the markets did that year, or how income such as Social Security keeps the plan going.
- **What changes.** The chart tile gets two tabs: Graph (today's chart) and Game. Game plays one simulated run as an electric car driving down a road, one mile per year.
- **Who it's for.** Plus. A Free visitor gets a short preview.
- **What the results gain.** Each year's return for stocks, bonds and cash, for Plus visitors. The draws and the maths don't change.
- **A shortfall ends the trip.** The simulation stops a run in the first year its money falls short, so the car stops there with fire coming from its engine, whatever the cause. Driving on past that year, and the brick wall, belong to issue #187.

## Clarifications

### Owner's answers 2027-01-01

- Q: The simulation ends a run at its first shortfall. Does this feature carry the run on? → A: No. The car stops with fire coming out of the engine. Issue #187 covers carrying on.
- Q: What about a run that falls short while its money is locked before 59½? → A: The same: the car stops with its engine on fire. Issue #187 covers this too.
- Q: Which run does each market button play? → A: The results summary's ranking: runs ordered by how soon they fell short, then by what they ended with.
- Q: What does the charge gauge show when the balance is above the starting balance? → A: The gauge shows full, and the percent stays accurate, for example 105%.
- Q: What does a Free visitor see? → A: A short preview.
- Q: Do the life-phase signs depend on the Life Phases work (issue #167)? → A: Yes. The signs follow the phases as that work defines them.

### Session 2027-01-01

- Q: Do dated spending events get road signs? → A: Yes. Issue #167 is merged, so Mortgage paid off and Medicare starts each get a road sign.
- Q: Do the visitor's own (Other) events get a sign? → A: Yes. Every event the visitor entered gets a road sign.
- Q: Does a Free visitor see event signs? → A: No.
- Q: How does the Free preview end? → A: With a sign that says "Try Plus for full game mode".
- Q: Does the brick wall appear in this version? → A: No. It comes with issue #187.
- Q: What is the Free preview? → A: The first 3 years of the visitor's own 50th percentile run; the other four market buttons are locked and the returns signs show no figures.
- Q: Today's or future dollars? → A: Future dollars, like the chart and the year tables.
- Q: How fast is the trip? → A: About 2 seconds a year at normal speed.
- Q: Does pay from a job recharge the gauge? → A: Yes, like Social Security and annuities.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Watch one run of my plan as a road trip (Priority: P1)

A Plus visitor runs a scenario, opens the Game tab and presses Play. An electric car drives down a road. Each year it passes a mile marker showing what was spent that year. A speedometer shows the monthly spend against the desired monthly spend, and a charge gauge shows how much of the starting money is left. If the run lasts, the car arrives at the end of the plan. If the run falls short, the car stops with fire coming from its engine.

**Why this priority**: This is the feature: the journey, year by year, that the chart doesn't show.

**Independent Test**: Run a scenario, play the 50th percentile trip, and compare each mile marker, the speedometer and the charge gauge with that run's year table.

**Acceptance Scenarios**:

1. **Given** a finished run of the scenario, **When** the visitor opens the chart tile, **Then** it has two tabs, Graph and Game, with Graph showing today's chart unchanged.
2. **Given** the Game tab, **When** the visitor presses Play, **Then** the car drives the 50th percentile run from the Balances as of date, passing one mile marker per calendar year, each showing that year and the money spent in it.
3. **Given** a year of the trip, **When** the car is driving through it, **Then** the speedometer shows that year's monthly spend on a dial that marks the desired monthly spend, and both figures can be read as numbers.
4. **Given** a run that starts with 2,000,000 and holds 1,500,000 at the end of a year, **When** the car reaches that year's marker, **Then** the charge gauge is three-quarters full and reads 75%.
5. **Given** a year that ends with more than the starting balance, **When** the car reaches its marker, **Then** the gauge is full and its number is the true percent, for example 105%.
6. **Given** a year with Social Security, annuity payments, pay from a job or money arriving, **When** the car drives through it, **Then** the gauge shows it recharging and names each source.
7. **Given** a run that lasts the whole plan, **When** the car passes the last marker, **Then** it arrives at a finish sign showing the year, the visitor's age and the balance left.
8. **Given** a run that falls short, **When** the car enters that year, **Then** the road turns rough and smoke comes from under the hood; the car then stops with fire coming from its engine, and a sign says the year, the age, and how far short of the desired spending that year fell.
9. **Given** a trip in progress, **When** the visitor presses Pause, Play or Replay, **Then** the trip stops where it is, carries on, or starts again from the beginning.
10. **Given** no run yet, **When** the visitor opens the Game tab, **Then** the car is parked and a line says to run the scenario first.

---

### User Story 2 - Compare good and bad markets (Priority: P1)

Across the top of the Game tab are five market buttons: Worst case, 10th percentile, 50th percentile, 90th percentile and Best case. The visitor picks one and watches that run's trip.

**Why this priority**: One run alone says little. Seeing a weak market beside a typical one is what shows the plan's risk.

**Independent Test**: Run a scenario, pick each button, and check that the run played is the one at that place in the results summary's ranking.

**Acceptance Scenarios**:

1. **Given** finished results, **When** the visitor picks a market button, **Then** the trip starts again from the beginning with that run, and the button shows as chosen.
2. **Given** the runs ranked by how soon they fell short, then by what they ended with, **When** the visitor picks 50th percentile or 10th percentile, **Then** the run played is the one the results summary describes as a typical market or the weakest 10%.
3. **Given** the same ranking, **When** the visitor picks Worst case or Best case, **Then** the run played is the first or the last in it.
4. **Given** results where every run lasts, **When** the visitor picks Worst case, **Then** the trip is the lasting run with the lowest ending balance.
5. **Given** new results, **When** the visitor opens the Game tab, **Then** it is back on the 50th percentile, parked at the start.

---

### User Story 3 - See what the markets did each year (Priority: P2)

After each mile marker comes a road sign with that year's return for stocks, bonds and cash.

**Why this priority**: It explains why the charge rose or fell that year. It needs the three returns in the run results, which they don't carry today.

**Independent Test**: For a repeatable run, compare each sign with the three returns in the results, and check that they blend, by the allocation, to the year's return in the year table.

**Acceptance Scenarios**:

1. **Given** a Plus visitor's results, **When** the car passes a mile marker, **Then** the next sign shows that year's stock, bond and cash returns as percents, a loss shown as a minus.
2. **Given** any year of a Plus visitor's results, **When** the three returns are weighted by the allocation, **Then** they give that year's return as the year table shows it.
3. **Given** the same inputs and the same markets, **When** the scenario is run before and after this feature, **Then** every figure the results already had is identical.
4. **Given** a Free visitor, **When** they run a scenario, **Then** the results they receive hold no per-class returns, for any year.

---

### User Story 4 - See where I am in life (Priority: P2)

Along the road, a sign marks the start of each life phase (Working years, Go-go years, Slow-go years, Later-life care) as the Life Phases tab defines them. Every event the visitor has entered on that tab (a mortgage paid off, Medicare starting, or one of their own) gets a sign too.

**Why this priority**: It places the money in the visitor's life. It uses the phases and events of the Life Phases work (issue #167, merged).

**Independent Test**: Set a birthdate, a job, the phase ages, an event of each kind, play a trip, and check each sign appears at the year its phase or event starts on the Life Phases tab.

**Acceptance Scenarios**:

1. **Given** phases starting in 2032, 2045 and 2055 on the Life Phases tab, **When** the car reaches each of those years, **Then** it passes a sign with that phase's name.
2. **Given** a phase already under way on the Balances as of date, **When** the trip starts, **Then** its sign stands at the start of the road.
3. **Given** a phase that doesn't occur in the plan, or in the years the run lasted, **When** the trip plays, **Then** it has no sign.
4. **Given** a visitor who changes a phase age and runs again, **When** the trip plays, **Then** the signs follow the new ages.
5. **Given** a Mortgage paid off event dated 5/1/2036, **When** the car drives through 2036, **Then** it passes a Mortgage paid off sign, and the speedometer's desired spend is lower from then on, as the plan has it.
6. **Given** a Medicare starts event, **When** the car drives through the year of the visitor's 65th birthday, **Then** it passes a Medicare starts sign.
7. **Given** an Other event named "New roof loan ends" dated 3/1/2040, **When** the car drives through 2040, **Then** it passes a sign with that name.
8. **Given** a run that falls short before an event's date, **When** the trip plays, **Then** that event has no sign.
9. **Given** no events, **When** the trip plays, **Then** only the phase signs show.

---

### User Story 5 - A Free visitor previews the trip (Priority: P3)

A Free visitor opens the Game tab and watches the first three years of their own 50th percentile run. Then the car pulls over at a sign that says "Try Plus for full game mode".

**Why this priority**: It shows what Plus adds, on the visitor's own numbers, without giving the feature away.

**Independent Test**: As a Free visitor, run a scenario and play the Game tab; then enter a Plus code in another tab and check the Game tab unlocks in place.

**Acceptance Scenarios**:

1. **Given** a Free visitor with results, **When** they press Play, **Then** the car drives the first three years of the 50th percentile run, with mile markers, phase signs, speedometer and charge gauge, then pulls over at a sign that says "Try Plus for full game mode", with the Plus badge.
2. **Given** a Free visitor, **When** they look at the market buttons and the returns signs, **Then** the other four buttons are locked with the Plus badge, and the returns signs show no figures.
3. **Given** a Free visitor's run that falls short within those three years, **When** the trip plays, **Then** the car stops with its engine on fire, as for Plus.
4. **Given** a Free visitor watching the preview, **When** a Plus code is entered in another tab, **Then** the Game tab unlocks without a reload; the returns signs appear after the next run.
5. **Given** a site with no paid tier on offer, **When** a visitor plays the preview, **Then** the car pulls over after the third year with no Plus sign, badge or offer.

### Edge Cases

- **A partial first or last year.** A plan that doesn't start on January 1 has a short first and last year. Each still gets a marker with what was spent in it, and the speedometer's monthly figures use the months that year covers.
- **A shortfall in the first year.** The car stops before the first mile marker.
- **Money locked before 59½.** A run can fall short while most of its money is out of reach. The car stops with its engine on fire, and the charge gauge still shows the balance, so the sign says the money couldn't be reached yet.
- **The portfolio at $0 with income still arriving.** The car stops the same way in this version. The sign says what Social Security and any annuity still pay that year, as the year table does.
- **A phase and an event in the same year**, or several events. Each gets its own sign, in date order.
- **A long event name** is shortened on the sign, with the whole name available as text.
- **A class with 0% allocation** is left off the returns signs.
- **A charge far above the start** (a 90th percentile run can end at several times the starting balance): the gauge stays full and the number carries on, for example 412%.
- **A starting balance of $0.** The gauge shows the balance in dollars, with no percent.
- **A desired spend of $0 in a year** (changes can take it there): the speedometer shows $0 against $0 and the road stays smooth.
- **Few runs.** With a handful of iterations several buttons can land on the same run. Each still plays it.
- **A new run, Optimize, a hand-off or a shared link** replaces the results. The trip in progress stops and the tab resets to the 50th percentile.
- **A run that fails validation or the request** keeps the last trip, as the chart keeps its last drawing.
- **A language switch or light/dark switch during a trip.** The trip keeps its place and every sign changes language.
- **Hide chart** hides the tile with both tabs and stops a trip in progress. Show chart brings back the tab that was showing.
- **A narrow window.** The Game tab stays usable at phone width: the gauges and buttons stay in view and no text is cut off.
- **A visitor who asks their device to reduce motion** gets no driving animation: the trip moves a year at a time with Next and Back.
- **A screen reader.** The market buttons and the trip's controls work from the keyboard, and each year's marker, returns and gauges are available as text.
- **A visitor loses Plus during a trip.** The tab falls back to the preview.

## Requirements *(mandatory)*

### Functional Requirements

**The tile**

- **FR-001**: The Scenario Runner's chart tile MUST have two tabs, Graph and Game. Graph MUST show today's chart, legend and note unchanged. Graph is the tab showing on every page load.
- **FR-002**: Hide chart and Show chart MUST keep working on the whole tile, and the inputs tile's layouts MUST stay as they are.
- **FR-003**: The Spending Optimizer's page MUST NOT change.

**The trip**

- **FR-004**: The Game tab MUST play one run from the results on screen as a car driving along a road, from the Balances as of date to the run's last year, with one mile marker per calendar year.
- **FR-005**: Each mile marker MUST show its calendar year and the money actually spent in that year, in the same dollars as the year table.
- **FR-006**: The visitor MUST be able to play, pause and replay the trip. At normal speed a year MUST take about two seconds, and the visitor MUST be able to choose a faster speed. A trip MUST NOT start by itself.
- **FR-007**: A run that lasts the plan MUST end at a finish sign with the year, the visitor's age and the ending balance.
- **FR-008**: A run that falls short MUST end in that year: the road turns rough and smoke comes from under the hood as the car enters it, then the car stops with fire coming from its engine. A sign MUST give the year, the age, and how far short of the desired spending the year fell, in dollars and as a share, with what Social Security, any annuity and any pay still provide that year. This is the same for every cause of a shortfall. The trip MUST NOT show a brick wall or any year after the shortfall.
- **FR-009**: Before the first run, the Game tab MUST show the parked car and a line asking the visitor to run the scenario.

**The market buttons**

- **FR-010**: The Game tab MUST offer five market buttons in this order: Worst case, 10th percentile, 50th percentile, 90th percentile, Best case. One is always chosen; the 50th percentile is chosen after every new result.
- **FR-011**: The buttons MUST pick their runs from the ranking the results summary uses: runs ordered by how soon they fell short, then by what they ended with. Worst case is the first run in that order, Best case the last, and each percentile the run at that share of the way through, found exactly as the summary finds its typical market and its weakest 10%.
- **FR-012**: Picking a button MUST restart the trip from the beginning with that run.

**The gauges**

- **FR-013**: A charge gauge in the bottom-left corner MUST show the total balance of the three accounts as a share of the starting balance. It is full at 100% and above, and its number MUST always be the true percent.
- **FR-014**: In a year with Social Security, annuity payments, pay from a job or money arriving, the gauge MUST show that it is recharging and name each source.
- **FR-015**: A speedometer in the bottom-right corner MUST show the year's monthly spend against the desired monthly spend for that year, both also as numbers. The desired monthly spend is the plan's own figure for that year, with inflation and any spending changes.

**Signs**

- **FR-016**: After each mile marker, a road sign MUST show that year's return for each asset class the visitor holds: stocks, bonds and cash.
- **FR-017**: A road sign MUST mark the start of each life phase, named and dated as the Life Phases tab shows them. A phase under way at the start has its sign at the start of the road.
- **FR-017a**: A road sign MUST mark every event the run's plan holds (Mortgage paid off, Medicare starts and each Other event), in the year of the event's date, with the event's name; an Other event's name is the one the visitor gave it. A phase or event dated after the run's last year has no sign. The preview for a visitor without the feature shows no event signs.

**Run results**

- **FR-018**: Each year of a run's results MUST carry the year's return for stocks, bonds and cash. Weighted by the allocation, they MUST give the year's return already reported.
- **FR-019**: Keeping those figures MUST NOT change any draw or any other figure: for the same inputs and markets, every result is identical to before. That covers repeatable engine runs, the Spending Optimizer's default result and the Strategy Lab's measurements.
- **FR-020**: Research runs that use a single return instead of an asset mix (the Strategy Lab) report no per-class returns.

**Access**

- **FR-021**: The Game tab and the per-class returns MUST be one new paid feature, which Plus and Pro have. Every check asks about the feature, never the tier.
- **FR-022**: The server MUST leave the per-class returns out of the results for a visitor without the feature, for every year.
- **FR-023**: A visitor without the feature MUST get the preview: the first three years of their own 50th percentile run, with mile markers, phase signs, both gauges and any shortfall, then the car pulls over at a sign that says "Try Plus for full game mode", with the Plus badge and its offer. The other four market buttons are locked with the badge, and the returns signs show no figures. With no paid tier on offer, the car pulls over with no sign, badge or offer.
- **FR-024**: A tier change in another tab MUST lock or unlock the Game tab in place, as it does the page's other paid features.

**Everything else**

- **FR-025**: Every new text MUST be in English and Spanish, and MUST change with the language switch without starting a new run.
- **FR-026**: The Game tab MUST follow the light and dark themes.
- **FR-027**: The trip's controls and market buttons MUST work from the keyboard, each year's figures MUST be available as text, and a visitor who asks for reduced motion MUST get a year-by-year view without the driving animation.
- **FR-028**: Nothing about the Game tab is saved, shared or sent: saved inputs, shared links, the hand-off and Gordon stay as they are.

### Key Entities

- **Trip**: one run from the results, played from the Balances as of date to its last year. It ends at the finish sign or at the shortfall.
- **Market button**: a named place in the ranking of the runs (first, 10%, 50%, 90%, last), and so one run.
- **Mile marker**: a calendar year of the trip with the money spent in it.
- **Returns sign**: a year's stock, bond and cash returns.
- **Phase sign**: the start of a life phase, as the Life Phases tab defines it.
- **Event sign**: an event from the Life Phases tab, of any kind, in the year of its date.
- **Charge**: the total balance as a share of the starting balance.
- **Per-class returns**: three new figures in each year of a run's results, for visitors with the feature.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For every year of every trip, the mile marker, the speedometer's two figures, the charge and the returns sign match that run's results exactly as the page rounds them.
- **SC-002**: For the same inputs and markets, 100% of the figures the results held before this feature are identical after it.
- **SC-003**: In 100% of years, the three returns weighted by the allocation equal the year's reported return to within rounding.
- **SC-004**: Each market button plays the run at its place in the results summary's ranking, in 100% of checks; the 50th and 10th percentile trips end as the summary's two market sentences say.
- **SC-005**: A Free visitor's results hold no per-class return in any year, and their trip never shows a year past the third.
- **SC-006**: A trip starts within one second of pressing Play or picking a market button, and a 38-year plan plays in about 75 seconds at normal speed.
- **SC-007**: Running a scenario takes no more than 5% longer than before (measured at 7% for a Plus visitor, which the owner accepted on 2027-01-01; a Free visitor's run is unchanged). A Plus visitor's results, as sent, are no more than 20% larger (three more figures in every year of every run); a Free visitor's are the same size as before.
- **SC-008**: Every new text appears in both languages, and none is left in the other language after switching.
- **SC-009**: A visitor can reach every control, and read every year's figures, with the keyboard alone.

## Assumptions

- **Dollars.** The Game tab's amounts are future (inflated) dollars, like the balance chart and the year tables, so they can be compared. The desired spend on the speedometer therefore rises each year.
- **Money spent.** A year's money spent is what the year table reports as spent: the planned spending, or less in the year of a shortfall. A Medicare surcharge isn't part of it.
- **A Free visitor has no event signs.** Events are a Plus input, so a Free visitor's plan holds none.
- **An Other event without a name** gets a sign with the kind's own label.
- **The preview is three years**, the length of the Free preview of the year table's tax detail.
- **The returns show only in the Game tab.** The year tables get no new column.
- **Nothing is remembered.** The tab showing, the market chosen and the speed all start over on each page load.
- **One pull request or several** is for the plan to decide. The per-class returns (story 3) can ship before the Game tab, and the Game tab's other stories don't need them.
- **The mockup** linked in the issue is a guide to the look, not a specification. Where it differs from this spec, this spec rules.
