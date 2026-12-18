# Contract: `POST /api/gordon/turn`

One model turn of Gordon's conversation. Plus feature `gordon`; the site switches `Gordon` and `GordonAi` both on.

## Request (JSON)

```json
{
  "page": "runner",
  "language": "en",
  "questionId": null,
  "messages": [ { "role": "user", "content": "I'm 58, married..." } ]
}
```

- `page`: `runner` or `optimizer`; decides which tools are offered.
- `language`: `en` or `es`; Gordon replies in it.
- `questionId`: null for a new question (the last message is the visitor's text); the id from the `question` event when the last message carries tool results.
- `messages`: the transcript, Messages API shape. The server checks it is well formed and trims it, oldest first, to what is left of the question's `maxTokensPerQuestion` budget less `maxReplyTokens`.

## Refusals (before any model call)

| Status | When | Body |
|---|---|---|
| 403 | Visitor lacks `gordon` | `{ message }` (`FreeTier.Refused` shape) |
| 503 | `Gordon` or `GordonAi` off, or `Gordon:Endpoint` unset | `{ message, fallback: "script" }` |
| 400 | Malformed body, unknown page or language, last message too long (`maxMessageChars`), or a `questionId` that is unknown, expired or another visitor's, or whose tool results don't answer exactly the tools Gordon is waiting on (each continuation is accepted once) | validation problem, keyed by field. A question out of model calls or tokens isn't an error: its next turn is a 200 whose stream is `done` with `stop: limit` |
| 429 | New question past `questionsPerHour` | `{ message, retryAt, limit }` with `Retry-After` and the `X-Quota-*` headers, as `QuotaFilter` sends |

## Response: `application/x-ndjson`, one flushed line per event

| Event | Fields | Meaning |
|---|---|---|
| `question` | `id`, `remaining` | First line of a new question: its id and the questions left this hour. |
| `text` | `delta` | Part of Gordon's reply. |
| `tool` | `id`, `name`, `input`, optional `result` | Claude asks the page to run a tool; the browser answers in the next call with a `tool_result` for `id`. |
| `usage` | `inputTokens`, `outputTokens`, `cacheReadTokens` | This model call's use (also added to the daily counts). |
| `done` | `stop`: `end` \| `tool` \| `limit` | `end`: the reply is complete. `tool`: waiting for tool results. `limit`: the question's model calls or tokens ran out (the panel says so). |
| `error` | `message`, `fallback`: `"script"` | The model failed or timed out; no further lines. The question's quota slot is returned (FR-020). |

A run tool requested past `maxRunsPerQuestion` is answered by the server: its `tool` event carries a `result` (an error saying the run limit was reached), which the browser sends back as that tool's result without running anything.

## Tools offered

| Tool | Pages | Feature needed | Input | Result (from the browser) |
|---|---|---|---|---|
| `get_page_state` | both | - | none | `{ page, inputs, allowed: [features], lastResult: digest \| null }` |
| `set_inputs` | both | - | named fields (per page, below) | `{ set: [names], locked: [names], invalid: { name: message } }` |
| `run_scenario` | runner | - | none | `{ ok, digest \| errors, previous: digest \| null }` |
| `optimize` | runner | - | none | `{ ok, decision: { monthlySpend, socialSecurityStart, socialSecurityMonthly, annuities }, digest }` |
| `optimize_social_security` | runner | `optimizer-full` | `{ at62?, at67?, at70? }` | `{ ok, chosenStart, changed, survivorsBefore, survivorsAfter, digest }` |
| `find_optimal` | optimizer | - | none | `{ ok, digest \| errors }` |
| `open_in_scenario_runner` | optimizer | - | none | sent after the hand-off run: `{ ok, digest }` |

`set_inputs` fields: Scenario runner - `birthdate`, `planStartDate`, `filingStatus`, `horizonYears`, `iterations`, `taxDeferred`, `roth`, `brokerage`, `moneyArriving` (up to 3 `{ amount, yearsAfterStart, kind }`), `job` (`{ monthlyGross, endDate }` or null), `socialSecurity` (`{ monthly, startDate }` or `{ at67, startAge }`), `mix` (`{ stocks, bonds, cash }`), `monthlySpending`, `rothConversions`. Optimizer - the same minus `iterations`, `monthlySpending` and `socialSecurity`, plus `socialSecurityEstimates` (`{ at62, at67, at70 }`) and `simulatedMarkets` (500, 333 or 167). A field whose feature the visitor lacks isn't in the schema; one the page has locked comes back in `locked`.
