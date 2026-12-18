# Data model: Gordon, an AI conversation for Plus

Nothing here is a database table: the app has none. Each entity says where it lives.

## Conversation (browser, `sessionStorage` key `gordonConversation`)

| Field | Type | Notes |
|---|---|---|
| `version` | number | 1 |
| `messages` | array | The Messages API transcript: `{ role: 'user' \| 'assistant', content }`, tool calls and tool results included. Sent with each turn; the server trims it from the oldest end to fit what is left of the question's token budget, never splitting a tool call from its result. |
| `entries` | array | What the panel shows: `{ who: 'visitor' \| 'gordon', text, page }`, plus run markers. Rebuilt on each page from here. |
| `pending` | object or null | A tool call waiting across a page change: `{ questionId, toolUseId, name }` (only `open_in_scenario_runner`, whose result is sent after the Scenario runner's hand-off run). |
| `mode` | `'ai'` \| `'script'` | Which engine the panel is on; `script` after a fallback. |

Ends with the browser session (FR-013). The restart button clears it.

## Question (server memory, `GordonQuestions`)

| Field | Type | Notes |
|---|---|---|
| `id` | string | Random, returned in the `question` event. |
| `visitorKey` | string | See below; a continuation from another visitor is refused. |
| `modelCallsLeft` | int | Starts at `MaxModelCallsPerQuestion` (8). |
| `runsLeft` | int | Starts at the runs-per-question setting. |
| `expiresAt` | time | 10 minutes after the last call. |
| `tokensLeft` | int | Starts at `maxTokensPerQuestion`; each model call's input and output tokens (cache reads included) are taken off. |

State transitions: **opened** (a visitor message took a quota slot) → **continued** (each tool-result call, while calls and tokens are left) → **closed** (Claude's reply ends without a tool call, the calls or tokens run out, or it expires) or **failed** (a model error or timeout at any step: its quota slot is returned, FR-020).

## Visitor key

`<caller address>|<tier-access token's tier and expiry>` when the access cookie is present, else the address alone. Used for the hourly quota and to tie a question to its continuations.

## Hourly question quota (server memory)

The existing `RequestQuota` (rolling window of one hour), keyed by visitor key, its limit the questions-per-hour setting. Rebuilt with the counts it holds when the setting changes.

## Gordon settings (server file `gordon-settings.json`)

| Name (API) | Meaning | Default | Range |
|---|---|---|---|
| `questionsPerHour` | Questions per visitor per rolling hour | 50 | 1-500 |
| `maxMessageChars` | Longest visitor message | 2,000 | 100-8,000 |
| `maxRunsPerQuestion` | Runs (scenario, Optimize, Optimize Social Security, Find optimal) per question | 3 | 0-10 |
| `maxReplyTokens` | Output tokens per model call | 800 | 100-4,000 |
| `maxTokensPerQuestion` | Tokens one question may use across all its model calls (input, output and cache reads) | 40,000 | 5,000-200,000 |

Each saved value has `changedAt`; an unsaved one is its default from `Gordon:Defaults`. Whole numbers only; out-of-range values are refused and the old value kept.

## Site switches (existing `site-flags.json`)

`Gordon` (existing, default on): shows Gordon at all. `GordonAi` (new, default on): the AI conversation, else the scripted fallback.

## Daily usage (server file `gordon-usage.json`)

Date (local day in `Visits:TimeZone`) → `{ questions, inputTokens, outputTokens, cacheReadTokens }`. No content, no visitor keys. Observe shows today and the last 30 days.

## Digests (browser)

- **Run digest:** `RunStory.facts(view)` (existing): survival, ending-balance percentiles, the typical and weakest markets with their shortfalls, plus the inputs that produced it.
- **Optimizer digest:** `OptimizerStory.facts(view)` (new, `optimizer-story.js`, no DOM): the 82.5% spend and the 80-85% range per month, the verified survival, the recommended Social Security start and amount, the withdrawal order and conversion line, any annuity purchase, and each weighed claiming age's spend; a Free-shaped teaser never reaches Gordon (Gordon is Plus-only).
- Both are what the visitor's tier may see (FR-012): the page already received only that.
