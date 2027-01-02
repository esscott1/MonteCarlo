# Feature Specification: Play the game: start fresh, and launch from the planner pages

**Issue**: #200 (https://github.com/esscott1/MonteCarlo/issues/200)

**Feature Branch**: `feature/200-game-start-fresh`

**Created**: 2027-01-02

**Status**: Approved by the owner 2027-01-02

**Input**: The owner's confirmed summary of 2027-01-02:

- **Need.** The game keeps the last plan for as long as the browser tab is open, and offers no way to clear it until the trip ends. A hard refresh or clearing the cache doesn't help. And a plan already entered on the Scenario runner or the Spending Optimizer can only be played by saving it to a file and uploading it.
- **What's new.** A clearly labelled, confirmed way to start fresh from Thomas's desk and throughout the drive; and a button on each planner page that opens the game with that page's inputs.
- **From the Spending Optimizer.** The game uses the Optimizer's recommendation (the monthly spend and the Social Security start) when there is one; otherwise Thomas asks those two questions.

## Clarifications

### Session 2027-01-02

- Q: When the game opens from an Optimizer recommendation, what does it drive? → A: The whole recommended plan: the spend, the Social Security start, the annuities it buys and the mix it chose.
- Q: What if an input was changed after the recommendation? → A: The game uses the inputs now on the page and Thomas asks the two questions; the old recommendation counts as none.
- Q: Where does the game open? → A: In a new tab, so the planner page keeps its inputs and results.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start fresh at any time (Priority: P1)

A player who has set up a plan, or is partway through Thomas's questions, wants to forget it and begin again with a new one.

**Why this priority**: It's the reported bug: today the player is stuck with the old plan until the trip's end.

**Independent Test**: Set up a plan, start fresh from the desk and from the road, and check that the game is back at the bank with nothing kept after a reload.

**Acceptance Scenarios**:

1. **Given** Thomas has been given at least one answer, **When** the player chooses Start a new plan and confirms, **Then** the game returns to the bank and going inside starts with Thomas's first question and its default answers.
2. **Given** a trip at any year, playing or paused, **When** the player chooses Start a new plan and confirms, **Then** the plan and every decision made on the road are cleared and the game returns to the bank.
3. **Given** the confirmation is showing, **When** the player declines, **Then** nothing is cleared and the trip or the question is where it was.
4. **Given** the player has started fresh, **When** they reload the page, or leave and open the game again, **Then** the game opens at the bank with no plan.
5. **Given** a kept plan couldn't be run and the game is back at the bank, **When** the player looks for a way to clear it, **Then** Start a new plan is there too.

---

### User Story 2 - Play the Scenario runner's plan (Priority: P2)

Someone who has entered a plan on the Scenario runner wants to drive it without saving and uploading a file.

**Why this priority**: The Scenario runner holds everything the game needs, so this is the simplest and most used way in.

**Independent Test**: Enter a plan on the Scenario runner, press its Play the game button, and check that the game drives exactly that plan.

**Acceptance Scenarios**:

1. **Given** valid inputs on the Scenario runner, run or not, **When** the visitor presses Play the game, **Then** the game opens in a new tab, on the road, with those inputs as they are on the page at that moment, and the Scenario runner's tab keeps its inputs and results.
2. **Given** a game already open in another tab with its own plan, **When** the button is pressed, **Then** the new tab has only the launched plan, and the other tab's trip is untouched.
3. **Given** an input on the page is invalid, **When** the button is pressed, **Then** the page shows that input's message, as Run does, and the game isn't opened.
4. **Given** a plan opened this way, **When** the game describes the plan, **Then** it says that it came from the Scenario runner, not from a file.

---

### User Story 3 - Play the Spending Optimizer's plan (Priority: P3)

Someone on the Spending Optimizer wants to drive the plan it recommends, or the inputs they've entered so far.

**Why this priority**: It builds on story 2 and adds the recommendation and Thomas's two questions.

**Independent Test**: Press the button with a recommendation showing and check that the game drives it; press it without one and check that Thomas asks exactly two questions.

**Acceptance Scenarios**:

1. **Given** a full recommendation for the inputs on the page, **When** the visitor presses Play the game, **Then** the game opens in a new tab, on the road, with the whole recommended plan: those inputs, the recommended monthly spend and Social Security start, every annuity the Optimizer decided to buy and the mix it chose. Thomas asks nothing.
2. **Given** no recommendation, **When** the button is pressed with valid inputs, **Then** the game opens at Thomas's desk, and he asks only for the Social Security start and the monthly spend.
3. **Given** a Free visitor's recommendation, which is a range with no Social Security start, **When** the button is pressed, **Then** Thomas asks the two questions.
4. **Given** a recommendation and an input changed since, **When** the button is pressed, **Then** the game uses the inputs now on the page and Thomas asks the two questions.
5. **Given** an input on the page is invalid, **When** the button is pressed, **Then** the page shows its message and the game isn't opened.

### Edge Cases

- **Start fresh while something is loading** (a plan's run or a decision's replay): a late answer is ignored and doesn't bring the old plan back.
- **Start fresh while the annuity station is open**: the station covers the road; leaving it gives the button back.
- **Start over** (clears only the road's decisions) and **Start a new plan** (clears everything) are both in view on the road, so their labels and confirmations must say which does what.
- **The new tab can't be opened or given the plan** (a blocked pop-up or blocked storage): the planner page says so, and nothing on it changes.
- **An input changed and then changed back** after a recommendation: the inputs match again, so the recommendation is used.
- **A reload after launching**: drives the same plan, as an uploaded one does.
- **A Free visitor** opening the game from either page gets the game's existing preview, with inputs their tier can't change held at the Free values.
- **While Run, Optimize or Find optimal is working**: the Play the game button waits, like the page's other actions.
- **An annuity payment still loading on the Scenario runner**: the button doesn't wait. The game works the payment out from today's rate itself, as it does for an uploaded file, and offers Try again when the rate can't be loaded. *(Changed while planning, 2027-01-02.)*

## Requirements *(mandatory)*

### Functional Requirements

**Starting fresh**

- **FR-001**: The game MUST show a **Start a new plan** button at Thomas's desk and on the road for the whole trip, and at the bank while a plan is kept.
- **FR-002**: Choosing it MUST ask for confirmation, saying that the plan, the answers and any decisions will be cleared. This includes the button already at the trip's end.
- **FR-003**: Confirming MUST clear the plan, Thomas's answers, a pending Optimizer file and every road decision, and return to the bank.
- **FR-004**: After that, no reload, return visit or late answer may bring the cleared plan back.
- **FR-005**: Declining MUST change nothing.
- **FR-006**: The existing **Start over** MUST keep clearing only the decisions, and its wording MUST be distinguishable from Start a new plan.

**Launching from the planner pages**

- **FR-007**: The Scenario runner and the Spending Optimizer MUST each have a **Play the game** button, for every tier, in view without opening a tab of the inputs.
- **FR-008**: The button MUST use the inputs on the page at that moment, after the page's own checks; an invalid input stops it exactly as it stops Run or Find optimal.
- **FR-009**: The game MUST open in a new tab holding only the launched plan, never one kept earlier; the planner page MUST keep its inputs and results, and a game open in another tab MUST be untouched.
- **FR-010**: A plan launched from the Scenario runner MUST be driven exactly as the same inputs saved to a file and uploaded to the game would be.
- **FR-011**: From the Spending Optimizer with a full recommendation, the game MUST drive the whole recommended plan: its monthly spend, Social Security start, annuity purchases and chosen mix, the same plan Run in Scenario runner hands over.
- **FR-012**: A recommendation MUST count only while the page's inputs are the ones it was found for. From the Spending Optimizer without one that counts, Thomas MUST ask only the two questions he asks for an uploaded Optimizer file.
- **FR-013**: The game MUST say which page the plan came from.
- **FR-014**: Passing a plan to the game MUST stay in the browser: nothing new is stored on or sent to the server.

**Both**

- **FR-015**: All new text MUST be in English and Spanish, and the new controls MUST work by keyboard and with a screen reader.

### Key Entities

- **Kept plan**: the plan, or the unfinished interview, the game holds for the browser tab. Start a new plan clears it; each launch has its own tab and its own plan.
- **Launched plan**: a planner page's inputs, which page they came from and, from the Optimizer, its recommendation when there is one.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: From any question at Thomas's desk and any year on the road, a player reaches an empty bank in two actions (the button and the confirmation).
- **SC-002**: After starting fresh, 100% of reloads and return visits open at the bank with no plan.
- **SC-003**: A valid plan on the Scenario runner, or a recommendation on the Optimizer, is on the road with one click and no file.
- **SC-004**: For every input the Scenario runner has, a launched plan and the same plan uploaded as a file give the game identical inputs.

## Assumptions

- Without starting fresh, the game goes on keeping the plan for the tab's session, so a reload or a visit to another page doesn't lose it.
- The button at the trip's end keeps its label, Start a new plan, and the new buttons share it.
- Markets are drawn afresh when the game opens, as now: a launched plan drives new markets, not the runs shown on the planner page.
- Gordon and the Scenario runner's Game tab don't change.
- Issue #197 (the game's dashboard) merged on 2027-01-02, and this work builds on it.
