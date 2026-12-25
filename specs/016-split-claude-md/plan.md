# Implementation Plan: Split CLAUDE.md into a short index plus per-area docs

**Branch**: `feature/140-split-claude-md` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

**Input**: the approved spec, `specs/016-split-claude-md/spec.md` (minimal scope), and the Architect's notes for the planner (2026-12-24). Decisions and what was verified: [research.md](research.md). How to check the result: [quickstart.md](quickstart.md).

## Summary

The root `CLAUDE.md` becomes a short index (what the app is, the goal, the commands, the working rules, a map, two defined terms and the rule for where documentation goes), and every other passage moves, as written, into one of ten committed area documents under a new root folder, `areas/`. Area documents load only when an agent opens them; nothing imports them (verified: research.md R1). Rules that one area documents and another must follow keep one home, with a one-line pointer in each other area's document. Every rewording is listed in `specs/016-split-claude-md/rewordings.md`. The constitution, the `/feature` skill and the two reviewer agents get their references to `CLAUDE.md` extended to the area documents. Docs only: no app code, test, workflow or script changes.

**Coding starts only after #138 (delegated gates) and #139 (more tab columns) merge**, since both edit `CLAUDE.md` (and #138 the constitution and the skill). So this plan assigns content by heading and bullet lead-in, never by line number; the first task (T001) merges `origin/master`, and the second (T002) re-derives the assignment and the pointing-file set from `master` as it is then. The orchestrator reruns the decision reviewer's analyze after T002, before T003 (Sequencing below).

## Technical Context

**Language/Version**: Markdown (GitHub-flavoured). Scripts for building and checking, in the scratch folder `C:/src/MonteCarlo-140-scratch`: Node.js (already used by the repo's `node --test` suites), run from Git Bash, not committed

**Primary Dependencies**: none new

**Storage**: files in the repo: `CLAUDE.md`, `areas/*.md` (new), the pointing files, `specs/016-split-claude-md/rewordings.md` (new)

**Testing**: SC-001 start-up byte count, SC-002 sentence comparison, SC-003 reference check, SC-004 allowed-files check and the encoding check, all scratchpad scripts (quickstart.md); plus the unchanged suites, `dotnet test MonteCarlo.sln -c Release` and (Git Bash) `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`, to show nothing else moved. No test reads `CLAUDE.md` (spec, Background), so none needs changing

**Target Platform**: Claude Code sessions started at the repo root (agents, sub-agents, the change-request handler's `claude -p`), and human readers on GitHub

**Project Type**: documentation and process files

**Performance Goals**: start-up context at most 25,000 bytes (SC-001), from 138,537

**Constraints**: text moves as written (FR-004's allowed edits only); every sentence in exactly one file; no `@` import or `.claude/rules/` file that would load an area document at start (FR-003); `docs/` stays local (FR-008); UTF-8 without a BOM and CRLF for new files, `CLAUDE.md` keeps no BOM and CRLF (FR-009); no prices or dollar costs in anything committed, `rewordings.md` included

**Scale/Scope**: one 138.5 KB file into an index of about 15-18 KB and ten area documents; four pointing files today (the constitution, `.claude/skills/feature/SKILL.md`, `.claude/agents/code-reviewer.md`, `.claude/agents/code-structure-reviewer.md`), plus any #138 adds

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|-----------|-------|--------|
| I. The goal decides | No model choice touched; the Goal section stays in the index word for word but for one cross-reference | Pass (n/a) |
| II. One engine | No code; the "single source of truth" text moves whole to `areas/engine.md` and the map names it | Pass (n/a) |
| III. Tested before it ships | Both suites run unchanged; the move itself is checked by the SC-001 to SC-004 scripts; nothing user-visible, so no browser check | Pass |
| IV. English and Spanish | No visible text; the i18n rule moves whole to `areas/i18n.md`, with pointers from every web area | Pass (n/a) |
| V. Paid features in one place | No code; the paid-tiers text moves whole to `areas/paid-tiers.md` (its two price figures deleted, as the owner's no-prices rule requires) | Pass |
| Records: no prices or dollar costs | The tier line's two price figures are deleted; `rewordings.md` elides them rather than quoting them | Pass |
| Development workflow: Spec Kit in its worktree; `docs/` local | Work in `C:\src\MonteCarlo-140-split-claude-md`; area documents in `areas/`, not `docs/` | Pass |
| Governance: constitution and `CLAUDE.md` agree | The constitution's preamble, agreement rule and any precedence rule (#138) are extended to the area documents, version raised by PATCH with Last Amended updated (spec, Clarifications) | Pass |

Re-checked after Phase 1: unchanged, no violations, so no Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/016-split-claude-md/
├── spec.md          # approved
├── plan.md          # this file
├── research.md      # decisions and what was verified
├── quickstart.md    # how to check the result
├── rewordings.md    # written during coding: every rewording (FR-004)
├── checklists/requirements.md
├── decisions.md     # the decision reviewer's A/B/C list
└── tasks.md         # /speckit-tasks
```

No `data-model.md` or `contracts/`: there are no entities or interfaces; the "contract" is the assignment rules, the pointer form and the map below.

### Files this change touches (repository root)

```text
CLAUDE.md                                   # becomes the index (no BOM, CRLF: kept)
areas/                                      # new folder, all new files UTF-8 no BOM, CRLF
├── engine.md
├── engine-model.md
├── engine-cash-flows.md
├── optimizer.md
├── strategy-lab.md
├── web.md
├── paid-tiers.md
├── gordon.md
├── i18n.md
└── agent-pipeline.md
.specify/memory/constitution.md             # pointing file (no BOM, CRLF today)
.claude/skills/feature/SKILL.md             # pointing file (no BOM, CRLF today)
.claude/agents/code-reviewer.md             # pointing file (no BOM, CRLF today)
.claude/agents/code-structure-reviewer.md   # pointing file (no BOM, CRLF today)
<any other pointing file #138 adds>         # e.g. a template naming CLAUDE.md
specs/016-split-claude-md/                  # tasks.md ticks, rewordings.md
```

**Structure Decision**: `areas/` at the root (research.md R2). The BOM states above are as of `cfd1ed0`; T002 re-checks them after the merge.

## Content assignment (by rule, not line number)

Each row names guide text by its heading or bullet lead-in. "Whole" means everything from that heading or lead-in to the next one of the same level, including anything #138, #139 or a later merge added inside it. Order inside each file follows the guide.

| Guide text | Goes to |
|------------|---------|
| `# CLAUDE.md` and its first line ("This file provides guidance ...") | index |
| `## What this is`, `## Goal`, `## Commands` (the code block, the test-project paragraph, the Windows gotcha), `## Git branch hygiene`, `## Spec Kit`, `## Deployment`: whole | index |
| Any other section #138 adds before `## Architecture` (a working rule) | index |
| `## Architecture` heading and its first sentence ("Eight projects in `MonteCarlo.sln` ...") | index (sentence reworded, R4 below) |
| Architecture bullet **`MonteCarloSimulation.Core`** | `areas/engine.md` |
| Architecture bullet **`MonteCarloSimulation.Web`**, from its start up to the lead-in **Agent pipeline** | `areas/web.md` |
| ... from **Agent pipeline** up to **Translations page**, and from **Translations page** up to **English/Spanish** | `areas/agent-pipeline.md` (two sections) |
| ... from **English/Spanish** up to the sentence `Elsewhere in this file, "the main page" means the Scenario runner.` | `areas/i18n.md` |
| ... that sentence | index, Terms (reworded, R5) |
| ... the rest of the bullet (today: "`PagesTests` pins this layout ..." and "The frontend never touches the input form ...") | `areas/web.md`, appended to the end of its `MonteCarloSimulation.Web` section |
| Architecture bullets **Shared inputs code**, **Run in Scenario runner**, **Shared links**, **Model Info page** | `areas/web.md`, one section each |
| Architecture bullet **`MonteCarloSimulation.Optimizer`** | `areas/optimizer.md` |
| Architecture bullet **Paid tiers** | `areas/paid-tiers.md` (the two price figures deleted, R7) |
| Architecture bullet **Gordon's guided setup** | `areas/gordon.md` |
| Architecture bullet **`MonteCarloSimulation.StrategyLab`** | `areas/strategy-lab.md` |
| A new Architecture bullet from a later merge | the area it describes; a new area gets a new `areas/` file and map row |
| `### Engine components (all internal to Core, one job each)`: whole | `areas/engine.md` |
| `### The retirement timeline (RetirementTimeline)`: whole | `areas/engine.md` |
| `### The simulation model (RunSimulator)` from its heading through the **Roth conversions** paragraph | `areas/engine-model.md` |
| The line `Cash-flow features layer on top of that:` and every bullet under it (today **Employment**, **Roth IRA contributions**, **Money arriving**, **Social Security**, **Required minimum distributions**, **Annuities**, **Medicare IRMAA**) | `areas/engine-cash-flows.md` (line reworded, R13) |
| The paragraph after those bullets, `A run "fails" the instant ...` | `areas/engine-model.md`, at its end |
| `### Result shape`, `### Intentional quirks — not bugs` (with its closing "These were flagged ..." sentence), `### Non-determinism`: whole | `areas/engine.md` |

## Layout of each area document

```text
# <Title>                       new heading; must not equal any guide heading (it would count twice)
## Rules from other areas       new; one pointer per line (Pointers below); omitted if none
## <section>                    one per moved section: the guide's own heading text, or the
                                bullet's lead-in as a new heading, its bold lead-in KEPT in the text
<moved text>
```

- Titles: `engine.md` "The engine: `MonteCarloSimulation.Core`"; `engine-model.md` "The engine: the simulation model"; `engine-cash-flows.md` "The engine: cash-flow features"; `optimizer.md` "The Optimizer"; `strategy-lab.md` "The Strategy Lab"; `web.md` "The web app"; `paid-tiers.md` "Free, Plus and Pro"; `gordon.md` "Gordon"; `i18n.md` "English and Spanish"; `agent-pipeline.md` "The agent pipelines".
- Section headings: `##` for every moved section (the guide's `###` engine headings become `##`; heading markers are not compared). In `engine-cash-flows.md` the content needs a heading after the pointers: "## Cash-flow features (`RunSimulator`)" (new).
- A former Architecture bullet becomes a section: drop its `- ` list marker (list markers are not compared), keep its text, starting with its bold lead-in. The engine components' short bullets and the cash-flow bullets stay lists.
- **Paragraph breaks** (allowed by FR-004 at sentence boundaries; they make later edits less error-prone): inside a moved section, start a new paragraph before each of these bold lead-ins, all of which begin a sentence today: in `web.md`'s Web section **Styling:**, **Light/dark toggle:**, **Pages:**, **Results summary**, **The run in plain words**, **Results performance:**, **Sorting**, **Caching:**, **Request limits:**, **Visits**; in `optimizer.md` **The survival range**, **The market is the template's own:**, **Choosing the mix**, **While a job pays**, **Annuity purchase**, **Buying after money arrives:**, **Results stream:**, **The page**, **Re-running starts over:**, **Path count:**; in `paid-tiers.md` **Local runs are tiered too:**, **Coming back:**; in `gordon.md` **The Plus offer:**, **Out of the page's way:**; in `strategy-lab.md` **The schedule study**. Break only where the preceding text ends a sentence (`. ` or `). ` right before the `**`); skip any that doesn't after the merge, and add no others. No new headings inside sections.

## The index

Kept sections as in the assignment table, then (the map, the Terms pointer line and the documentation rule are new text, drafted here):

```markdown
## Architecture

Eight projects in `MonteCarlo.sln`: the four whose detail is in the area documents mapped below, plus the four test projects described above.

### Map

Each area's detail is in its own document, read when a task touches that area (they are not loaded at start).

| Document | Covers | Read it when you change |
|----------|--------|-------------------------|
| [areas/engine.md](areas/engine.md) | `MonteCarloSimulation.Core`: the single source of truth for financial math, `AssetMix`, the engine components and the allocation-free hot path, the retirement timeline, the result shape, the intentional quirks (not bugs), non-determinism | anything in Core; a new per-year figure or per-run stat; before reporting a bug in model behaviour |
| [areas/engine-model.md](areas/engine-model.md) | the simulation model: balances and basis, filing status, ordinary and capital gains tax, the 59½ gate, the withdrawal order and how the app picks it, 0% gain harvesting, Roth conversions and their tax, when a run fails | tax math, the withdrawal order, conversions, the age gate |
| [areas/engine-cash-flows.md](areas/engine-cash-flows.md) | employment and payroll tax, Roth IRA contributions, money arriving, Social Security, required minimum distributions, annuities and planned purchases, the suggested SPIA rate, the year table's net, Medicare IRMAA | any income or cash-flow feature, annuities, `/api/spia-rate` |
| [areas/optimizer.md](areas/optimizer.md) | the Optimal page's logic and page: the survival range, choosing the mix, jobs, annuity purchases, the results stream, path count, `ParametersCopy` | the Optimizer, `/api/optimal`, `optimal.html`/`optimal.js` |
| [areas/strategy-lab.md](areas/strategy-lab.md) | the Strategy Lab: candidate sets, analyses, the schedule study, publishing to Model Info, `Scenario.Copy` | the lab; Core's financial math (republish) |
| [areas/web.md](areas/web.md) | the web app: styling and theme, the pages (splash, Scenario runner tabs, chart, results, sorting), Optimize and Optimize Social Security, caching, request limits, visits, shared inputs code, the hand-off to the Scenario runner, shared links, the Model Info page | any page or its script, `Program.cs` endpoints other than those below |
| [areas/paid-tiers.md](areas/paid-tiers.md) | Free, Plus and Pro: features, site flags and modes, access codes, Free-tier locks and the API's refusals, `FreeRunView`, `paywall.js` | anything a tier or feature gates |
| [areas/gordon.md](areas/gordon.md) | Gordon's guided setup: the page, digest and engine layers, the script, the Plus offer, the panel | `gordon.js`, `gordon-script.js`, the Enable Gordon switch |
| [areas/i18n.md](areas/i18n.md) | English and Spanish: `i18n.js`, keys, `en.json`/`es.json`, the review sheet, server messages, the Strategy Lab's labels | any visible text |
| [areas/agent-pipeline.md](areas/agent-pipeline.md) | the change-request and Translations pipelines: dispatcher, handlers, `check-handler-work.sh`, the Translations page and its rules | the agent workflows and scripts, the change-request and translation endpoints, tests that pin page text |

### Terms

In the index and the area documents, "the main page" means the Scenario runner.

- "The 82.5% spend" of the Optimal page means the survival range's midpoint spend: `"the 82.5% spend"` in [areas/optimizer.md](areas/optimizer.md).

## Where documentation goes

- An area's detail goes in its area document (the map above), in the section for the code it describes. The index holds only what it holds now: what the app is and its goal, the commands, the working rules every task needs, the map and the terms.
- A new area gets a new document in `areas/` and a row in the map.
- A rule that a change in another area must follow has one home; each other area it governs gets a line in its "Rules from other areas" section pointing there.
- Area documents are committed with the work they describe, like specs; `docs/` stays local.
- Area documents are read on demand: never import one with `@` or load it through a `.claude/rules/` file, either of which would put it in every session's start-up context.
```

The implementer may adjust a map row's wording for content #138/#139 add, and must add a row for any new area. The Terms pointer's anchor `"the 82.5% spend"` occurs in `areas/optimizer.md` (in R6's sentence).

## Pointers (FR-005)

Each pointer is one list item in the "Rules from other areas" section of each document in the last column: a few words naming the rule, then its home in a checkable form, `` `anchor` in [file](file) `` (literal text that occurs in that file) or `"Heading" in [file](file)` (a heading or bold lead-in there). Links between area documents are relative (`optimizer.md`); to the index, `../CLAUDE.md`. Example: ``- Adding a `SimulationParameters` property: extend `ParametersCopy` in [optimizer.md](optimizer.md) and `Scenario.Copy` in [strategy-lab.md](strategy-lab.md), each with a test case for a new property type.``

| # | Rule | Home (anchor in file) | Pointed to from |
|---|------|-----------------------|-----------------|
| P1 | A new `SimulationParameters` property must be copied by `ParametersCopy` and `Scenario.Copy`; a new property type needs a test case | `ParametersCopy` in optimizer.md; `Scenario.Copy` in strategy-lab.md | engine.md, engine-model.md, engine-cash-flows.md |
| P2 | Republish the Strategy Lab after any change to Core's financial math | `Republish after any change to the lab or to Core's financial math` in strategy-lab.md | engine.md, engine-model.md, engine-cash-flows.md |
| P3 | The allocation-free hot path; speed changes leave results bit-identical | "Engine components (all `internal` to Core, one job each)" in engine.md | engine-model.md, engine-cash-flows.md, optimizer.md |
| P4 | Which per-year figures a Free visitor gets, when adding a per-year figure | `FreeRunView.TaxDetailFields` in paid-tiers.md | engine.md, engine-model.md, engine-cash-flows.md |
| P5 | How to add a per-year figure or per-run stat; what `/api/run` returns | "Result shape" in engine.md | web.md, paid-tiers.md, engine-model.md, engine-cash-flows.md |
| P6 | JavaScript copies of Core rules: change them with Core's (`COLA_RATE`/`COLA_FACTOR` equal `Annuity.ColaIncrease`/`ColaFirstYearFactor`; `lastArrivalYear` as `MoneyArrival.LastYear`; `fiftyNineAndAHalf` as Core works out 59½; `ssEstimatesFromClaim` and `ssShareOnDate` as `SocialSecurityCurve.FromClaim`) | `COLA_RATE`, `lastArrivalYear`, `fiftyNineAndAHalf`, `ssEstimatesFromClaim` in web.md; `ssShareOnDate` in gordon.md | engine-cash-flows.md, optimizer.md |
| P7 | A new Scenario runner input means a new shared-link version (old links still decode) and a hand-off update | `a new input means a new version` in web.md; "Run in Scenario runner" in web.md | engine.md, engine-cash-flows.md, optimizer.md, paid-tiers.md |
| P8 | `ScenarioLink.featuresNeeded` mirrors `FreeTier.LockedInputs`/`LockedAnnuity` | `featuresNeeded` in web.md | paid-tiers.md |
| P9 | The pages' Free values (`data-free-value`, defaults, `data-married-value`) equal `FreeDefaults`/`AssetMixDefaults` (`PagesTests`) | `FreeTier.LockedInputs` in paid-tiers.md | web.md, optimizer.md |
| P10 | Visible text goes through i18n (`data-i18n` or `t()`, Spanish in `es.json`, review sheet) | `When adding visible text` in i18n.md | web.md, optimizer.md, paid-tiers.md, gordon.md |
| P11 | After a Strategy Lab `--publish` with new wording, update the `lab.label`/`lab.def` keys | `lab.label.<slug>` in i18n.md | strategy-lab.md |
| P12 | Tests must not pin text an agent handler is meant to change | `tests must not pin text a handler is meant to change` in agent-pipeline.md | web.md, optimizer.md |
| P13 | The translation rules live in three places (C#, the script, the page); change them together | `The rules live in three places` in agent-pipeline.md | i18n.md |
| P14 | The intentional quirks (not bugs), including the last-successful-run table | "Intentional quirks — not bugs" in engine.md | web.md, engine-model.md, engine-cash-flows.md |
| P15 | The Optimizer's hand-off to the Scenario runner | "Run in Scenario runner" in web.md | optimizer.md |
| P16 | The inputs code both pages share (`inputs.js`) | "Shared inputs code" in web.md | optimizer.md |
| P17 | The Model Info page shows the lab's published results | "Model Info page" in web.md | strategy-lab.md |
| P18 | The run in plain words, shared by the results summary and Gordon (`RunStory`) | "The run in plain words" in web.md | gordon.md |
| P19 | Site flags (the Enable Gordon switch lives in `SiteFlags`) | `SiteFlags` in paid-tiers.md | gordon.md |
| P20 | Paid inputs on the pages: badges, locks and `data-requires` (`paywall.js`) | `paywall.js` in paid-tiers.md | web.md, optimizer.md |
| P21 | Never duplicate simulation logic into the web app; a calculation changes in Core once | `Never duplicate simulation logic into the web app` in engine.md | web.md, gordon.md |

The defined terms are the index's Terms section, not pointers. If T002 finds a new cross-area rule in #138/#139's text, add its pointers in the same form and list it in the PR description.

## Rewordings (FR-004) and `rewordings.md`

`specs/016-split-claude-md/rewordings.md` lists every change to a guide sentence, one entry each, in this form (the comparison script parses the `Old:`/`New:` lines, each the rest of its line verbatim; `…` in an `Old:` line matches any run of characters not containing the character that follows it):

```text
### R9: areas/engine-model.md, "The simulation model (`RunSimulator`)"
Old: see `AssetMix` above
New: see `AssetMix` in [engine.md](engine.md)
Why: the referenced text moved to another file
```

Known today (T002 re-derives them, grepping also for `this one`, `this guide` and `here`; any more found go in the same file). Each Old fragment occurs exactly once in the file it is applied to:

| # | Where | Old fragment | New fragment |
|---|-------|--------------|--------------|
| R1 | index, Goal | `measured with the Strategy Lab (below)` | `measured with the Strategy Lab ([areas/strategy-lab.md](areas/strategy-lab.md))` |
| R2 | index, Spec Kit | `defers to this file for detail` | `defers to this file and the area documents it maps for detail` |
| R3 | index, Spec Kit (Feature requirements paragraph) | `(Architecture, "Agent pipeline")` | `([areas/agent-pipeline.md](areas/agent-pipeline.md))` |
| R4 | index, Architecture | `the four below, plus` | `the four whose detail is in the area documents mapped below, plus` |
| R5 | index, Terms (moved from the Web bullet) | `Elsewhere in this file, "the main page"` | `In the index and the area documents, "the main page"` |
| R6 | optimizer.md, The survival range | `wherever this file says "the 82.5% spend"` | `wherever the index or an area document says "the 82.5% spend"` |
| R7 | paid-tiers.md, Paid tiers | `Free / Plus (…) / Pro (…).` | `Free / Plus / Pro.` (the two price figures deleted; elided in `rewordings.md` too, because committed files carry no prices) |
| R8 | engine.md, The retirement timeline (Partial years) | `Wages from a job (below)` | `Wages from a job ([engine-cash-flows.md](engine-cash-flows.md))` |
| R9 | engine-model.md, The simulation model | ``see `AssetMix` above`` | ``see `AssetMix` in [engine.md](engine.md)`` |
| R10 | engine-model.md, age-gated withdrawals | `see the timeline above` | `see the timeline in [engine.md](engine.md)` |
| R11 | engine-model.md, Roth conversions | `which the model charges (below)` | `which the model charges ([engine-cash-flows.md](engine-cash-flows.md))` |
| R12 | engine-model.md, Roth conversions | `(docs/design-conversion-tax-funding.md)` (the link target) | `(../docs/design-conversion-tax-funding.md)` |
| R13 | engine-cash-flows.md, intro line | `Cash-flow features layer on top of that:` | `Cash-flow features layer on top of the simulation model ([engine-model.md](engine-model.md)):` |
| R14 | engine-cash-flows.md, Social Security | `(see the timeline above)` | `(see the timeline in [engine.md](engine.md))` |
| R15 | optimizer.md, Annuity purchase | `also the Free teaser's estimate, above` | `also the Free teaser's estimate, in [paid-tiers.md](paid-tiers.md)` (the teaser is in Paid tiers' text) |
| R16 | index, Spec Kit (the team-mode text #138 adds) | `(this one, the constitution,` | `(this one and the area documents it maps, the constitution,` (a rule's scope widened from "this file" to the files it now covers, allowed by FR-004; a placeholder: #138's sentence "Committed files (this one, the constitution, the skills, the templates, the feature's spec, plan and tasks) win over a coordinator's brief" is on its branch, not yet on `master`, so T002 confirms or adjusts it) |

Not reworded, because the target stays in the same file: "see "The retirement timeline" below" (engine.md), "the age-gating paragraph below", "(below)" for harvesting and `RothConversionTarget`, and "the exact same failure machinery as a negative balance (see below)", whose target, `A run "fails" the instant ...`, is placed at the end of the same file (engine-model.md), "less any Roth contribution (below)" (engine-cash-flows.md), "the shared rows, below" (web.md, whose Shared inputs code section follows), "the grid above" and "the schedule study, below" (strategy-lab.md), "chooses the mix (below)" (optimizer.md). External links keep their URLs. A backticked repo path in prose (e.g. `wwwroot/model-info/strategy-lab.json`, `docs/plan-gordon-chat-bot.md`) is text, not a link, and stays as written, stale or local ones included (spec, Out of scope).

## Pointing files

Only their references to `CLAUDE.md` change (FR-006). Today's set and the edit each gets (T002 re-derives the set with `git grep -n "CLAUDE\.md" -- ':!specs' ':!docs' ':!CLAUDE.md'` on the merged branch and applies the same rule to any #138 adds: a reference whose content left the index names its new home; a general "follow `CLAUDE.md`" covers the area documents):

- `.specify/memory/constitution.md` (FR-007): the preamble ("`CLAUDE.md` at the repo root is the detailed guide ... a plan should read it before choosing an approach") becomes: `CLAUDE.md` at the repo root, an index, and the area documents under `areas/` that its map lists are the detailed guide, and a plan reads the index and the documents for the areas it touches before choosing an approach (keep #138's wording around it). The Governance agreement rule becomes "This constitution and `CLAUDE.md` with its area documents must agree"; any precedence rule #138 adds that lists `CLAUDE.md` lists "`CLAUDE.md` and its area documents". Version: PATCH from whatever it is then (e.g. 3.0.0 to 3.0.1); Last Amended: the date of the edit. The `docs/` bullet under Development workflow stays (FR-008 is met by the preamble naming `areas/` and the index's rule that area documents are committed and `docs/` stays local).
- `.claude/skills/feature/SKILL.md`: "Follow `CLAUDE.md`: CRLF ..." becomes "Follow `CLAUDE.md` and, for the area you change, the area documents its map lists: CRLF ..." (the listed rules stay in the index). The merged-PR cleanup reference ("Standing procedure once a PR has been merged") is unchanged: that section stays in the index. Any #138 precedence rule naming `CLAUDE.md`: as for the constitution.
- `.claude/agents/code-reviewer.md`: both "(`CLAUDE.md`, etc.)" become "(`CLAUDE.md` and the area documents its map lists, etc.)", and step 3 adds that this repo's intentional quirks are in `areas/engine.md` ("Intentional quirks — not bugs").
- `.claude/agents/code-structure-reviewer.md`: "look for `CLAUDE.md`, `README.md`, ..." becomes "look for `CLAUDE.md` (and the area documents its map lists), `README.md`, ...", and step 1's "(`CLAUDE.md`, `README.md`, etc.)" likewise.

These are pointing-file edits, not guide rewordings, so they aren't in `rewordings.md`; the PR description lists them.

## Verification (details in quickstart.md)

All scripts, the generator, the guide snapshot and the notes live in one durable folder outside every repo, `C:/src/MonteCarlo-140-scratch`, so they survive the wait for the Architect's review and the Architect can read them; they are not committed (FR-009, Out of scope), and the folder is deleted when the worktree is removed. The shell tools keep no variables between calls, so commands write the path out in full. Each checker also gets one negative test on a temporary copy (a planted fault it must catch). The guide snapshot is `git show origin/master:CLAUDE.md`, taken right after T001's merge.

1. **SC-001, start-up bytes** (`startup.mjs`): sum the working-copy bytes of the root `CLAUDE.md`, `CLAUDE.local.md` and `.claude/CLAUDE.md` if present, every `.claude/rules/**/*.md` without a `paths:` frontmatter, and, recursively, every file imported by a bare `@path` (outside code spans and fences) from any of them. At most 25,000. Report the index alone too.
2. **SC-002, sentence comparison** (`compare.mjs <guide> <repo>`): both sides normalized the same way (CRLF to LF; inside the one fenced block each non-empty trimmed line is a unit; elsewhere a heading is one unit with its `#`s stripped, list markers `- `, `* `, `1. ` and leading indentation stripped, consecutive lines of a paragraph joined and split into sentences after `.`, `!` or `?` followed by whitespace, with code spans protected; whitespace collapsed). Count each unit in the guide and in the index plus `areas/*.md`; report every guide unit found fewer or more times than in the guide (missing, duplicated), after trying each `rewordings.md` entry on a missing unit; report rewordings never used; report target units not from the guide, failing on any outside the allowed new text (H1 titles, "Rules from other areas" sections, the index's Map, its Terms pointer line and "Where documentation goes"), and listing new headings for review. A missing unit whose pieces, split further at `. `, `; ` and `: `, are each found is a splitter mismatch: list it for a manual look, not as a failure.
3. **SC-003, references** (`refs.mjs`): in the index, the area documents and the pointing files, every relative Markdown link resolves from its file (a `#fragment` matches a heading's GitHub slug); every pointer's anchor occurs in its target (a quoted one as a heading or bold lead-in); every backticked `areas/*.md` or `CLAUDE.md` names an existing file; each map row's file exists and each `areas/*.md` has a row; each section name a pointing file cites in `CLAUDE.md` (today "Standing procedure once a PR has been merged") is a heading or bold lead-in there; and there is no bare `@path` outside code spans and fences in the index or an area document.
4. **SC-004 and FR-009** (`files.mjs`): `dotnet test MonteCarlo.sln -c Release` and the Node suites pass; `git diff --name-only origin/master...HEAD` plus uncommitted and untracked files are only `CLAUDE.md`, `areas/*.md`, the pointing files and `specs/016-split-claude-md/**`; every new file has no BOM and only CRLF line ends, and every touched file kept its BOM state.

## Sequencing and branches in flight

- T001 merges `origin/master` once #138 and #139 have merged (it stops and reports if either is still open), then runs the merged `/feature` skill's "Checking the authorization" command on #140, as that skill requires when resuming, and stops if it finds no valid record (#140's record is the owner's comment of 2026-12-25 00:36:56Z, https://github.com/esscott1/MonteCarlo/issues/140#issuecomment-8051032902). T002 re-derives the assignment, rewordings, pointers and pointing-file set from the merged guide, writes down any new text and where it goes (for the PR description), and stops.
- The coding-start analyze runs next, on the spec files and T002's notes: it applies its fixes and brings spec.md's Status line into #138's merged gate 2 format, naming the gate and linking that comment. T003 starts after it.
- Open branches that edit the old `CLAUDE.md` (today `feature/122-gordon-ai` for PR #123, and the branches of PRs #22 and #25 if still open) will have to move their edits into the area documents when they rebase. The PR description names them; no action on those branches (spec, Out of scope).

## Choices the owner may want to weigh in on

The decision reviewer's full list, with the default taken for each, is [decisions.md](decisions.md); the four below are among its group B.

1. **Folder name `areas/`** (research.md R2). Alternatives: `.claude/areas/`, `guide/`. Recommendation: `areas/`.
2. **No auto-loading for now** (research.md R1): area documents are read because the map says so. Path-scoped `.claude/rules/` stubs that point to them could be a later, separate change if agents are seen missing them. Recommendation: not in this change.
3. **The engine in three documents**, not one. Recommendation: three (no engine read over about 20 KB).
4. **The intentional quirks leave the index** for `areas/engine.md`, with the reviewer agents pointing there (keeping them in the index would cost about 2 KB). Recommendation: move them.
