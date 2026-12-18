# Feature Specification: Gordon, an AI conversation for Plus on the Scenario runner and the Optimizer

**Issue**: #122 (https://github.com/esscott1/MonteCarlo/issues/122)

**Feature Branch**: `feature/122-gordon-ai`

**Created**: 2026-12-18

**Status**: Draft

**Input**: The owner's confirmed summary of issue #122 (2026-12-18).
- **Why.** Today's Gordon is a scripted guided setup on the Scenario runner: fixed questions in a fixed order, answers read by fixed parsers, results explained with canned sentences. It can't answer a follow-up question, understand a situation described in the visitor's own words, or help on the Optimizer.
- **What.** For Plus and Pro visitors, Gordon becomes a real AI conversation, powered by Claude. It fills in inputs from what the visitor describes, runs the scenario or the Optimizer straight away without asking the visitor to confirm, and explains the results of both in plain words, answering follow-up questions. Every number comes from the app's own engine; Gordon never does its own financial math.
- **Who.** Plus and Pro only. Gordon is a paid feature in the tier config, refused by the server for anyone else, not only hidden in the page. Free visitors see no launcher at all (Gordon may come to Free later, in another feature).
- **Where.** A launcher on the Scenario runner and the Optimizer. One conversation carries across both pages within a browser session. English and Spanish.
- **Limits and control.** A visitor can ask up to 50 questions in an hour, with size and token limits per message. The owner can turn Gordon on and off from Observe. The scripted Gordon stays as the fallback while the AI is off or unavailable.
- **Hosting.** Claude on Azure, in the same subscription as the Web App, using the Haiku model as the earlier Terraform planned, with keyless access through the Web App's managed identity. The model, its deployment and the app's access to it are Terraform delivered as part of this feature. Part of that setup already exists from an earlier, abandoned attempt (its code is kept at git tag `gordon-foundry-infra-draft`); the new Terraform takes over what is already deployed rather than duplicating it. Approval to use the model on the subscription has been granted.

## Clarifications

### Session 2026-12-18

- Q: Should the AI's limits be fixed configuration or set by the owner? → A: The owner sets them on the Observe page: the questions a visitor may ask per hour, the longest message, the most runs per question, the longest reply and the most tokens per question. Each starts at its default (50 questions, 2,000 characters, 3 runs; the token caps' defaults are set in the plan) and takes effect without a redeploy.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Set up and run a plan by talking to Gordon (Priority: P1)

A Plus visitor on the Scenario runner opens Gordon and describes their situation in their own words: "I'm 58, married, we want to stop working next June. About $900k in my 401(k), $200k in a brokerage account, and Social Security says $3,100 a month at 67. Can we spend $7,000 a month?" Gordon fills in the inputs it understood, runs the scenario at once, and explains the result in plain words: how many simulated markets the plan survives, what a typical and a weak market look like, and how that compares with the 80-85% range the app aims for. Gordon asks only for what it can't infer, and fills in sensible defaults for the rest, saying which ones it assumed.

**Why this priority**: This is the core of the feature: a visitor who doesn't know which inputs matter gets a run and an explanation from a conversation. It works without the Optimizer, follow-ups or the second page.

**Independent Test**: As a Plus visitor on the Scenario runner, describe a household in one message and check that the form now holds those values, that a run happened without any confirmation step, and that Gordon's explanation quotes the run's own survival rate and balances.

**Acceptance Scenarios**:

1. **Given** a Plus visitor on the Scenario runner with Gordon on, **When** they describe their birthdate, plan start, balances, Social Security and spending in one message, **Then** Gordon fills those inputs, runs the scenario without asking for confirmation, and explains the result using the run's own figures.
2. **Given** a description missing something Gordon can't sensibly assume (for example, no balances at all), **When** the visitor sends it, **Then** Gordon asks for that one thing before running.
3. **Given** a description that leaves out inputs with sensible defaults (horizon, asset mix, filing status), **When** Gordon runs, **Then** it uses the form's defaults for them and says which it assumed.
4. **Given** a finished run, **When** Gordon explains it, **Then** every number it quotes (survival rate, balances, spending, years) matches what the page shows for that run.

---

### User Story 2 - Ask follow-up questions and try changes (Priority: P1)

After a run, the visitor asks about it: "Why do the weakest 10% of markets fall short?", "What's IRMAA and why am I paying it?", "What if we retire two years later?", "How much can we safely spend?" Gordon answers from the run's own results and the app's documented model, and for a what-if it changes the inputs and runs again straight away, then compares the new result with the previous one. "How much can we safely spend?" and "When should I claim Social Security?" use the Scenario runner's Optimize and Optimize Social Security, as a visitor's own click would.

**Why this priority**: Follow-up questions are what the scripted Gordon can't do, and the main reason for the feature. It needs only Story 1's run to exist.

**Independent Test**: After a run, ask "what if I retire two years later?" and check that the plan start moved two years, a new run happened, and Gordon's comparison quotes both runs' survival rates as the page showed them.

**Acceptance Scenarios**:

1. **Given** a finished run, **When** the visitor asks why a part of the result looks the way it does, **Then** Gordon answers from that run's results and does not change the inputs.
2. **Given** a finished run, **When** the visitor asks a what-if, **Then** Gordon changes only the inputs the question implies, runs again without asking, and compares the two results.
3. **Given** a Plus visitor, **When** they ask how much they can safely spend, **Then** Gordon runs Optimize on the current inputs and explains the spend, Social Security start and any annuity it chose.
4. **Given** a question about a term or rule the app models (IRMAA, RMDs, Roth conversions, the 59½ rule), **When** asked, **Then** Gordon explains it in plain words as the app models it.

---

### User Story 3 - Gordon on the Optimizer, one conversation across both pages (Priority: P2)

A Plus visitor opens Gordon on the Optimizer and asks for the most they can spend. Gordon fills the Optimizer's inputs from the conversation, runs it, and explains the recommendation: the monthly spend and its range, the Social Security start, the withdrawal order, and any annuity purchase. When the visitor moves to the Scenario runner (by the Optimizer's Run in Scenario runner hand-off or by navigating), the same conversation continues there, and Gordon knows what was said and decided.

**Why this priority**: It extends Gordon to the second page and joins the two, but Stories 1 and 2 already deliver the core value on the Scenario runner.

**Independent Test**: On the Optimizer, ask Gordon for the safest spend; check that it ran the Optimizer and quotes the recommendation card's figures. Then follow the hand-off to the Scenario runner and check that the conversation history is still there and that Gordon can explain the handed-off run.

**Acceptance Scenarios**:

1. **Given** a Plus visitor on the Optimizer, **When** they ask Gordon for the most they can spend, **Then** Gordon fills the inputs it understood, runs the Optimizer without asking, and explains the recommendation using its figures.
2. **Given** a conversation started on one page, **When** the visitor moves to the other page in the same browser session, **Then** the conversation history and Gordon's knowledge of the inputs and results carry over.
3. **Given** a conversation in progress, **When** the visitor closes the browser session, **Then** the conversation is gone the next time they visit.

---

### User Story 4 - Only Plus and Pro visitors get Gordon (Priority: P1)

Free visitors see no Gordon launcher on any page, and the server refuses any attempt to talk to Gordon without the paid feature. A visitor who enters a Plus code in another tab sees the launcher appear in place, and one whose access ends loses it.

**Why this priority**: Gordon is a paid feature and uses a metered model; the lock must hold on the server from the first release.

**Independent Test**: As a Free visitor, check that neither page shows a launcher and that a direct request to Gordon's endpoint is refused. Enter a Plus code in another tab and check that the launcher appears without reloading.

**Acceptance Scenarios**:

1. **Given** a Free visitor, **When** they open the Scenario runner or the Optimizer, **Then** no Gordon launcher or panel is shown.
2. **Given** a Free visitor, **When** a request reaches Gordon's endpoint anyway, **Then** the server refuses it without calling the model.
3. **Given** a Free visitor with the page open, **When** they unlock Plus in another tab, **Then** the launcher appears on the open page.
4. **Given** a Plus visitor, **When** Gordon fills inputs, **Then** it never sets an input their tier doesn't include (for example, a Pro-only input for a Plus visitor).

---

### User Story 5 - The owner controls Gordon and its usage stays bounded (Priority: P2)

The owner turns Gordon on and off from Observe, and sets its limits there: how many questions a visitor may ask in an hour (50 to start), the longest message, the most runs per question, the longest reply and the most tokens one question may use. With the defaults, the 51st question in an hour gets a friendly message saying when the visitor can ask again; very long messages are refused with a message saying so, and Gordon's replies stay within the set length. When the AI is switched off, or can't be reached, a Plus visitor gets the scripted guided setup instead, with a short note that the full conversation is unavailable right now.

**Why this priority**: It keeps usage and abuse bounded and gives the owner control, but it doesn't change what a visitor can do on a good day.

**Independent Test**: Send 50 questions in an hour and check that the 51st is refused with the time the visitor can ask again. Switch the AI off in Observe and check that a Plus visitor opening Gordon gets the scripted guide.

**Acceptance Scenarios**:

1. **Given** a visitor who has asked 50 questions in the last hour, **When** they send another, **Then** it is refused without calling the model, with the time they can ask again.
2. **Given** a message longer than the allowed size, **When** sent, **Then** it is refused with a message saying how long a message may be.
3. **Given** the owner turns Gordon off in Observe, **When** any visitor opens either page, **Then** no launcher is shown.
4. **Given** Gordon on but the AI switched off or failing, **When** a Plus visitor opens Gordon or sends a message, **Then** they get the scripted guided setup, with a note that the full conversation is unavailable, and nothing they had filled in is lost.
5. **Given** the owner on Observe, **When** they change the questions-per-hour limit from 50 to 20 and save, **Then** the next question from any visitor is judged against 20, without a redeploy or restart, and the new value is still there after the app restarts.
6. **Given** the owner on Observe, **When** they enter a value outside a limit's allowed range (for example, 0 questions an hour or a negative message length), **Then** it is refused with a message saying the allowed range, and the old value stays.

---

### User Story 6 - The AI setup is rebuilt from the repo (Priority: P2)

The model deployment and the app's keyless access to it are defined in the repo's infrastructure code, beside the earlier attempt's resources, which it takes over rather than recreating. The owner can read a plan of every change before applying it, and the setup can be recreated from the repo alone.

**Why this priority**: Required by the constitution and the owner, and needed before Stories 1-3 work on the live site, but it delivers no visitor-facing value on its own.

**Independent Test**: Run the infrastructure plan against the subscription and check that it adds the model deployment, destroys or replaces none of the resources the earlier attempt created, and that the app reaches the model with no key configured.

**Acceptance Scenarios**:

1. **Given** the resources the earlier attempt created, **When** the owner reviews the infrastructure plan, **Then** it keeps them (no destroy or replace) and adds what's missing.
2. **Given** the plan applied, **When** the live site calls the model, **Then** it authenticates with the Web App's own identity and no key or secret is stored anywhere.
3. **Given** the repo, **When** someone follows its infrastructure instructions, **Then** they can recreate the AI setup without steps that exist only in someone's memory or a local file.

---

### Edge Cases

- **A run that fails validation** (for example, an allocation not totalling 100% or a date out of range): Gordon reads the validation messages, corrects the inputs if the conversation makes the fix clear, or tells the visitor what's wrong and asks.
- **A run or Optimize still in progress** when the visitor sends another message: Gordon waits for the result before answering, or says it's still working; it never starts a second run on top of the first.
- **The visitor edits the form by hand** mid-conversation: Gordon works from the form as it is now, not as it last left it.
- **The visitor switches language** mid-conversation: Gordon answers from then on in the new language; earlier messages stay as they were.
- **Off-topic requests** (unrelated to retirement planning or the app) and attempts to make Gordon ignore its role: Gordon declines briefly and steers back. Nothing a visitor types can make Gordon change inputs the app doesn't allow, act for another visitor, or reveal its instructions.
- **Requests for personal financial advice** beyond what the app models (specific funds, tax filing, legal questions): Gordon explains what the app's results show and that it isn't a financial advisor.
- **The AI is off or failing on the Optimizer**: the scripted guide exists only on the Scenario runner, so the Optimizer's panel shows a note that the full conversation is unavailable, with a link to the Scenario runner's guided setup.
- **The AI takes too long or errors mid-reply**: the visitor sees a message saying so within a bounded time, the question doesn't count against their 50, and the scripted guide is offered.
- **A Plus visitor's access expires** mid-conversation: the next message is refused like a Free visitor's, with a link to enter a code again; the conversation so far stays visible until the session ends.
- **The hourly limit resets**: a visitor refused at the 51st question can ask again once the oldest of their 50 questions is more than an hour old.
- **A what-if that would need more than a few runs** ("try every retirement year from 60 to 70"): Gordon runs a bounded number per question and says so, or suggests the Optimizer.

## Requirements *(mandatory)*

### Functional Requirements

**Access**

- **FR-001**: Gordon MUST be a paid feature in the tier configuration, included in Plus and Pro, and decided by the same feature check as every other paid feature.
- **FR-002**: The server MUST refuse every Gordon request from a visitor without the feature, before calling the model.
- **FR-003**: Free visitors MUST see no Gordon launcher or panel on any page. This removes the scripted Gordon that Free visitors see today.
- **FR-004**: The launcher MUST appear or disappear in place when the visitor's access changes in another tab, as other paid features unlock in place.

**Conversation**

- **FR-005**: The Scenario runner and the Optimizer MUST each show the Gordon launcher to visitors with the feature while Gordon is on.
- **FR-006**: Gordon MUST understand a visitor's situation described in their own words and fill the corresponding inputs on the current page, asking only for information it can't sensibly assume, and saying which defaults it assumed.
- **FR-007**: Gordon MUST run the scenario, Optimize, Optimize Social Security, or the Optimizer as the conversation calls for, straight away and without asking the visitor to confirm.
- **FR-008**: Gordon MUST explain each result in plain words and answer follow-up questions about it, including what-ifs that change inputs and run again with a comparison.
- **FR-009**: Every figure Gordon states about a plan (survival rates, balances, spending, taxes, ages, dates) MUST come from the app's own engine output for the visitor's inputs. Gordon MUST NOT calculate financial results itself.
- **FR-010**: Gordon MUST use the page's own inputs and controls, so a run Gordon starts is the same as the visitor pressing the button with those inputs, follows the same validation, and appears in the page's results as usual.
- **FR-011**: Gordon MUST NOT set an input or use a capability the visitor's tier doesn't include.
- **FR-012**: Gordon MUST see only what the visitor's tier may see of a result (the same tax detail and Optimizer detail the page shows them).
- **FR-013**: One conversation MUST carry across the Scenario runner and the Optimizer within a browser session, including the Optimizer's hand-off to the Scenario runner, and end with the session.
- **FR-014**: Gordon MUST stay on the topic of retirement planning and the app, decline unrelated requests briefly, and not be redirected by instructions typed into the conversation.
- **FR-015**: Gordon MUST run no more than a bounded number of scenarios or optimizations per question (the owner's setting, FR-024; 3 to start), and say so when a request would need more.

**Language**

- **FR-016**: Gordon MUST converse in the page's current language, English or Spanish, and follow a language switch from the next reply on.
- **FR-017**: Every fixed piece of Gordon's interface (launcher, panel controls, limit, error and fallback messages) MUST be translated through the app's i18n layer, with Spanish and the review sheet updated.

**Limits and control**

- **FR-018**: A visitor MUST be able to ask at most the owner's questions-per-hour setting (50 to start) in any rolling hour; further questions MUST be refused without calling the model, with the time they can ask again.
- **FR-019**: A visitor's message MUST be refused, with an explanation, when it exceeds the owner's longest-message setting (2,000 characters to start), and Gordon's replies and the conversation it sends to the model MUST be capped by the owner's longest-reply and tokens-per-question settings, so one question's token use is bounded.
- **FR-020**: A question that fails because of the AI (an error or timeout) MUST NOT count against the visitor's hourly limit.
- **FR-021**: The owner MUST be able to turn Gordon on and off from Observe (the existing Enable Gordon switch), and separately switch the AI off while keeping the scripted Gordon for Plus visitors.
- **FR-022**: While the AI is switched off or can't be reached, a Plus visitor opening Gordon MUST get the scripted guided setup, with a short note that the full conversation is unavailable, keeping the inputs already filled.
- **FR-023**: The server MUST NOT store conversation content. It keeps only what the limits need (each visitor's recent question times) and counts for the owner (questions and tokens used per day), which Observe shows.
- **FR-024**: The owner MUST be able to see and change Gordon's AI limits on the Observe page: questions per visitor per hour (default 50), longest message in characters (default 2,000), most runs per question (default 3), longest reply, and most tokens per question (defaults set in the plan). Observe shows each limit's current value and default, and can put a limit back to its default.
- **FR-025**: A changed limit MUST take effect from the next question, without a redeploy or restart, and MUST persist across restarts, like the site's other Observe switches. Each change is logged.
- **FR-026**: Each limit MUST accept only whole numbers within an allowed range set in the plan; a value outside it MUST be refused with a message giving the range, keeping the old value.
- **FR-027**: Changing Gordon's limits MUST require the same Observe access as its other switches; the server MUST refuse a change from anyone else.

**Infrastructure**

- **FR-028**: The model deployment, and the Web App's keyless access to it through its managed identity, MUST be defined in the repo's infrastructure code with remote state, so the setup can be recreated from the repo.
- **FR-029**: The infrastructure code MUST take over the resources the earlier attempt already created, without destroying or replacing them, and add only what's missing (such as the model deployment).
- **FR-030**: No key, secret, subscription or tenant id, or price MUST be committed; the app MUST reach the model without any stored key.
- **FR-031**: The owner MUST review the infrastructure plan, including every destroy and replace, and run the apply themselves.

### Key Entities

- **Conversation**: one visitor's exchange with Gordon in a browser session: the messages, the page each happened on, and the runs Gordon started. Lives in the browser only and ends with the session.
- **Question**: one visitor message sent to the AI; what the hourly limit counts. Its time is kept on the server only as long as the limit needs it.
- **Run digest**: a finished scenario or Optimizer result reduced to the facts Gordon may use (survival, balance percentiles, the typical and weakest markets, the recommendation), filtered by the visitor's tier.
- **Usage counts**: per day, the number of questions and the tokens used, for the owner on Observe. No content.
- **AI switch**: the owner's control for whether Plus visitors get the AI conversation or the scripted fallback, beside the existing Enable Gordon switch.
- **AI limits**: the owner's settings on Observe (questions per hour, longest message, most runs per question, longest reply, most tokens per question), each with a default and an allowed range, kept across restarts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Plus visitor can go from opening Gordon to an explained run of their own household in under 3 minutes, by describing it in their own words.
- **SC-002**: In a set of at least 20 scripted test conversations, every figure Gordon quotes about a plan matches the engine's output for those inputs (100%).
- **SC-003**: Gordon begins replying within 3 seconds of a question that needs no run, and within 3 seconds of a run's result appearing for one that does, in 95% of questions.
- **SC-004**: 100% of Gordon requests from Free visitors, or from visitors past their 50 questions in an hour, are refused without using any model tokens.
- **SC-005**: With the AI switched off or failing, a Plus visitor gets the scripted guide on their next action, with no inputs lost (100% of tested cases).
- **SC-006**: The token use of one question never exceeds the owner's cap, and the owner can see each day's questions and tokens on Observe.
- **SC-009**: The owner can change any of Gordon's limits on Observe in under a minute, and the change governs the next question asked, with no redeploy (100% of tested changes).
- **SC-007**: The infrastructure plan for the first release shows no destroy or replace of existing resources, and the live app reaches the model with no key stored anywhere.
- **SC-008**: Every fixed piece of Gordon's interface is available in English and Spanish, and Gordon answers in the page's language in 100% of tested conversations.

## Assumptions

- **Free loses the scripted Gordon.** Today the scripted guide shows for every tier while Enable Gordon is on. With Gordon Plus-only, Free visitors see nothing; the scripted guide stays only as the Plus fallback, and may return for Free in a later feature.
- **Two switches.** Enable Gordon (existing) shows or hides Gordon entirely; a new AI switch chooses the AI conversation or the scripted fallback for Plus visitors. Both are on Observe.
- **A "visitor" for the limit** is one browser with paid access; the plan decides how to identify it (the access cookie, the caller's address, or both).
- **"Straight away" means no confirmation step**, but Gordon still says what it filled in and assumed, so the visitor can correct it in the next message.
- **The scripted Gordon's Plus offer** (aimed at Free visitors) no longer has an audience: Free visitors don't see Gordon. Its code stays, unreachable, for a later Free Gordon.
- **Model:** the Haiku model the earlier Terraform planned, hosted on Azure in the Web App's subscription and region pair the earlier attempt chose. A newer Haiku version may be used if it is what Azure offers when the plan is made.
- **Limits are the owner's Observe settings.** Their starting values (50 questions an hour, 2,000 characters, 3 runs per question) and the token caps' defaults and every limit's allowed range are set in the plan.
- **Gordon isn't a financial advisor.** It explains what the app models and its results; it doesn't recommend specific investments or give tax-filing or legal advice.
- **Pages:** the Scenario runner and the Optimizer only. The splash, Model Info and access pages don't get a launcher in this feature.
- **Out of scope:** Gordon for Free visitors, voice, saving conversations across sessions, Gordon editing the Strategy Lab or Model Info, and any change to the engine's financial math.
