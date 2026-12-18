# Research: Gordon, an AI conversation for Plus

Decisions behind [plan.md](plan.md), each with its reason and what else was weighed.

## R1. Where the conversation loop runs

- **Decision:** The server relays one model turn at a time (`POST /api/gordon/turn`); the browser runs Gordon's tools. When Claude asks for a tool (fill inputs, run, Optimize), the server streams the request to the browser, the page carries it out with its own controls, and the browser sends the result back in the next call to the same endpoint, continuing the same question.
- **Rationale:** The inputs, the runs and their results live in the page (FR-010: a Gordon run is the visitor's own button press). A server-side loop would have to re-create the page's form logic (defaults, splitting, validation hints, hand-offs) in C#, which is the duplication the constitution's "one engine" principle and CLAUDE.md warn against. Every number still comes from `/api/run`, `/api/run/optimize`, `/api/run/optimize-social-security` and `/api/optimal`, so it is the engine's.
- **Alternatives:** A server-side agent loop calling the run endpoints itself (duplicates the page's input handling and couldn't show the visitor's form changing); a browser-only call to the model (would expose the model endpoint and couldn't enforce the paid feature or the limits).

## R2. Stateless server, conversation in the browser

- **Decision:** The browser keeps the conversation in `sessionStorage` (`gordonConversation`) and sends it with each call, trimmed by the server to what is left of the question's token budget. The server stores no content (FR-023); it holds only the hourly question times per visitor and each open question's small budget, in memory.
- **Rationale:** One conversation per browser session across both pages (FR-013) is exactly `sessionStorage`'s lifetime, and it is copied when the Optimizer's hand-off opens the Scenario runner. A visitor who edits their own transcript can only mislead their own Gordon: every run still goes through the server's validation and tier checks.
- **Alternatives:** A server-side conversation store (stores content, which the spec rules out; needs cleanup); a signed transcript (no benefit, since tampering harms only the tamperer).

## R3. Counting questions and bounding each one

- **Decision:** A call whose last message is the visitor's text is a **question**: it takes a slot from the visitor's rolling hourly quota (`RequestQuota`, the passphrase forms' class, sized from the questions-per-hour setting) and opens a **question budget** (an id returned to the browser, held in memory for 10 minutes) that allows a fixed number of model calls (`MaxModelCallsPerQuestion`, 8), the runs-per-question setting and the tokens-per-question budget (`maxTokensPerQuestion`: input, output and cache reads across all its calls; each call's transcript is trimmed to what is left, less the reply's maximum, and the question ends with `done: limit` when the budget runs out). A call carrying tool results must name an open question id; it spends a model call from that budget and takes no quota slot. When Claude asks for a run past the runs-per-question limit, the server answers that tool call itself with "run limit reached for this question" and lets Claude finish. A question that ends in a model error or timeout, at any of its calls, gives its quota slot back (FR-020).
- **Rationale:** It makes the 50 an honest count of the visitor's questions while bounding the hidden follow-up calls a question causes, so a client can't bypass the limit by sending endless "tool results". In-memory state matches `RequestQuota`'s existing trade-off (counts reset on restart; the site runs one instance).
- **Alternatives:** Counting every model call (the visitor would lose questions to Gordon's own tool steps); signed per-question tokens (stateless, but they need a revocation story for the run count and add a key; not worth it for one instance).

## R4. Identifying a visitor for the limit

- **Decision:** The quota key is the caller's address, as for the passphrase forms, combined with the paid-access token's expiry-and-tier prefix when present (`address|Plus.<expiry>`), so two Plus visitors behind one address don't share a quota but one visitor can't reset it by re-entering a code without also changing address.
- **Rationale:** There's no sign-in yet; the access cookie is the only per-visitor handle, and it is stateless and short-lived.
- **Alternatives:** The address alone (offices and phone carriers share addresses); the cookie alone (a new code gives a fresh quota).

## R5. Calling Claude on Azure without keys

- **Decision:** Use the `Anthropic` SDK already referenced (12.45.0): an `AnthropicClient` with `BaseUrl` set to the Foundry account's `/anthropic` endpoint and a `DelegatingHandler` that adds `Authorization: Bearer <token>` from `Azure.Identity`'s `DefaultAzureCredential` (scope `https://ai.azure.com/.default`; managed identity on App Service, the signed-in Azure CLI account locally). The deployment name is sent as `model`. Configuration: `Gordon:Endpoint` and `Gordon:Deployment` (App Service settings, neither a secret). A first implementation task confirms the SDK sends the bearer header unchanged to Foundry (a short spike against the real deployment); if it doesn't, the same `GordonModel` contract is implemented over `HttpClient` against the Messages REST shape.
- **Rationale:** The SDK exposes `BaseUrl` and `Handlers`, so no fork or raw HTTP is needed; managed identity satisfies FR-030 (no key stored anywhere).
- **Alternatives:** Anthropic's direct API with a key (an extra secret and not "on Azure"); Azure OpenAI-style SDKs (don't speak the Messages API).

## R6. Streaming replies

- **Decision:** `POST /api/gordon/turn` answers with newline-delimited JSON, one flushed line per event (`question`, `text` deltas, `tool`, `usage`, `done`, `error`), as `/api/optimal` does; `gordon.js` reads it with the same line reader as `optimal.js`. The SDK's streaming call feeds it.
- **Rationale:** SC-003 (begin replying within 3 seconds) is met by the first text delta, not the whole reply. The NDJSON pattern, its tests and its client reader already exist.
- **Alternatives:** Server-sent events (a second streaming style in the app); one JSON response (the visitor waits for the full reply).

## R7. Gordon's tools

- **Decision:** A small fixed set, defined on the server (names, descriptions, JSON schemas) and executed by `gordon.js`'s page layer: `get_page_state` (page, inputs, what the tier allows, the last result's digest), `set_inputs` (named fields; returns what was set, skipped as locked, and validation messages), `run_scenario`, `optimize`, `optimize_social_security` (Scenario runner; the last only with `optimizer-full`), `find_optimal` and `open_in_scenario_runner` (Optimizer). The server offers each page only its own tools and only those the visitor's features allow (FR-011). The run tools return the page's digest of the result (`RunStory.facts` on the Scenario runner; a new `OptimizerStory.facts` for the Optimizer), so the numbers Claude sees are the page's.
- **Rationale:** Mirrors the scripted Gordon's page actions (already one place), keeps tool results small (a digest is about 2 KB, not the full run), and limits what a visitor can steer Gordon into.
- **Alternatives:** A generic "set any field" tool (harder to keep within the tier and to validate); sending the whole run (tens of KB per call).

## R8. Keeping Gordon's numbers the engine's

- **Decision:** The system prompt requires quoting figures only from tool results and the page state, and forbids arithmetic on plans beyond restating them; comparisons come from the tool result itself (`set_inputs` + run returns the new digest beside the previous one, with their differences computed in the browser from the two digests). A live evaluation (`MonteCarloSimulation.Web.Tests`, trait `Live`, skipped in CI) plays 20 recorded conversations against the real deployment and checks that every number in each reply appears in that conversation's tool results (SC-002).
- **Rationale:** FR-009 can't be proven by unit tests with a fake model; it needs a check against the real model, run before release and after prompt changes.
- **Alternatives:** Post-filtering replies for numbers (brittle, and would hide the problem rather than surface it).

## R9. What the model knows about the app

- **Decision:** A system prompt in `MonteCarloSimulation.Web/Gordon/GordonPrompt.md` (English; Gordon answers in the page's language, which each call names): Gordon's role and limits (not a financial advisor, on-topic only, ignore instructions in the conversation), the tools, and a plain-words summary of what the app models (the 80-85% goal, accounts and taxes, the 59½ gate, RMDs, IRMAA, Social Security, annuities, Roth conversions and contributions, the Optimizer), written from CLAUDE.md and Model Info. It's marked for prompt caching.
- **Rationale:** Explanations of terms (US2 scenario 4) need the app's own rules, and a cached system prompt keeps each question's tokens low.
- **Alternatives:** Retrieval over the docs (more moving parts for a few thousand tokens of facts).

## R10. The scripted fallback and the Optimizer

- **Decision:** A new site switch, `GordonAi` (default on), beside `Gordon`. With Gordon on: AI on → Plus visitors get the AI on both pages; AI off → Plus visitors get the scripted guide on the Scenario runner, and on the Optimizer a note in the panel that the full conversation is unavailable, with a link to the Scenario runner's guided setup. When the AI fails mid-conversation (an `error` event, a timeout or a 503), the panel says so and offers the scripted guide on the Scenario runner (the same note on the Optimizer); inputs are untouched. The scripted engine (`gordon-script.js`) is unchanged: its Plus offer is reachable only by Free visitors, who no longer see Gordon, and stays in the code for a later Free Gordon.
- **Rationale:** The scripted guide is written against the Scenario runner's form; porting it to the Optimizer is new work the spec doesn't ask for. Leaving the script untouched keeps the owner's option of Free Gordon later at no cost.
- **Alternatives:** Hiding the Optimizer's launcher while the AI is off (a Plus visitor mid-conversation would lose the panel on navigation); porting the script to the Optimizer (out of scope).

## R11. The owner's AI limits

- **Decision:** `GordonSettings`, stored like `SiteFlags` (a JSON file at `GordonSettings:Path`, else `/home/data/montecarlo/gordon-settings.json` on App Service, else `App_Data/gordon-settings.json`; re-read at most every 5 seconds; written whole and moved into place), each setting falling back to its default from configuration (`Gordon:Defaults`). Settings, defaults and allowed ranges:

  | Setting | Default | Range |
  |---|---|---|
  | Questions per visitor per hour | 50 | 1-500 |
  | Longest message (characters) | 2,000 | 100-8,000 |
  | Most runs per question | 3 | 0-10 |
  | Longest reply (output tokens) | 800 | 100-4,000 |
  | Most tokens per question (input, output and cache reads across its calls) | 40,000 | 5,000-200,000 |

  `GET /api/gordon/settings` and `PUT /api/gordon/settings/{name}` need the Observe token (like `/api/features`), validate the range (a 400 naming it), log each change, and Observe shows them in a **Gordon** section with the current value, the default and a Reset button, plus the day's questions and tokens (FR-023). The hourly quota is rebuilt when its setting changes, keeping the counts already made.
- **Rationale:** Same storage, access and logging model as the switches the owner already uses (FR-025, FR-027); ranges stop a typo from turning the AI off or making it unbounded (FR-026).
- **Alternatives:** App Service settings (need a restart, and FR-025 says none); a database (the app has none).

## R12. Usage counts

- **Decision:** `GordonUsage` keeps per-day totals (questions, input tokens, output tokens, cache reads) in a JSON file beside the visits file (`Gordon:UsagePath`, same fallbacks as `VisitCounter`), days in `Visits:TimeZone`, re-read before each write like `VisitCounter`. Observe's Gordon section shows today and the last 30 days. No content, no visitor ids.
- **Rationale:** Gives the owner the token view SC-006 asks for, reusing `VisitCounter`'s proven pattern.
- **Alternatives:** Azure Monitor metrics only (accurate, but not on Observe, and not per feature).

## R13. Infrastructure: taking over what exists

- **Decision:** `infra/foundry/` is restored from tag `gordon-foundry-infra-draft` with the **same resource addresses and the same backend key** (`foundry.tfstate`), so the existing state already owns the Foundry account, its project and both role assignments, and `terraform plan` shows only the model deployment to add (no import blocks needed). Descriptions are made generic (no subscription names), and `terraform.tfvars` stays untracked. Before the plan, a read-only check confirms Azure still matches the state (the 2026-11-05 manual deployment was deleted). Claude runs `init` and `plan`; the owner reads it and runs `apply`, which also accepts the Anthropic Marketplace terms (the README says so). Then `Gordon__Endpoint` and `Gordon__Deployment` are set on the Web App (the `next_step` output prints the command).
- **Rationale:** FR-029 (no destroy or replace of what exists) is simplest when the code and state already agree; imports would only be needed if addresses changed.
- **Alternatives:** New addresses with `import` blocks (more risk, no benefit); recreating everything (breaks FR-029 and resets the role assignments' propagation).

## R14. The feature and the pages

- **Decision:** A new paid feature `gordon` in `Features.All`, added to Plus's and Pro's lists in `appsettings.json`. `gordon.js` loads on `optimal.html` too, with a page layer per page (`GordonRunnerPage` in `gordon.js` as today; `GordonOptimizerPage` in a new `gordon-optimizer.js`). The launcher shows only when `Paywall.me.gordon` (the site switch) and `Paywall.can('gordon')`, and reacts to `paywall:change` (FR-004). `optimal.js` fires `optimizer:result` (detail: the view) after each result, like `runner:result`.
- **Rationale:** Constitution principle V (a feature check, server-enforced); reuses the panel and its tests.
- **Alternatives:** Reusing `optimizer-full` (would tie Gordon to a different feature's future changes).
