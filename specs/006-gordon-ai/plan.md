# Implementation Plan: Gordon, an AI conversation for Plus

**Branch**: `feature/122-gordon-ai` | **Date**: 2026-12-18 | **Spec**: [spec.md](spec.md) | **Issue**: #122

**Input**: Feature specification from `specs/006-gordon-ai/spec.md` (approved by the owner 2026-12-18)

## Summary

Plus and Pro visitors get Gordon as a Claude conversation on the Scenario runner and the Optimizer. The server relays one model turn at a time (`POST /api/gordon/turn`, streamed as NDJSON), enforcing the `gordon` feature, the owner's switches and limits, and bounding each question; the browser keeps the conversation in `sessionStorage` and runs Gordon's tools through the pages' own controls, so every figure comes from the existing run endpoints. Claude's Haiku model runs in the existing Foundry account on Azure, reached with the Web App's managed identity; `infra/foundry/` is restored from tag `gordon-foundry-infra-draft` on the same state, so its plan only adds the model deployment. The owner sets the limits and sees daily usage in a new Gordon section on Observe; the scripted guide is the fallback while the AI is off or failing. Decisions and alternatives: [research.md](research.md).

## Technical Context

**Language/Version**: C# 14 / .NET 10 (web app and tests); plain JavaScript (no build step); Terraform 1.16.x with `azurerm` ~> 4.0 and `azapi` ~> 2.0

**Primary Dependencies**: `Anthropic` 12.45.0 (already referenced), `Azure.Identity` (new, for `DefaultAzureCredential`), `Microsoft.FeatureManagement.AspNetCore` (existing switches)

**Storage**: No database. Conversation in the browser's `sessionStorage`; settings and daily usage in small JSON files on App Service's persistent `/home` share (the `SiteFlags`/`VisitCounter` pattern); quota and open questions in memory

**Testing**: xUnit (`MonteCarloSimulation.Web.Tests`, `WebApplicationFactory<Program>`, a fake `GordonModel`); `node --test` for the browser's tool runner (`tools/gordon/`); a `Live`-trait evaluation against the real deployment, skipped in CI; `terraform plan` reviewed by the owner

**Target Platform**: Azure App Service (Linux) for the app; Microsoft Foundry (eastus2) for the model; current desktop and mobile browsers

**Project Type**: Web application (ASP.NET Core minimal API + static pages) plus Terraform

**Performance Goals**: First words of a reply within 3 seconds of a question, or of a run's result, in 95% of questions (SC-003); runs take what they take today

**Constraints**: No keys or secrets anywhere (managed identity); no conversation content on the server; every number from the engine; a question's tokens capped by `maxTokensPerQuestion`; one App Service instance (in-memory quota, as today)

**Scale/Scope**: A demo-scale site: tens of Plus visitors a day; model capacity 25k tokens a minute (a rate cap, not a reservation); 2 pages, 7 tools, 5 settings, 1 new switch

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: still passes.*

| Principle | How the plan meets it |
|---|---|
| I. The goal decides | Gordon changes no model choice; it fills inputs and runs the app's own Optimizer for the 80-85% spend. No Strategy Lab rerun needed. |
| II. One engine | Gordon never calculates: tools run the existing endpoints through the pages, and digests are the pages' own (`RunStory.facts`, new `OptimizerStory.facts`). No financial math added anywhere. |
| III. Tested before it ships | Web tests with a fake model for every server rule, Node tests for the browser tool runner, page tests for the launcher and scripts, the live evaluation for SC-002, browser checks per quickstart. |
| IV. English and Spanish | Panel, limit, error and fallback text through `t()`/`data-i18n` with Spanish and the review sheet; Gordon answers in the page's language. Observe's Gordon section is English (Observe is an exception). |
| V. Paid features in one place | New feature `gordon` in `Features.All` and the Plus/Pro lists; the server refuses without it (403) before any model call; tools needing other features are offered only with them. |
| Infrastructure | Terraform under `infra/foundry/` with remote state; Claude runs `init`/`plan`, the owner reads it and runs `apply`. |
| Records | No keys, ids, subscription names or prices committed; usage reported in tokens. |
| Workflow | Spec-first in its own worktree and branch, owner gates, PR merged by the owner. |

No violations; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/006-gordon-ai/
├── spec.md
├── plan.md              # this file
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── gordon-turn.md     # POST /api/gordon/turn and the tools
│   └── gordon-observe.md  # settings, switch and usage endpoints, the Observe section
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
infra/
├── README.md                          # restored from the tag, generic wording; apply accepts the Marketplace terms
└── foundry/                           # restored from tag gordon-foundry-infra-draft: same addresses, same state key
    ├── main.tf  variables.tf  outputs.tf  providers.tf  .terraform.lock.hcl  terraform.tfvars.example

MonteCarloSimulation.Web/
├── Features.cs                        # + Features.Gordon ("gordon"), Flags.GordonAi
├── appsettings.json                   # + "gordon" in Plus and Pro; FeatureManagement.GordonAi; Gordon:Defaults
├── SiteFlagsEndpoints.cs              # + the gordon-ai switch
├── TierAccess.cs                      # /api/me + gordonAi
├── Program.cs                         # registrations; MapGordon()
├── MonteCarloSimulation.Web.csproj    # + Azure.Identity
└── Gordon/
    ├── GordonEndpoints.cs             # POST /api/gordon/turn; GET/PUT /api/gordon/settings
    ├── GordonModel.cs                 # the one virtual model call (streaming), AnthropicClient on Foundry
    ├── FoundryTokenHandler.cs         # DelegatingHandler: Entra bearer token from DefaultAzureCredential
    ├── GordonTools.cs                 # tool definitions per page and feature
    ├── GordonTranscript.cs            # validation and trimming to the question's token budget
    ├── GordonQuestions.cs             # open questions' budgets; visitor key
    ├── GordonSettings.cs              # the five settings: file store, defaults, ranges
    ├── GordonUsage.cs                 # daily counts file
    ├── GordonStream.cs                # NDJSON events
    └── GordonPrompt.md                # system prompt (embedded resource)

MonteCarloSimulation.Web/wwwroot/
├── gordon.js                          # panel + engines: AI (new) or script (fallback); runner page layer; launcher gate
├── gordon-ai.js                       # the AI engine: turn calls, stream reading, tool dispatch, sessionStorage
├── gordon-optimizer.js                # the Optimizer's page layer (get/set inputs, find_optimal, hand-off)
├── optimizer-story.js                 # OptimizerStory.facts(view): the Optimizer digest, no DOM
├── optimal.js                         # + 'optimizer:result' event
├── optimal.html  index.html           # script tags
├── observe.html  observe.js           # Gordon section: AI switch, settings, usage
├── styles.css                         # panel tweaks only, tokens reused
└── i18n/en.json  i18n/es.json         # gordon.* keys

MonteCarloSimulation.Web.Tests/
├── GordonTurnTests.cs                 # access, switches, quota, budgets, limits, stream, tools, trimming, fallback
├── GordonSettingsTests.cs             # settings API, ranges, reset, persistence, usage
├── GordonLiveTests.cs                 # Category=Live: SC-002 against the real deployment
└── PagesTests.cs  SiteFlagsTests.cs  TierAccessTests.cs   # updated for the feature, switch and pages

tools/gordon/
├── gordon-ai.test.mjs                 # the AI engine's tool dispatch through a fake page
└── optimizer-story.test.mjs
```

**Structure Decision**: The existing web project gains a `Gordon/` folder for the server side, and Gordon's browser code stays in `wwwroot` as plain scripts beside the scripted engine it falls back to. No new project: Gordon has no financial logic of its own to isolate, unlike the Optimizer.

## Delivery order

1. **Infrastructure:** restore `infra/` from the tag, check Azure against the state (read-only), `terraform plan` (expect 1 to add). The owner applies and sets the two app settings. The spike (research R5) runs once the deployment exists.
2. **Server:** feature, switch and settings, then the turn endpoint with a fake model and its tests, then the real `GordonModel`.
3. **Scenario runner:** the AI engine, tools and fallback (US1, US2, US4).
4. **Optimizer:** its page layer, digest and cross-page conversation (US3).
5. **Observe:** the Gordon section (US5), usage.
6. **Docs and languages:** Spanish, review sheet, README and CLAUDE.md (including Gordon's spec number), live evaluation, browser checks.

## Spec amendments made while planning

- **Optimizer fallback** (edge case added): the scripted guide exists only on the Scenario runner, so while the AI is off or failing, the Optimizer's panel shows a note linking to the Scenario runner's guided setup (research R10).
- **The scripted Plus offer** (Assumptions): it isn't removed; it's reachable only by Free visitors, who no longer see Gordon, and stays for a later Free Gordon (research R10).

## Complexity Tracking

None.
