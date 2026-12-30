# Feature Specification: Stop-work date solver

**Issue**: #163 (https://github.com/esscott1/MonteCarlo/issues/163)

**Feature Branch**: `feature/163-stop-work-solver`

**Created**: 2026-12-29

**Status**: Draft

**Input**: User description: "A stop-work date solver, the reverse of Optimize: given a monthly spend in today's dollars and a survival target, find the fewest whole years of further work at which the plan lasts in at least that share of simulated markets."

## Why

Optimize answers "how much can I spend if my job ends on this date?". Many people ask the question the other way round: "I want to spend this much a month; how much longer do I have to work?". Today they can only guess a job end date, run Optimize, and try again. This feature answers the question directly. AI Gordon (issue #122) is its main consumer: Gordon words the solver's answer and never estimates one itself. No page shows the solver.

## Clarifications

### Session 2026-12-29

- Q: Which Optimize must the solver never disagree with? → A: The Scenario runner's (the runner's own inputs, one Social Security claim, its number of simulated markets).
- Q: Should the solver weigh buying annuities? → A: Yes, as Optimize does, with replies within 5 seconds. If planning shows that can't be met, it goes back to the owner.
- Q: Planning measured that 5 seconds can't be promised for every question with annuities weighed (about 3 seconds typical, about 9 the hardest). What gives? → A: The time limit. Usually within 5 seconds, never over 10; annuities stay.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - How much longer must I work? (Priority: P1)

A Plus user with a job entered names the monthly amount they want to spend for the rest of their life. They get back the fewest whole years of further work that make it last in enough simulated markets, the share of markets it actually lasts in, and the date and age at which the plan ends.

**Why this priority**: It is the question the feature exists to answer. Everything else builds on it.

**Independent Test**: With a household that has a job, ask for one monthly spend. Check the answer against Optimize: with the job ending after the answered number of years, Optimize allows at least that spend; with one year fewer, it allows less.

**Acceptance Scenarios**:

1. **Given** a household with a job and a spend it can't afford today, **When** it asks how long to work, **Then** it gets a number of whole years counted from the plan start date, the last day worked, the age on that day, the survival reached (at least the target), the Social Security start assumed, and the date and age at which the plan ends.
2. **Given** the same inputs, **When** the question is asked again, **Then** the answer is identical.
3. **Given** an answer of N years, **When** any shorter number of years is checked, **Then** none of them reaches the target.

---

### User Story 2 - Honest answers when there is no number (Priority: P2)

The user is told plainly when they could stop now, when no amount of further work within the plan is enough, and when the question can't be asked because no job is entered.

**Why this priority**: A wrong or forced number would mislead someone about a life decision.

**Independent Test**: Ask with a very small spend, a very large spend, and no job.

**Acceptance Scenarios**:

1. **Given** a spend the household can already afford without working, **When** it asks, **Then** the answer is "you could stop now", with 0 years and the survival reached.
2. **Given** a spend that no number of working years within the plan reaches, **When** it asks, **Then** the answer is "not reachable within the plan", with the best survival found and the number of years that gave it.
3. **Given** no job (no pay) entered, **When** it asks, **Then** the answer is "no job entered", with no number of years, unless the spend is already affordable, in which case it says the household could stop now.

---

### User Story 3 - Try another target or another spend (Priority: P2)

After the first answer the user asks "what about 90%?" or "what if I spend $8,500?" and gets a new answer that is directly comparable with the first.

**Why this priority**: The trade-off between spending, certainty and working time is what the user is really exploring.

**Independent Test**: Ask the same household with a higher target and with a lower spend, and compare the three answers.

**Acceptance Scenarios**:

1. **Given** an answer at the default target, **When** the user asks for a higher target, **Then** the new answer is measured on the same simulated markets and the years needed are never fewer.
2. **Given** an answer for one spend, **When** the user asks for a lower spend, **Then** the years needed are never more.

---

### User Story 4 - What does one more year buy? (Priority: P3)

The user asks what working one year longer than the answer would add to their monthly spending at the same certainty.

**Why this priority**: It helps with the decision but isn't needed to answer the question.

**Independent Test**: For an answer of N years, compare the difference reported with the spend Optimize allows at N and at N+1 years.

**Acceptance Scenarios**:

1. **Given** an answer of N years, **When** the user asks what one more year adds, **Then** they get the monthly spend at the target for N years and for N+1 years, and the difference.
2. **Given** an answer of 0 years, **When** they ask, **Then** the difference is between stopping now and working one year.
3. **Given** that no longer number of years fits in the plan, **When** they ask, **Then** they are told so.

### Edge Cases

- **More work doesn't always help.** Working longer rules out claiming Social Security early while the job still pays, so a longer job can, in principle, do worse than a shorter one. The answer is still the smallest number of years that reaches the target.
- **The job starts after the plan start date.** Years are still counted from the plan start date; pay counts only from the job's own start.
- **Graduated withdrawals are entered.** The requested spend is the starting monthly amount, and the later changes move with it in the same way Optimize moves them.
- **Planned annuity purchases are entered.** They are treated as Optimize treats them.
- **The requested spend is zero or negative, or the target is outside its range.** The request is refused with a message naming the field.
- **A Free user asks.** The request is refused, saying the feature needs Plus.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The solver MUST work from the same household inputs the Scenario runner takes, plus the monthly spend and the survival target. It MUST NOT ask for any new household information.
- **FR-002**: The spend MUST be a monthly amount above zero in today's dollars. It applies from the plan start date, while the job still pays too.
- **FR-003**: The survival target MUST be a percentage from 50 to 99, by default 82.5 (the midpoint of the app's 80-85% range, the level Optimize aims at).
- **FR-004**: The answer MUST be the fewest whole years of further work, counted from the plan start date, at which the plan lasts at the requested spend in at least the target share of simulated markets. Zero years means no work after the plan starts.
- **FR-005**: The job's entered end date MUST NOT affect the answer: the end date is what is being solved for. The job's pay and start date are used as entered.
- **FR-006**: Every number of years smaller than the answer MUST fall short of the target. The solver MUST NOT assume that working longer never lowers survival.
- **FR-007**: For each number of years tried, the solver MUST use the best Social Security start Optimize would weigh for a job ending then.
- **FR-008**: The solver MUST use the same repeatable simulated markets as the Optimizer, for the first answer and every follow-up, so that the same question always gets the same answer and two answers are comparable.
- **FR-009**: The solver MUST NOT disagree with the Scenario runner's Optimize: with the job ending after the answered years, Optimize allows at least the requested spend, and with any fewer years it allows less. The runner's Optimize always aims at 82.5%; at any other target the solver MUST agree with what the same method aimed at that target would allow.
- **FR-010**: The solver MUST weigh buying annuities wherever Optimize would, so that an annuity can shorten the answer.
- **FR-011**: An answer MUST state the years of further work, the last day worked and the age then, the survival actually reached, the Social Security start assumed, any annuity purchase the answer depends on, the date and age at which the plan ends, and the spend and target asked about.
- **FR-012**: The solver MUST report these outcomes distinctly: a number of years; "you could stop now"; "not reachable within the plan" (with the best survival found); and "no job entered".
- **FR-013**: On request, the solver MUST give the monthly spend at the target for the answered years and for one year more, and the difference between them.
- **FR-014**: Every answer MUST carry its accuracy limit: 401(k) contributions and employer match, state tax and healthcare costs before Medicare are not modeled.
- **FR-015**: The solver MUST be available only with the full Optimizer (Plus). The server MUST refuse anyone else, and MUST apply the same limits to paid inputs as Optimize does.
- **FR-016**: Invalid inputs MUST be refused with a message naming the field.
- **FR-017**: No page shows the solver, and no existing result may change.

### Key Entities

- **Question**: the household inputs, the monthly spend and the survival target.
- **Answer**: the outcome (years, stop now, not reachable, no job), the years, last day worked and age, survival reached, Social Security start assumed, any annuity purchase assumed, plan end date and age, and the accuracy limit.
- **One-more-year comparison**: the monthly spend at the target for N and N+1 years, and the difference.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user gets "how many more years" from one question, instead of trying job end dates in Optimize one at a time.
- **SC-002**: For every test household, the answer agrees with Optimize as FR-009 states, with no exceptions.
- **SC-003**: The same question asked repeatedly gives the same answer every time.
- **SC-004**: For the default household on the owner's computer, a first answer or any follow-up takes no more than 10 seconds, and at least 9 in 10 of round monthly spends spread over the household's range are answered within 5 seconds.
- **SC-005**: 100% of answers carry the accuracy limit.
- **SC-006**: Every existing result of the app is unchanged.

## Assumptions

- Years of further work are whole years: working N years means the last day worked is the day before the Nth anniversary of the plan start date. Zero years means no pay at all in the plan.
- "The rest of my life" means the plan's horizon. Working longer does not move the date the plan ends.
- The most years considered is the whole horizon.
- Balances are as of the plan start date, and pay saves money as it does elsewhere in the app.
- "Survival reached" is measured on the same simulated markets the answer was found with.
- Monthly amounts are compared in whole dollars, as the Scenario runner shows them.
- Annuities are priced at the current rates, as in Optimize, so "the same answer" holds while those rates are unchanged.
- The answer is data for Gordon to word. Any on-screen wording, and its Spanish, belongs to issue #122.
- Connecting Gordon to the solver is part of issue #122, not this feature.
