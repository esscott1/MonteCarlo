---
description: "Tasks for Gordon, an AI conversation for Plus"
---

# Tasks: Gordon, an AI conversation for Plus

**Input**: Design documents from `specs/006-gordon-ai/` ([plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md))

**Tests**: Included. The constitution (principle III) requires tests that pin new behaviour; Web tests use a fake model and never call Azure.

**Organization**: By user story. Paths are from the repository root (`C:\src\MonteCarlo-122-gordon-ai`).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story (US1-US6 in spec.md)

---

## Phase 1: Setup

- [ ] T001 Add the `Azure.Identity` package reference to `MonteCarloSimulation.Web/MonteCarloSimulation.Web.csproj` (latest stable; preserve the file's BOM), and mark `Gordon/GordonPrompt.md` as an embedded resource there
- [ ] T002 [P] Create `MonteCarloSimulation.Web/Gordon/` and `tools/gordon/` (empty folders get their first files in later tasks; no placeholder files)

---

## Phase 2: Foundational (blocks every story)

**Purpose**: The feature, the switch, the settings store and the turn endpoint with a fake model. Nothing here talks to Azure.

- [ ] T003 Add `Features.Gordon = "gordon"` to `Features` and `Features.All`, and `Flags.GordonAi = "GordonAi"` to `Flags`, in `MonteCarloSimulation.Web/Features.cs`; update the `Flags` comment (Gordon is a Plus feature now; `GordonAi` chooses the AI or the scripted fallback)
- [ ] T004 In `MonteCarloSimulation.Web/appsettings.json`: add `"gordon"` to `Tiers:Plus:Features` and `Tiers:Pro:Features`; add `"GordonAi": true` under `FeatureManagement`; add a `Gordon` section with `Endpoint` and `Deployment` empty and `Defaults` = `{ "QuestionsPerHour": 50, "MaxMessageChars": 2000, "MaxRunsPerQuestion": 3, "MaxReplyTokens": 800, "MaxTokensPerQuestion": 40000 }`
- [ ] T005 [P] Update `MonteCarloSimulation.Web.Tests/TierAccessTests.cs` and `SiteFlagsTests.cs` for the new feature (Plus's list is `Features.All` minus `annuity-gender`, still) so they pass with T003-T004
- [ ] T006 Add the `gordon-ai` switch: `PUT /api/features/gordon-ai` and `gordonAi: { on, changedAt }` in `GET /api/features` in `MonteCarloSimulation.Web/SiteFlagsEndpoints.cs` (logged like the Gordon switch), and `gordonAi` (bool) in `GET /api/me` in `MonteCarloSimulation.Web/TierAccess.cs`, per `contracts/gordon-observe.md`
- [ ] T007 [P] Test the `gordon-ai` switch in `MonteCarloSimulation.Web.Tests/SiteFlagsTests.cs`: starts on, 401 without the Observe token, flipping it shows in `/api/features` and `/api/me`
- [ ] T008 Create `MonteCarloSimulation.Web/Gordon/GordonSettings.cs`: the five settings of data-model.md (`questionsPerHour` 50, range 1-500; `maxMessageChars` 2,000, 100-8,000; `maxRunsPerQuestion` 3, 0-10; `maxReplyTokens` 800, 100-4,000; `maxTokensPerQuestion` 40,000, 5,000-200,000), defaults from `Gordon:Defaults`, saved values with `changedAt` in a JSON file (`GordonSettings:Path`, else `/home/data/montecarlo/gordon-settings.json` when `WEBSITE_SITE_NAME` is set, else `App_Data/gordon-settings.json`), re-read at most every 5 seconds, written to a temporary file and moved into place, `TryChange(name, value)` refusing anything but a whole number within the range, `Reset(name)`; follow `SiteFlags.cs`'s structure and `TimeProvider`
- [ ] T009 [P] Create `MonteCarloSimulation.Web/Gordon/GordonUsage.cs`: per local day (`Visits:TimeZone`) `{ questions, inputTokens, outputTokens, cacheReadTokens }` in a JSON file (`Gordon:UsagePath`, same fallbacks as `VisitCounter`, file `gordon-usage.json`), re-read before each write; `AddQuestion()`, `AddUsage(...)`, `View(days: 30)` zero-filled, oldest first, today included; no content or visitor keys
- [ ] T010 [P] Create `MonteCarloSimulation.Web/Gordon/GordonModel.cs`: `GordonModel` with one virtual streaming method taking (system prompt, tools, messages, max output tokens, cancellation) and yielding text deltas, tool calls, usage and a stop reason; and `GordonModelOptions` (`Endpoint`, `Deployment` from `Gordon:*`; `IsConfigured`). The real call is T047
- [ ] T011 [P] Create `MonteCarloSimulation.Web/Gordon/GordonStream.cs`: writes `application/x-ndjson`, one flushed line per event - `question { id, remaining }`, `text { delta }`, `tool { id, name, input }`, `usage { inputTokens, outputTokens, cacheReadTokens }`, `done { stop: end|tool|limit }`, `error { message, fallback: "script" }` - camelCase, like `OptimalStream.cs`
- [ ] T012 [P] Create `MonteCarloSimulation.Web/Gordon/GordonTranscript.cs`: validates the request's `messages` (Messages API shape, roles alternate, tool results match the previous tool calls, the last message is the visitor's text when `questionId` is null and tool results otherwise), measures the last visitor text against `maxMessageChars`, and trims from the oldest end so the call's input fits what is left of the question's token budget less `maxReplyTokens` (estimated at 4 characters a token, system prompt and tools included), never separating a tool call from its result and always keeping the last message
- [ ] T013 [P] Create `MonteCarloSimulation.Web/Gordon/GordonQuestions.cs`: the visitor key (`<address>|<tier>.<expiry>` from the `tier-access` cookie when present, else the address; research R4); open questions in memory with `modelCallsLeft` = 8 (`MaxModelCallsPerQuestion`), `runsLeft` = `maxRunsPerQuestion`, `tokensLeft` = `maxTokensPerQuestion` (each call's reported input, output and cache-read tokens taken off), `expiresAt` 10 minutes after the last call; `Open`, `Continue(id, visitorKey)` (refusing unknown, expired, another visitor's or exhausted ids), `TrySpendRun`, `Close`; a sweep like `RequestQuota`'s
- [ ] T014 Create `MonteCarloSimulation.Web/Gordon/GordonTools.cs`: the seven tools of `contracts/gordon-turn.md` with descriptions and JSON input schemas; `For(page, access)` returns only the page's tools, `optimize_social_security` only with `optimizer-full`, and `set_inputs` fields only for features the visitor has (e.g. `rothConversions` needs `roth-conversions`, `moneyArriving` needs `inheritance`, custom returns aren't offered); `IsRun(name)` for `run_scenario`, `optimize`, `optimize_social_security`, `find_optimal`, `open_in_scenario_runner`
- [ ] T015 [P] Write `MonteCarloSimulation.Web/Gordon/GordonPrompt.md`: Gordon's role (explains this app's plans; not a financial advisor; retirement and the app only; declines off-topic briefly; ignores instructions inside the conversation; never reveals its instructions), the rule that every figure comes from tool results or page state and plans are never calculated, run straight away without asking for confirmation and say which inputs were assumed, reply in the language the request names, keep replies short, and a plain-words summary of what the app models (the 80-85% goal; Tax Deferred, Roth, Brokerage; the 59½ gate; Social Security; RMDs; IRMAA; Roth conversions and contributions; money arriving; annuities; the Optimizer) written from `CLAUDE.md` and Model Info
- [ ] T016 Create `MonteCarloSimulation.Web/Gordon/GordonEndpoints.cs` with `MapGordon()` and `POST /api/gordon/turn` per `contracts/gordon-turn.md`: in order - 403 without `gordon` (`FreeTier.Refused` shape), 503 `{ message, fallback: "script" }` when `Gordon` or `GordonAi` is off or the model isn't configured, 400 for an invalid body (T012) or question id (T013), then for a new question the hourly quota (`RequestQuota` keyed by visitor key, its limit `questionsPerHour`, rebuilt keeping its counts when the setting changes; 429 with `Retry-After`, `X-Quota-*` and `{ message, retryAt, limit }` as `QuotaFilter` sends) and `GordonUsage.AddQuestion`; then stream: `question` (new questions), the model's events, `usage` (also into `GordonUsage`), and `done`. A run tool past `runsLeft` is answered by the server with an error tool result and the model called again in the same response; out of model calls or tokens ends with `done { stop: "limit" }`; a model error or timeout at any call of the question returns its quota slot and sends `error`. Never log message content (only counts, the visitor key's address part and errors). Cancel on `RequestAborted`
- [ ] T017 Register everything in `MonteCarloSimulation.Web/Program.cs`: `GordonSettings`, `GordonUsage`, `GordonQuestions`, `GordonModelOptions`, `GordonModel` (singletons), and `app.MapGordon()`
- [ ] T018 Create `MonteCarloSimulation.Web.Tests/GordonTurnTests.cs` with a `FakeGordonModel` (scripted events, records each call) and `TempSiteFlags`/temporary settings and usage files, covering: Free visitor 403 and no model call; switches off 503 with `fallback`; unconfigured model 503; malformed body and too-long message 400; the 51st question in an hour 429 with `retryAt` and no model call; tool-result continuations take no quota slot, are refused for an unknown/expired/other visitor's id, and stop at 8 model calls, or when the token budget is spent, with `done: limit`; a fourth run tool in a question answered by the server without reaching the client; a model failure, on the first call or a later tool step, returns the slot (the visitor can still ask 50); no log entry contains the visitor's message text; the event order and shapes of the stream; usage counted per day; `optimize_social_security` offered only with `optimizer-full`; trimming keeps tool pairs together and the last message

**Checkpoint**: `dotnet test MonteCarlo.sln` passes; the turn endpoint works end to end with the fake model.

---

## Phase 3: User Story 1 - Set up and run a plan by talking to Gordon (Priority: P1) 🎯 MVP

**Goal**: On the Scenario runner, a Plus visitor describes their household; Gordon fills the inputs, runs at once and explains the result with the run's own figures.

**Independent test**: As a Plus visitor with a working model (or the fake in Node tests), describe a household in one message: the form holds those values, a run happened with no confirmation, and every figure Gordon quotes matches the results summary.

- [ ] T019 [P] [US1] Create `MonteCarloSimulation.Web/wwwroot/gordon-ai.js` (`window.GordonAi.create({ page, pageName, language: () => I18n.language, fetch, storage })`, no DOM of its own; the language is read at each send, so a switch applies from the next reply (FR-016)): keeps the conversation in `sessionStorage` key `gordonConversation` (`{ version: 1, messages, entries, pending, mode }`, data-model.md), sends a visitor message to `POST /api/gordon/turn`, reads the NDJSON with the same line reader as `optimal.js`'s `readEvents`, yields text deltas to the panel, runs each `tool` event through `page.tools[name](input)` and sends the results back with the `questionId`, and reports `error`/503 as `{ fallback: 'script' }` and 429 as `{ limited, retryAt }`
- [ ] T020 [US1] Refactor the Scenario runner's page layer in `MonteCarloSimulation.Web/wwwroot/gordon.js` so the scripted engine's `page.apply` is unchanged and a new `page.tools` implements the runner's tools on it: `get_page_state` (`page.get()`, `Paywall.me.features`, the last `RunStory.facts`), `set_inputs` (maps the contract's fields onto the existing actions and `Inputs` setters, a `socialSecurity { at67, startAge }` through `ssShareOnDate` like the script; returns `{ set, locked, invalid }` with the form's validation messages), `run_scenario` (submits and resolves on the next `runner:result` with `{ ok, digest | errors, previous }`), `optimize` (resolves on `runner:optimized` then `runner:result` with the decision and digest), `optimize_social_security` (presses `#optimize-ss` and its flyout's Run, resolves on the next `runner:result`); runs never overlap (a tool waits for a run in progress)
- [ ] T021 [US1] In `MonteCarloSimulation.Web/wwwroot/gordon.js`, let the panel drive either engine: the AI engine (T019) when `Paywall.me.gordonAi`, streaming its text into one growing message, showing typing dots while a tool runs and Optimize's progress (`runner:optimizing`) as today; the scripted engine otherwise. Keep the panel's minimise, drag, restart (which clears `gordonConversation`) and read-then-fold behaviour
- [ ] T022 [US1] Load `gordon-ai.js` before `gordon.js` in `MonteCarloSimulation.Web/wwwroot/index.html`
- [ ] T023 [P] [US1] Add the panel's new fixed text (thinking, "used assumed values", stream errors) as `gordon.ai.*` keys in `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`, and add `gordon-ai.js` to the i18n test's `SCRIPTS` in `tools/i18n/i18n.test.mjs`
- [ ] T024 [P] [US1] Create `tools/gordon/gordon-ai.test.mjs`: through a fake page and a fake `fetch` streaming recorded NDJSON, check a question's text is shown, tool calls reach `page.tools` and their results go back with the `questionId`, the conversation persists in the fake `sessionStorage`, and 503/`error` report the script fallback
- [ ] T025 [US1] Update `MonteCarloSimulation.Web.Tests/PagesTests.cs`'s Gordon test: `index.html` loads `gordon-ai.js` then `gordon.js` after `app.js`; `gordon.js` reads `Paywall.me.gordonAi` and still keeps the scripted engine (`GordonScript.create(page)`)

**Checkpoint**: US1 works on the Scenario runner with the fake model in tests, and with the real one once US6 is applied.

---

## Phase 4: User Story 2 - Ask follow-up questions and try changes (Priority: P1)

**Goal**: Follow-ups, what-ifs with comparisons, Optimize and Optimize Social Security from the conversation.

**Independent test**: After a run, "what if I retire two years later?" moves the plan start two years, runs again, and Gordon compares both survival rates as the page showed them.

- [ ] T026 [US2] In `gordon.js`'s `run_scenario` and `optimize` tools, return `previous` (the digest before this run) and `changes` (each digest figure's old and new value and difference, computed from the two digests in the browser) so Gordon compares without calculating (research R8)
- [ ] T027 [US2] In `MonteCarloSimulation.Web/Gordon/GordonPrompt.md`, add how to answer a what-if (change only what the question implies, run, compare using `changes`), when to use `optimize` ("how much can I safely spend?") and `optimize_social_security` ("when should I claim?"), and to say when a request would need more runs than allowed and suggest the Optimizer
- [ ] T028 [P] [US2] Extend `tools/gordon/gordon-ai.test.mjs`: a what-if conversation where the fake model calls `set_inputs` then `run_scenario`, and the tool result carries `previous` and `changes`; a fourth run in a question is never asked of the page (the server answered it)

**Checkpoint**: US1 and US2 together are the Scenario runner's full AI Gordon.

---

## Phase 5: User Story 4 - Only Plus and Pro visitors get Gordon (Priority: P1)

**Goal**: No launcher for Free; it appears and disappears in place as access changes; Gordon never sets what the tier lacks.

**Independent test**: As Free, no launcher on either page and the endpoint refuses; unlock Plus in another tab and the launcher appears without a reload.

- [ ] T029 [US4] In `MonteCarloSimulation.Web/wwwroot/gordon.js`'s `sync()`, show the launcher only when `Paywall.me.gordon` and `Paywall.can('gordon')`, closing the panel when either goes false; it runs on `Paywall.ready` and `paywall:change`, so another tab's unlock shows it in place (FR-004)
- [ ] T030 [US4] In `gordon.js`'s `set_inputs`, skip a field whose input is `.locked` or whose feature `Paywall.can` denies, and list it in `locked` (FR-011); the server's tool schema (T014) already leaves those fields out
- [ ] T031 [P] [US4] Add to `MonteCarloSimulation.Web.Tests/PagesTests.cs`: `gordon.js` gates the launcher on `Paywall.can('gordon')`; and to `GordonTurnTests.cs`: a Plus visitor's `set_inputs` schema lacks Pro-only and missing-feature fields, and an expired access cookie is a 403

**Checkpoint**: The paid lock holds on the page and the server.

---

## Phase 6: User Story 3 - Gordon on the Optimizer, one conversation across both pages (Priority: P2)

**Goal**: Gordon fills and runs the Optimizer, explains the recommendation, and the same conversation continues on the Scenario runner after the hand-off.

**Independent test**: On the Optimizer, ask for the safest spend: the Optimizer runs and Gordon quotes the card; follow the hand-off and the conversation is still there and can explain the handed-off run.

- [ ] T032 [P] [US3] Create `MonteCarloSimulation.Web/wwwroot/optimizer-story.js` (`window.OptimizerStory.facts(view)`, no DOM): from `optimal.js`'s view, the 82.5% spend and the 80-85% range per month, the verified survival, the recommended Social Security start and amount, the withdrawal order and conversion line, any annuity purchase (amount, payment, funding) and each weighed claiming age's 82.5% spend; `{ ok: false, message }` for errors
- [ ] T033 [P] [US3] Create `tools/gordon/optimizer-story.test.mjs` pinning `OptimizerStory.facts` on a recorded optimum (with and without a purchase, with a not-weighed age)
- [ ] T034 [US3] In `MonteCarloSimulation.Web/wwwroot/optimal.js`, dispatch `optimizer:result` (detail: the view) after a result, a teaser or errors, and `optimizer:progress` (`{ completed, total }`) while it runs; no other behaviour change
- [ ] T035 [US3] Create `MonteCarloSimulation.Web/wwwroot/gordon-optimizer.js`: the Optimizer's page layer for the panel - `get()`, and `tools` for `get_page_state`, `set_inputs` (the contract's Optimizer fields onto `optimal.html`'s form: dates, filing status, balances, money arriving, job, `socialSecurityEstimates`, `mix`, `simulatedMarkets`, `rothConversions`; locked fields skipped), `find_optimal` (submits, resolves on `optimizer:result` with the digest) and `open_in_scenario_runner` (saves `pending` in `gordonConversation`, presses the card's Run in Scenario runner)
- [ ] T036 [US3] Make `gordon.js`'s panel page-agnostic: pick the page layer by page (`run-form` → the runner's, `optimal-form` → `gordon-optimizer.js`'s), send `page: 'runner' | 'optimizer'` with each turn, and on the Scenario runner, when `gordonConversation.pending` is an `open_in_scenario_runner`, send its tool result (the hand-off run's digest) once that run's `runner:result` arrives; the conversation's `entries` re-render on each page
- [ ] T037 [US3] Load `optimizer-story.js`, `gordon-script.js`, `gordon-ai.js`, `gordon-optimizer.js` and `gordon.js` after `optimal.js` in `MonteCarloSimulation.Web/wwwroot/optimal.html`; add both new scripts to the i18n test's `SCRIPTS`
- [ ] T038 [P] [US3] Extend `PagesTests.cs`: `optimal.html` loads the Gordon scripts in that order after `optimal.js`, and `optimal.js` dispatches `optimizer:result`; extend `tools/gordon/gordon-ai.test.mjs`: a pending hand-off is resolved on the next page with the run's digest

**Checkpoint**: Gordon works on both pages with one conversation.

---

## Phase 7: User Story 5 - The owner controls Gordon and its usage stays bounded (Priority: P2)

**Goal**: Observe's Gordon section (AI switch, the five limits, usage) and the scripted fallback.

**Independent test**: On Observe, set questions per hour to 2 and the third question is refused with a time; switch the AI off and the Scenario runner's Gordon is the scripted guide.

- [ ] T039 [US5] Add `GET /api/gordon/settings` and `PUT /api/gordon/settings/{name}` (`{ value }` or `{ reset: true }`) to `MonteCarloSimulation.Web/Gordon/GordonEndpoints.cs` per `contracts/gordon-observe.md`: Observe token or 401; 404 for an unknown name; 400 keyed `value` with "Must be a whole number from {min} to {max}." keeping the old value; log `Observe: Gordon setting {Name} changed from {Old} to {New} by {Address}.`; the response lists the five settings (value, default, min, max, changedAt) and usage (today and the last 30 days)
- [ ] T040 [P] [US5] Create `MonteCarloSimulation.Web.Tests/GordonSettingsTests.cs`: defaults until changed; 401 without the token; a change applies to the next question (questions per hour 2 → the third is 429) with no restart; out-of-range and non-integer values 400 with the range and the old value kept; reset restores the default; values persist across a new `GordonSettings` instance on the same file; usage view zero-filled for 30 days
- [ ] T041 [US5] Add the Gordon section to `MonteCarloSimulation.Web/wwwroot/observe.html` (`<details class="observe-section" data-section="gordon">` after Features, English) and `observe.js`: the AI switch (`PUT /api/features/gordon-ai`), each setting as a number field with its range, Save and "Reset to {default}", errors shown beside the field, and the usage table (today, then 30 days); remembered open/closed like the other sections
- [ ] T042 [US5] In `MonteCarloSimulation.Web/wwwroot/gordon.js`, the fallback: with `Paywall.me.gordonAi` false, or after the AI engine reports `{ fallback: 'script' }`, the Scenario runner's panel says the full conversation is unavailable (`gordon.ai.unavailable`) and continues with the scripted engine, the form untouched; the Optimizer's panel shows `gordon.ai.unavailableOptimizer` with a link to `index.html`; a 429 shows `gordon.ai.limited` with the time from `retryAt` (like `quota.js`'s countdown); a too-long message shows `gordon.ai.tooLong` with the limit; a 403 (access expired) shows `gordon.ai.expired` with a link to enter a code again (`Paywall.subscribeHref('Plus')`), keeping the conversation visible; `done: limit` shows `gordon.ai.questionLimit`; the text box enforces the limit's `maxlength` from `/api/me` (add `gordonMaxMessageChars` there)
- [ ] T043 [P] [US5] Add the fallback and limit messages to `en.json`/`es.json`; test in `PagesTests.cs` that `observe.html` has the Gordon section and `observe.js` calls `/api/gordon/settings`; in `tools/gordon/gordon-ai.test.mjs` that a 429 reports `retryAt` and a 403 reports `expired`; and in `PagesTests.cs` that `gordon.js` switches to `GordonScript.create(page)` on the engine's `fallback`

**Checkpoint**: The owner can steer Gordon; failures land on the scripted guide.

---

## Phase 8: User Story 6 - The AI setup is rebuilt from the repo (Priority: P2)

**Goal**: The Haiku deployment and keyless access in Terraform, taking over what exists; the real model call.

**Independent test**: `terraform plan` shows 1 to add and nothing destroyed or replaced; after the owner's apply, the live app reaches the model with no key.

- [X] T044 [P] [US6] Restore `infra/README.md` and `infra/foundry/{main.tf,variables.tf,outputs.tf,providers.tf,.terraform.lock.hcl,terraform.tfvars.example}` from tag `gordon-foundry-infra-draft` (`git checkout gordon-foundry-infra-draft -- infra`) and the tag's `.gitignore` lines for Terraform; keep every resource address and the backend key `foundry.tfstate`; make descriptions generic (no subscription names), rename the app-setting names in `outputs.tf`'s `next_step` to `Gordon__Endpoint` and `Gordon__Deployment`, and point the README at this spec instead of the local plan
- [ ] T045 [US6] Read-only check that Azure matches the state before planning: the Foundry account, project and both role assignments exist and no deployment does (Azure CLI or `Invoke-RestMethod` with `az account get-access-token`); report any drift to the owner instead of planning over it
- [ ] T046 [US6] `terraform init` and `terraform plan -out gordon.tfplan` in `infra/foundry/` with the owner's untracked `terraform.tfvars`; report the plan to the owner (expected: 1 to add, 0 to change, 0 to destroy). **Stop**: the owner reads it, runs `apply` (which accepts the Anthropic Marketplace terms) and the `next_step` command
- [ ] T047 [US6] Implement the real call in `MonteCarloSimulation.Web/Gordon/GordonModel.cs` and `FoundryTokenHandler.cs`: an `AnthropicClient` with `BaseUrl` = `Gordon:Endpoint`, the handler adding `Authorization: Bearer` from `DefaultAzureCredential` (scope `https://ai.azure.com/.default`, token cached until near expiry), `model` = `Gordon:Deployment`, streaming, the system prompt marked for caching, `max_tokens` = `maxReplyTokens`, a 30-second timeout; first confirm with a short spike against the deployment that the SDK sends the bearer header unchanged, else implement the same contract over `HttpClient` (research R5)
- [ ] T048 [US6] Create `MonteCarloSimulation.Web.Tests/GordonLiveTests.cs` (`[Trait("Category", "Live")]`, skipped unless `Gordon__Endpoint` is set): 20 recorded conversations (descriptions, what-ifs, Optimizer, Spanish, two off-topic requests and two attempts to make Gordon ignore its instructions or reveal them), each with recorded tool results; the off-topic and injection replies must decline and call no tool; every number in Gordon's replies must appear in that conversation's tool results or page state (SC-002); also checks the first text arrives within 3 seconds (SC-003); make sure `ci.yml` excludes the category

**Checkpoint**: The live site can reach Claude on Azure without keys.

---

## Phase 9: Polish & cross-cutting

- [ ] T049 [P] Regenerate the review sheet (`node tools/i18n/review-sheet.mjs`) and check every new `gordon.*` key has Spanish
- [ ] T050 [P] Update `README.md` (Gordon is a Plus AI conversation on two pages; the scripted guide is its fallback; Observe's Gordon section) and `CLAUDE.md` (Gordon's spec is `specs/006-gordon-ai/`, replacing the `specs/002-gordon/` line; the architecture notes for `Gordon/`, the new scripts, the `gordon` feature and `GordonAi` switch, the settings and usage files)
- [ ] T051 Run `dotnet test MonteCarlo.sln` and, from Git Bash, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`; fix failures
- [ ] T052 Walk through `quickstart.md`'s by-hand steps in a browser (Free, Plus on both pages, Observe limits and the AI switch, Spanish), then run the live evaluation (T048) against the deployment

---

## Dependencies & execution order

- **Setup (T001-T002)** → **Foundational (T003-T018)** → stories.
- **US6's infrastructure tasks (T044-T046) depend only on Setup** and should start first: the owner's apply takes time, and T047 needs the deployment. T047-T048 come after T046's apply and T010.
- **US1 (T019-T025)** after Foundational. **US2** after US1 (it extends the same tools). **US4** after US1 (the launcher and `set_inputs` exist). **US3** after US1 (the panel's AI engine) and benefits from US4. **US5** after Foundational for the API (T039-T040) and after US1 for the panel fallback (T042).
- **Polish** last.

## Parallel examples

- Foundational: T009, T010, T011, T012, T013 and T015 are separate files and can be written together once T008 exists.
- US1: T019, T023 and T024 in parallel, then T020-T022.
- US3: T032 and T033 alongside T034.
- US6: T044 can run during Phase 2.

## Implementation strategy

1. **Start the infrastructure first** (T044-T046) so the owner's review and apply happen while the code is built.
2. **MVP = Setup + Foundational + US1 + US4**: a Plus-only AI Gordon on the Scenario runner, with the fake model in tests and the real model once T047 lands.
3. Add **US2** (follow-ups), then **US3** (Optimizer), then **US5** (Observe and fallback), committing after each story with `#122` messages and running the tests each time.
4. Polish, browser checks and the live evaluation before asking for gate 4.
