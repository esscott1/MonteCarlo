# Feature Specification: Play the game, a first-person drive through your plan

**Issue**: #190 (https://github.com/esscott1/MonteCarlo/issues/190)

**Feature Branch**: `feature/190-play-the-game`

**Created**: 2027-01-01

**Status**: Approved by the owner 2027-01-01

**Input**: The owner's confirmed summary of 2027-01-01, with the owner's answers of the same day. Where this differs from the issue's text, this spec rules.

- **Need.** The planner explains a plan through tables and charts. Many people would understand their plan faster by driving it: seeing each year arrive and making the decisions themselves. The splash page has no way into that.
- **What's new.** A third tile on the splash page, "Play the game", opens a game with two steps: set up the plan (upload a saved inputs file, or walk into the bank e-Virtuant and answer the advisor Thomas's questions), then drive it, looking out through the windshield as the years come toward the player.
- **Playable decisions.** While driving, the player can change the monthly spend, stop working (and go back to work), choose when to claim Social Security, and pull into an annuity station to buy an annuity.
- **Who it's for.** Plus and Pro. A Free visitor gets a preview.
- **Mockups.** Five pictures with their markup and a README are in this folder's [mockups/](mockups/). Every number, question and sample answer in them is a placeholder; this spec rules where they differ.
- **Out of scope.** Gordon, which will be rewritten separately. The Scenario runner's Game tab (the side-on view of the same trip) stays as it is.

## Clarifications

### Owner's answers 2027-01-01

- Q: What does this spec cover? → A: The whole issue, in phases: its stories are ordered so that each phase ships as its own pull request, the tile, the set-up and the watch-only drive first, then the decisions.
- Q: When the player makes a decision while driving, what happens to the trip? → A: It carries on from that year. The years already driven stay as they were, and the same market (the same yearly returns) carries on with the new choice, so the player sees what the decision alone changed.
- Q: What does a Free visitor get from the tile? → A: A preview like the Game tab's: they can set up a plan (upload or Thomas) and drive the 50th percentile market's first 3 years, with blank returns signs, ending at a signpost to unlock Plus.
- Q: How much does Thomas ask? → A: The essentials first. Then he asks the player to verify the defaults the Scenario runner would otherwise use, before the game is played: for example, the default of $1,000,000 arriving after 10 years might not apply to this player.

### Session 2027-01-01

- Q: Should the drive stop and wait for the player at each off-ramp, Social Security turn and annuity station? → A: No. The sign comes toward the player with a button on the dashboard for that year; if they do nothing the car drives past and the plan carries on as set up. Only pulling into the annuity station pauses the trip.
- Q: After a decision, can the player move the progress bar back and decide differently? → A: No. Moving back only re-watches the years as driven; "Start over" drives the plan again without the decisions.
- Q: After a trip with decisions, which plan does saving or opening in the Scenario runner give? → A: The plan as driven: the decisions are written into the plan where the planner can hold them (a new last day of work, a new Social Security start, an annuity as a planned purchase on its date, a spend change as a Life Phases event). Going back to work can't be held, and the game says so.
- Q: What does going back to work look like? → A: The same job at the same pay, rising with inflation: an on-ramp each year until age 70, until the player takes the off-ramp again.

## User Scenarios & Testing *(mandatory)*

The stories are in delivery order. Stories 1 and 2 are the first phase, story 3 the second, stories 4 to 7 the playable decisions.

### User Story 1 - Drive a saved plan, looking out through the windshield (Priority: P1)

A Plus visitor on the splash page sees a third tile, "Play the game". They choose it, arrive outside the bank e-Virtuant, and upload the inputs file they saved from the Scenario runner. The game goes straight to the road. Through the windshield the road comes toward them: a sign for each life phase, a mile marker each year with what was actually spent, and after it a sign with that year's stock, bond and cash returns. A rear-view mirror shows the year just passed. On the dashboard, a charge gauge shows the balance of funds and a speedometer the monthly spend against the desired amount. They can choose the market conditions: worst case, 10th, 50th or 90th percentile, or best case.

**Why this priority**: This is the heart of the request: the plan as a drive, seen from the driver's seat. With only this story, a visitor who already has a plan can play it.

**Independent Test**: As a Plus visitor, choose the tile, upload a saved inputs file, and watch the trip to its end in each of the five markets: every year has its mile marker and returns sign, the mirror shows the year before, and the gauges follow the plan's balance and spending.

**Acceptance Scenarios**:

1. **Given** the splash page, **When** it opens, **Then** a third tile, "Play the game", stands beside Scenario runner and Spending Optimizer, with the Plus badge while the visitor doesn't have the game, linking to where Plus is unlocked.
2. **Given** a Plus visitor outside the bank, **When** they upload an inputs file saved from the Scenario runner, **Then** the game goes straight to the road with that plan, without asking anything.
3. **Given** a trip in progress, **When** a year arrives, **Then** its mile marker shows the year, the age reached in it and the money actually spent that year, and after it a sign shows that year's stock, bond and cash returns (a class with no allocation left out, a return below zero in red).
4. **Given** a trip past its first year, **When** the player looks at the rear-view mirror, **Then** it shows the year just passed: its age and what was spent.
5. **Given** a year in which the spending available is below the desired amount, **When** it is driven, **Then** the road is rough, smoke comes from under the hood, a line above the windshield says how far short the month is, and the speedometer shows the spend below the desired amount.
6. **Given** a market in which the portfolio reaches $0 and no income or money arrives again, **When** the trip reaches that point, **Then** the car hits a brick wall and the trip ends there; while any income (such as Social Security) still comes in, the car drives on, on a rough road.
7. **Given** a trip, **When** the player reads the dashboard, **Then** the charge gauge shows the balance as a share of the starting total and in dollars, naming what is recharging it that year (job pay, Social Security, annuity income, money arriving) with its amount, and the speedometer shows the monthly spend against the desired amount.
8. **Given** a trip, **When** the player chooses another of the five market conditions, **Then** the trip starts again from the first year in that market; the 50th percentile is the one first shown.
9. **Given** a run that lasts to the end of the plan, **When** the trip ends, **Then** a finish sign gives the year, the age and the balance left, and offers to drive again, choose another market, save the plan as an inputs file, or open it in the Scenario runner (after decisions, the plan as driven: FR-038).
10. **Given** a trip, **When** the player uses the controls, **Then** they can play, pause, change the speed, and move back and forward through the years already driven with a progress bar, as on the Game tab.

---

### User Story 2 - A Free visitor previews the game (Priority: P2)

A Free visitor chooses the tile. They can set up a plan (by upload, or with Thomas once story 3 is built) and drive the first 3 years of the 50th percentile market. The returns signs are blank, the other four markets are locked with the Plus badge, and the trip ends at a signpost inviting them to unlock Plus. Entering a code unlocks the game where they are, with the plan they set up.

**Why this priority**: The tile is on the splash page for everyone, so what a Free visitor meets there ships with the first phase.

**Independent Test**: As a Free visitor, choose the tile, upload a saved inputs file, and drive: the trip covers 3 years of the 50th percentile market and ends at the Plus signpost; enter a code in another tab and the full game is there without setting the plan up again.

**Acceptance Scenarios**:

1. **Given** a Free visitor, **When** they choose the tile, **Then** they reach the game's set-up like a Plus visitor, with a line saying this is a preview.
2. **Given** a Free visitor's trip, **When** it plays, **Then** it is the 50th percentile market's first 3 years, with blank returns signs, no signs for the player's own events, the other four markets locked with the Plus badge, and no playable decisions.
3. **Given** a Free visitor's trip, **When** it reaches the end of the third year, **Then** it ends at a signpost linking to where Plus is unlocked (or at the wall, if the wall stands within those years).
4. **Given** a Free visitor at the signpost, **When** they enter a valid code, **Then** the game unlocks in place with the same plan.
5. **Given** a Free visitor's uploaded file holds inputs their tier can't change, **When** it loads, **Then** those inputs keep their Free values and the game says which, as the Scenario runner does.
6. **Given** the site offers no paid tier, **When** a visitor chooses the tile, **Then** they get the preview with no badge and no signpost link.

---

### User Story 3 - Set up the plan with Thomas at e-Virtuant (Priority: P3)

A visitor without a saved file chooses "Go inside". They walk from the car into the bank and sit across a desk from Thomas, the financial advisor. Thomas asks the essential questions one at a time, each answer filling in an input of the Scenario runner's tabs (Demographics, Asset Classes, Your Money, Other Income, Employment, Life Phases, Annuity). Then he goes through the defaults the plan would otherwise use and asks the player to confirm or change each one: for example, "$1,000,000 arriving after 10 years" may not apply. Only then does he send the player to the road with the plan they built.

**Why this priority**: The upload already lets a returning visitor play. Thomas opens the game to someone who has never used the planner, which is who the game is for.

**Independent Test**: Choose "Go inside", answer every question, correct a default (no money arriving), and drive; then save the plan from the game and open the file in the Scenario runner: every answer is there, and the money arriving is gone.

**Acceptance Scenarios**:

1. **Given** the player outside the bank, **When** they choose "Go inside", **Then** they see themselves walk in and sit across from Thomas, under the e-Virtuant sign, and Thomas greets them and asks the first question.
2. **Given** a question, **When** the player answers, **Then** the answer is checked by the Scenario runner's own rules for that input; a wrong answer is explained in Thomas's words and asked again, and a right one moves on.
3. **Given** the interview, **When** it proceeds, **Then** the player sees which tab the question belongs to, which input it fills, how many questions remain, and can go back to change an earlier answer.
4. **Given** the essentials are answered, **When** Thomas moves on, **Then** he names each default the plan would otherwise use that the player wasn't asked about and that changes the plan (at the least: the money arriving, the asset mix and its returns, Roth conversions, the age the plan runs to, the standard deduction, the life-phase ages, and that there are no spending events and no annuity), and the player confirms or changes each before driving.
5. **Given** a default the player's tier can't change, **When** Thomas reaches it, **Then** he says what it is set to and that Plus can change it, and doesn't ask.
6. **Given** the last default is settled, **When** Thomas finishes, **Then** he sums up the plan in a few lines, and the player can drive it, go back, or save it as an inputs file.
7. **Given** the player is with Thomas, **When** they choose to upload a saved inputs file instead, **Then** the file replaces the answers so far and the game goes to the road.
8. **Given** a file saved from the Spending Optimizer, **When** it is uploaded, **Then** Thomas asks only what the drive needs and that file doesn't hold (the monthly spend and the Social Security start), with the rest taken from the file.
9. **Given** a file that isn't an inputs file, is damaged or is from a newer version, **When** it is uploaded, **Then** the game says so in the words the Scenario runner uses and stays where it was.

---

### User Story 4 - Change the monthly spend on the road (Priority: P4)

While driving, a Plus player presses − or + under the speedometer to spend less or more each month. The change takes hold from the next year, the years already driven stay as they were, and the same market carries on, so the gauge, the road and the ending show what that choice changed.

**Why this priority**: The simplest decision, and the one that teaches the most: how spending a little less early changes the end of the road.

**Independent Test**: Drive the 10th percentile market of a plan that falls short; drive it again lowering the spend early on, and see the rough road start later or not at all, with every year before the change identical.

**Acceptance Scenarios**:

1. **Given** a Plus player's trip, **When** they press − or +, **Then** the desired monthly spend (in today's dollars) falls or rises by a fixed step, never below $0, and the dashboard shows the new desired amount at once.
2. **Given** a change made during a year, **When** the next year arrives, **Then** it and every later year are worked out with the new spend in the same market, and the years already driven are unchanged.
3. **Given** a decision was made, **When** the trip ends, **Then** the ending lists each decision with its year, and says how the trip ended against how it would have ended with the plan as set up (the balance left, or the years that fell short).
4. **Given** a trip with decisions, **When** the player moves back along the progress bar, **Then** they re-watch the years as driven; the decisions stay, and "Start over" is the way to drive the plan again without them.

---

### User Story 5 - Take the retirement off-ramp, and go back to work (Priority: P5)

A Plus player whose plan has a job sees an off-ramp sign each year they are still working. Taking it ends the job at the end of that year, earlier than planned; not taking it at the planned last day means working on. After retiring, an on-ramp lets them go back to work at the same pay for as long as they choose.

**Why this priority**: "When can I stop working?" is the question most players bring. It builds on the carry-on mechanics of story 4.

**Independent Test**: Set up a plan with a job ending in 5 years; take the off-ramp in year 2 and see the pay stop recharging the gauge from year 3; on another trip, stay on past year 5 and see pay continue.

**Acceptance Scenarios**:

1. **Given** a plan with a job, **When** a working year arrives, **Then** an off-ramp sign offers retirement, with a button for that year, and says when the plan has the player retiring; the car drives past if the player does nothing.
2. **Given** the player takes the off-ramp, **When** the next year arrives, **Then** the job's pay has stopped, the Working phase has ended, and the trip carries on in the same market.
3. **Given** the plan's last day of work is coming, **When** the player chooses "Keep working" on its sign, **Then** the pay continues year by year until they take the off-ramp; if they do nothing, the job ends as planned.
4. **Given** a player who has stopped working, **When** a later year arrives before age 70, **Then** an on-ramp offers going back to the same job at the same pay (risen with inflation), and taking it brings the pay back from the next year, until they take the off-ramp again.
5. **Given** a plan with no job, **When** it is driven, **Then** no off-ramp or on-ramp appears.

---

### User Story 6 - Choose when to take the Social Security turn (Priority: P6)

From the year the player turns 62 until they claim, a Plus player sees the Social Security turn ahead. Its sign says what the benefit would be if they turn now and what waiting a year would add. They take the turn when they choose; at 70 it is taken for them. The plan's own start date is marked as the planned turn.

**Why this priority**: The claiming age is the decision people find hardest to picture. It needs the same mechanics as stories 4 and 5.

**Independent Test**: Drive the same market three times, turning at 62, 67 and 70, and compare the recharge amounts and the endings.

**Acceptance Scenarios**:

1. **Given** a player aged 62 to 69 who hasn't claimed, **When** a year arrives, **Then** a sign shows the monthly benefit for claiming now and for waiting a year, both worked out from the plan's own claim by Social Security's rules for early and late claiming.
2. **Given** the player takes the turn, **When** the next year arrives, **Then** Social Security recharges the gauge at the amount the sign gave, and the turn isn't offered again.
3. **Given** the player hasn't claimed by 70, **When** that year arrives, **Then** the turn is taken for them.
4. **Given** the player is still working and under 67, **When** the turn is shown, **Then** the sign warns that claiming while working can reduce the benefit, which the planner doesn't work out.
5. **Given** the plan's claim date is before the plan starts or in its first year, **When** the trip starts, **Then** Social Security is already being paid and no turn is offered.

---

### User Story 7 - Pull into an annuity station (Priority: P7)

A Plus player sees an annuity station at the next exit. Pulling in pauses the trip, like stopping for fuel: the attendant shows what a monthly income would cost at today's rate for the player's age that year, the player chooses how much to buy and which money pays, and drives on with that income recharging the gauge every year after.

**Why this priority**: The richest decision and the one with the most rules (rates, ages, which money), so it comes last.

**Independent Test**: Drive the 10th percentile market of a plan that hits the wall; drive it again buying an annuity at 70 and see the wall replaced by a rough road with income still arriving.

**Acceptance Scenarios**:

1. **Given** a Plus player aged 55 to 80 (the ages the planner's own annuity purchases are priced for), holding fewer than three, **When** a year arrives, **Then** an annuity station sign shows at the next exit.
2. **Given** the player pulls in, **When** the station opens, **Then** the trip pauses and the station shows the monthly income per amount invested at the player's age that year, says the rate is today's, and lets the player choose the amount and whether Tax Deferred or after-tax money pays, within what those balances hold.
3. **Given** the player buys, **When** they drive on, **Then** the price leaves the balance, the income starts, it is named in the recharge line from then on, and the purchase is listed among the decisions.
4. **Given** the player pulls in and buys nothing, **When** they leave, **Then** the trip carries on unchanged.
5. **Given** the plan already holds planned annuities, **When** the trip reaches their dates, **Then** they are bought as planned, and count toward the three.

---

### Edge Cases

- The saved file was made by an older version of the planner: it opens as the Scenario runner opens it, with the same note about what it doesn't hold.
- The player's browser asks for reduced motion: nothing moves; the player steps a year at a time with Previous year and Next year, and a status line says what each year holds. Every decision can be made in step mode.
- The window is narrow (a phone): the windshield, mirror and dashboard stay readable, and the set-up scenes fit without scrolling sideways.
- The player switches language or light and dark during the set-up or the drive: the scene and Thomas's words change, the answers, the year reached and the decisions stay.
- The player leaves the game and comes back in the same tab: the plan they set up is still there. Nothing is kept after the tab is closed unless they saved a file.
- Working out the markets fails or the connection drops: the game says so, keeps the plan, and offers to try again.
- A decision would be impossible that year (an annuity costing more than the balance, a spend below $0): the control doesn't allow it and says why.
- A year falls short, then recovers (money arrives, or money locked before 59½ opens up): the road is rough, then smooth again, as on the Game tab.
- The player changes market conditions after making decisions: the game warns that the trip will start again without them, and asks first.
- A plan whose job has already ended, whose Social Security has already started, or whose player is past the ages annuities are priced for simply shows no sign for that decision.
- A Free visitor answers Thomas with values only Plus can use: those questions aren't asked (story 3, scenario 5), so it can't happen.

## Requirements *(mandatory)*

### Functional Requirements

**The tile and the page**

- **FR-001**: The splash page MUST show a third tile, "Play the game", beside Scenario runner and Spending Optimizer, with a short description and, for a visitor without the game, the Plus badge with its link to unlock Plus.
- **FR-002**: The tile MUST open the game on its own page, titled "Play the game", with a way back to the splash page, the language and light/dark controls, and a line saying which of the two steps the player is on.
- **FR-003**: The game MUST be part of the existing game feature of Plus and Pro: whoever has the Game tab has the whole game. No new price or tier is added.
- **FR-004**: Everything the game shows MUST be in English and Spanish, and follow the light or dark choice.

**Setting up the plan**

- **FR-005**: The set-up MUST open on the player parked outside a bank named "e-Virtuant", with two choices: upload a saved inputs file, or go inside.
- **FR-006**: The game MUST accept the inputs files the Scenario runner and the Spending Optimizer save, in every version those pages still open, and refuse any other file whole, with the Scenario runner's messages.
- **FR-007**: An uploaded Scenario runner file MUST take the player straight to the road. An uploaded Spending Optimizer file MUST be completed by Thomas asking only for the monthly spend and the Social Security start.
- **FR-008**: Inside the bank, Thomas, a financial advisor, MUST ask the essential questions one at a time: at the least the birthdate, the date the plan starts, the filing status, the three balances, the job (pay and last day of work, or none), Social Security (amount and start), and the monthly spend.
- **FR-009**: After the essentials, Thomas MUST present each remaining default that changes the plan and that the player's tier can change, and the player MUST confirm or change each before driving. The money arriving MUST be among them.
- **FR-010**: Each answer MUST be held to the same rules as the Scenario runner's input it fills, so that a plan built with Thomas is one the Scenario runner would accept unchanged.
- **FR-011**: The player MUST be able to see which tab and input a question fills, how far through they are, go back to an earlier answer, and leave for the upload at any point.
- **FR-012**: Before the drive, Thomas MUST sum up the plan, and the player MUST be able to save it as an inputs file the Scenario runner opens.
- **FR-013**: A visitor's tier MUST limit the plan as it does on the Scenario runner: inputs their tier can't change keep their Free values, whether they come from a file or from Thomas.

**The drive**

- **FR-014**: The drive MUST be seen from the driver's seat: a windshield with the road coming toward the player, a rear-view mirror above, and a dashboard below.
- **FR-015**: The trip MUST be one simulated market of the player's plan, chosen by the five market conditions (worst case, 10th, 50th and 90th percentile, best case), ranked as the Scenario runner's results and Game tab rank them, opening on the 50th.
- **FR-016**: Each year MUST bring a mile marker (the year, the age reached in it, the money actually spent) and then a returns sign (stocks, bonds, cash; no sign line for a class with no allocation; a return below zero in red).
- **FR-017**: Each life phase that occurs in the plan, and each spending event the player entered, MUST have a road sign when it starts, and the sign for the next phase MUST be visible ahead with how many years away it is.
- **FR-018**: The rear-view mirror MUST show the year just passed, its age and what was spent, and nothing in the first year.
- **FR-019**: The dashboard MUST hold a charge gauge (the balance in dollars and as a share of the starting total, full at 100% or more, with what is recharging it that year and each source's amount) and a speedometer (the monthly spend against the desired amount, and how far short when it is).
- **FR-020**: A year whose spending available is below the desired amount MUST show a rough road, smoke from under the hood and a line saying how far short the month is; a year that meets the plan again MUST be smooth.
- **FR-021**: The car MUST hit a brick wall only from the first year after which the portfolio is at $0 and no income or money arrives again; otherwise the trip MUST run to the plan's last year.
- **FR-022**: The trip MUST end with a sign giving the year, the age, the balance left and how many years fell short, and offer: drive again, another market, save the plan, open it in the Scenario runner.
- **FR-023**: The player MUST be able to play, pause, change speed and move through the years already driven. With reduced motion there MUST be no movement, and the player steps by year with a status line read out by screen readers.
- **FR-024**: Every control MUST be usable by keyboard, and every sign's content MUST be available as text.
- **FR-025**: Dollars on the road MUST be the dollars of their year (future dollars), as on the Game tab; the desired monthly spend on the dashboard MUST say which dollars it is in.

**The Free preview**

- **FR-026**: A visitor without the game MUST get the set-up in full (within FR-013) and a drive limited to the 50th percentile market's first 3 years, with blank returns signs, no signs for their own events, the other markets locked with the badge, no playable decisions, ending at a signpost to unlock Plus.
- **FR-027**: Unlocking Plus MUST open the full game in place, with the plan kept. While the site offers no paid tier, the preview MUST show no badge and no offer.
- **FR-028**: What a Free visitor's browser receives MUST hold no more than the preview shows: no returns by class, and no years beyond what a Free visitor receives today.

**Playable decisions (Plus and Pro)**

- **FR-029**: A decision MUST take hold from the next year. The years already driven MUST stay exactly as they were, and the same market's returns MUST carry on for the remaining years, so that the only difference from the plan as set up is the decision.
- **FR-030**: A trip driven with no decisions MUST be, year for year and dollar for dollar, the run the Scenario runner would show for that plan in that market.
- **FR-031**: The player MUST be able to lower or raise the desired monthly spend by a fixed step, never below $0.
- **FR-032**: While a job pays, each year MUST offer the off-ramp; taking it ends the job at the end of that year. At the plan's last day of work the player MUST be able to keep working. After stopping, each year before age 70 MUST offer going back to the same job at its pay, risen with inflation.
- **FR-033**: From the year the player turns 62 until they claim, each year MUST offer the Social Security turn, showing the benefit for claiming now and for waiting a year, worked out from the plan's claim as the planner's Social Security optimization reads a claim; at 70 the turn is taken. The sign MUST warn about claiming under 67 while working.
- **FR-034**: While the player is aged 55 to 80 and holds fewer than three annuities, each year MUST offer the annuity station: the trip pauses, the station shows today's rate for the player's age that year and says it is today's, and the player chooses an amount and the money that pays, within the planner's rules for annuities (including the rule about rising payments before 59½).
- **FR-035**: The plan's own dates (last day of work, Social Security start, planned annuities, spending events, money arriving) MUST play out as planned unless a decision changes them.
- **FR-036**: The ending MUST list each decision with its year and compare how the trip ended with how the plan as set up would have ended in the same market.
- **FR-037**: Choosing another market, or "Start over", MUST drive the plan as set up, without the decisions, after asking when there are any.
- **FR-038**: Saving or opening the plan in the Scenario runner after decisions MUST give the plan as driven: a changed last day of work, a changed Social Security start and amount, each annuity bought as a planned purchase on its date, and each spend change as a Life Phases event from its year. Going back to work after stopping can't be held by the planner's one job; when the trip has one, the game MUST say the saved plan leaves it out.
- **FR-042**: An open decision MUST never stop the drive: its sign comes toward the player with a button for that year, and driving past leaves the plan as set up. Only pulling into the annuity station pauses the trip, until the player leaves it.

**Everything else**

- **FR-039**: Survival rates, the Spending Optimizer's answers, the Scenario runner's results and its Game tab MUST be unchanged by this work.
- **FR-040**: The game MUST store nothing on the server and nothing in the browser beyond the tab's session; the only things sent are the plan and the decisions, to work out the markets.
- **FR-041**: The bank's name, Thomas and the numbers in the mockups are fiction and placeholders; the game MUST say, where Thomas first appears, that he is part of the game and not a real advisor, and that the game is an illustration, not advice.

### Key Entities

- **Plan**: The inputs the Scenario runner takes, built from a file or from Thomas's questions. It is the same thing the Scenario runner runs and the inputs file saves.
- **Question**: One thing Thomas asks: the input it fills, the tab it belongs to, its rules, its default, and whether it is an essential or a default to verify.
- **Market**: One simulated sequence of yearly stock, bond and cash returns for the plan's length, chosen by its rank among the plan's simulated runs.
- **Trip**: One drive of the plan through one market: its years (spent, desired, balance, returns, income by source, phase, events), whether each fell short, and its ending (finish, arrived after short years, wall, or the preview's signpost).
- **Decision**: A choice made in a year of a trip: its kind (spend, stop work, return to work, claim Social Security, buy an annuity), its details, and the year it takes hold.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Plus visitor with a saved inputs file is on the road within 30 seconds of choosing the tile, in three actions or fewer.
- **SC-002**: A first-time visitor can answer Thomas's essentials and verify the defaults in under 5 minutes, and the plan they drive is accepted by the Scenario runner without a change.
- **SC-003**: For any plan and any of the five markets, a trip with no decisions shows, for every year, the same money spent, balance and returns as the Scenario runner's year table for that run.
- **SC-004**: After any decision, every year before it is identical to the trip before the decision, and the yearly returns after it are identical too.
- **SC-005**: The next year is ready within 2 seconds of a decision on the owner's computer, so the drive never waits noticeably.
- **SC-006**: A Free visitor's preview never shows, and their browser never receives, a year past the third or a return by class.
- **SC-007**: Every screen of the game passes in English and Spanish, in light and dark, at phone and desktop widths, by keyboard alone and with reduced motion.
- **SC-008**: The Scenario runner's, the Spending Optimizer's and the Game tab's existing tests pass unchanged.
- **SC-009**: Each phase (stories 1 and 2; story 3; stories 4 to 7) can be merged and released by itself, leaving a game that works as far as it goes, with no control that does nothing.

## Assumptions

- **Phases.** Three pull requests are expected, all under issue #190: the tile, upload, drive and preview; Thomas; the decisions. The plan may split the decisions further. Until a later phase ships, its signs and buttons (the annuity station, the − and + buttons, "Go inside") are not shown, unlike the mockups, and until Thomas ships a Spending Optimizer file is refused with a line saying to save from the Scenario runner. The first two end "Part of #190"; the last closes the issue.
- **Thomas is scripted**, not an AI: fixed questions, answers read by the planner's own rules. Nothing typed is sent anywhere to be understood.
- **The essentials and the defaults to verify** are the lists in FR-008 and story 3's scenario 4; the plan fixes the exact wording and order, grouped by the Scenario runner's tabs as the mockup's tab strip shows. The mockup's "Question 1 of 8" is a placeholder count.
- **Adding to the plan with Thomas.** When the player says a default doesn't apply, Thomas takes the simple correction (none, or one different value). Up to three amounts of money arriving, up to seven spending events and up to three planned annuities can be entered with him; a player wanting more detail than he asks for saves the plan and edits it in the Scenario runner.
- **The market's rank is set before any decision.** The five markets are ranked on the plan as set up; a decision doesn't re-rank or swap the market being driven.
- **A decision takes hold at the next year**, never partway through one, and never changes a year already driven. Moving back along the progress bar is for looking, not for changing the past.
- **The spend step** is $100 a month in today's dollars.
- **A plan with no job** offers neither ramp.
- **A spend change kept in the plan** needs the Life Phases events, which Plus has; the game's decisions are Plus too, so nothing is lost on saving. An event-per-change plan holds at most seven events, the player's own included; past that the game says which changes the saved plan leaves out.
- **The Social Security turn** happens on the player's birthday in the year it takes hold, and the benefit follows Social Security's own reductions and credits from the plan's claim. The earnings test stays outside the model, as elsewhere in the planner; the sign warns instead.
- **The annuity station** sells an income starting at once, at a man's rate (as Plus has elsewhere), level payments unless the player ticks rising payments where the rules allow; the station appears each year, not at a particular place on the road.
- **Rates at the station are today's**, as the planner says wherever it prices a future purchase.
- **The trip's speed, controls, wall, finish and recharge wording** follow the Game tab as built in issues #185 and #187, so the two views of the same trip never disagree. Whether they share code is for the plan.
- **An uploaded Spending Optimizer file** doesn't run the Optimizer; the game only asks for the two inputs that page solves for.
- **The game's plan doesn't come from the Scenario runner's form** and doesn't change it. "Open it in the Scenario runner" hands the plan over as the Spending Optimizer's hand-off does.
- **Sound** is not part of this work.
- **The mockup pictures are committed with this spec**, in `mockups/`, with their markup and README.
