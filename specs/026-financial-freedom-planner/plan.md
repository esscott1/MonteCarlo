# Implementation Plan: Reword the site as the Financial Freedom Planner

**Branch**: `feature/164-financial-freedom-planner` | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md) | **Issue**: #164

**Input**: Feature specification from `specs/026-financial-freedom-planner/spec.md`

## Summary

A wording-only change. The visitor-facing English text moves in three places that already exist: the HTML `data-i18n` text, `wwwroot/i18n/en.json` (every script string goes through `t()`), and the server's own messages (C# strings that the client matches against `server.*` templates). Each changed English string gets its Spanish counterpart in `es.json`, and the review sheet is regenerated. Nothing computes differently, so the engine, the Optimizer, the request and response shapes and the tests that pin figures stay as they are.

## Technical Context

**Language/Version**: C# / .NET 10 (server messages, tests); vanilla JavaScript and HTML (`wwwroot`, no build step); Node 20+ (`node --test`)

**Primary Dependencies**: None new

**Storage**: N/A

**Testing**: xUnit (`MonteCarloSimulation.Web.Tests`, `MonteCarloSimulation.Optimizer.Tests`, `MonteCarloSimulation.StrategyLab.Tests`), `node --test` (`tools/i18n`, `tools/*/*.test.mjs`), Playwright (`tests/browser/`, Chromium)

**Target Platform**: Current desktop and mobile browsers; ASP.NET Core on Linux (CI) and Windows (owner's machine)

**Project Type**: Web application (static pages over a minimal API)

**Performance Goals**: None. No code path changes.

**Constraints**: No calculation, input, default, request or response figure changes (FR-019); seeded runs and the Optimal default result stay identical; tests that pin renamed text are updated, never weakened (FR-020); identifiers, CSS classes, i18n key names, request fields and URLs stay (spec, FR-016); no prices or costs in committed files.

**Scale/Scope**: About 60 English strings and their Spanish counterparts, 6 server messages, 2 HTML title/heading pairs, 3 HTML label groups, 3 documentation files, 1 review sheet, and about 10 test files with pinned text. Browser layout baselines may move where a label's width changes.

## Constitution Check

*GATE: passes before design; re-checked after.*

- **I. The goal decides**: no model choice changes. Pass.
- **II. One engine**: no simulation logic is touched. Pass.
- **III. Tested before it ships**: the full suite (dotnet, node, browser) runs before the PR is opened; renamed text is updated in its tests. Pass, with the browser baselines reviewed if they move.
- **IV. English and Spanish**: every changed English string gets its Spanish in `es.json` in the same change, and `node tools/i18n/review-sheet.mjs` regenerates `docs/i18n-review.csv`. Pass.
- **V. Paid features are decided in one place**: the Plus messages change text only; the checks stay where they are. Pass.
- **Records**: no prices or costs in the spec, plan or commits. Pass.

## Project Structure

### Documentation (this feature)

```text
specs/026-financial-freedom-planner/
├── plan.md              # this file
├── research.md          # decisions taken for the inventory and the open points
├── quickstart.md        # how to check the change end to end
├── spec.md
├── checklists/requirements.md
└── tasks.md             # from /speckit-tasks
```

No `data-model.md`: the change has no entities. No `contracts/`: no interface changes; the server's message text is covered by FR-013/FR-020 and listed below.

### Source code (touched files)

```text
MonteCarloSimulation.Web/
├── wwwroot/
│   ├── splash.html            title and heading (data-i18n text)
│   ├── index.html             runner.monthlyWithdrawal label, runner.tab.graduated tab text
│   ├── optimal.html           title, heading, survival legend and range labels, tab text
│   ├── i18n/en.json           the English source for all changed script strings and templates
│   └── i18n/es.json           the Spanish for each one
├── RunRequest.cs              server message "Withdrawal must be non-negative." → "Spending must be non-negative."
├── OptimalRequest.cs          survival messages (3)
├── FreeTier.cs                plusGraduated and plusSurvival messages (3)
├── WithdrawalChangeRequest.cs max-count and repeated-year messages (2)
MonteCarloSimulation.Web.Tests/
├── PagesTests.cs              title/heading asserts (3)
├── OptimalEndpointTests.cs    message asserts (3)
├── TierAccessTests.cs         message asserts (2)
├── OptimalGraduatedTests.cs   message assert (1)
├── GraduatedWithdrawalsTests.cs message assert (1)
MonteCarloSimulation.Optimizer/SurvivalRange.cs  dev-only exception text; see research.md
docs/i18n-review.csv            regenerated (the one docs file committed)
README.md                       title, Primary Purpose paragraph (line 1, line 5)
.github/ISSUE_TEMPLATE/config.yml        contact link name
.github/ISSUE_TEMPLATE/feature-request.yml description line
CLAUDE.md                       product and page names and visible labels
tests/browser/baselines/layout/*.json   only where a label's width changes (reviewed)
```

**Structure Decision**: Change the strings where they are defined, not in code. The C# message and its `server.*` template change in the same commit, since the client matches the English server message against that template.

## Approach by requirement

| Spec | Where it lands |
|---|---|
| FR-001–FR-005 (names, home page, Scenario Runner keeps its name) | `splash.pageTitle`, `splash.heading`, new heading and paragraph (`splash.intro`; a heading key added if the layout needs one), `splash.runnerDesc`, `splash.optimizerDesc`, `optimal.pageTitle`, `optimal.heading`, README title and purpose paragraph |
| FR-006–FR-008 (spending vs withdrawal) | `runner.monthlyWithdrawal`, `field.withdrawal`, `server.withdrawalNonNegative` (+ `RunRequest.cs:88`), `runner.stillReceive`, `runner.stillReceive.none`, `story.medianShort`, `story.lowerShort`, `runner.handoff.startOnly`, `runner.optimized.teaser`, `runner.optimizeSs.intro`; **unchanged**: `runner.table.withdrawal`, `runner.money.totalWithdrawals`, `runner.note.*`, `runner.trace.withdrawal`, `runner.table.*` |
| FR-009–FR-011 (confidence) | `optimal.survival`, `optimal.survivalMinLabel`, `optimal.survivalMaxLabel`, `field.survivalMin`, `field.survivalMax`, `optimal.survivalInvalid`, `optimal.survivalOrder`, `server.survivalWhole` (+ `OptimalRequest.cs:94`), `server.survivalOrder` (+ `OptimalRequest.cs:96`), `server.plusSurvival` (+ `FreeTier.cs:126-127`), `optimal.spendAbout`, `optimal.optimizeMixHint`, `optimal.basedOn`, `runner.survivalRate`, `runner.failedCount`, `runner.allSurvived` |
| FR-010 (sentences where spend survives → lasts in / confidence) | `runner.handoff`, `runner.optimized`, `runner.optimized.teaser`, `runner.ssOptimized`, `runner.ssOptimized.already`, `optimal.bandNote`, `optimal.mix.freshNote`, `runner.optimizeTitle`, `optimal.intro` |
| FR-012–FR-013 (Life Phases) | `runner.tab.graduated` (index.html, optimal.html), `runner.graduated.heading`, `optimal.graduated.heading`, `runner.graduated.add`, `runner.graduated.rowTitle`, `field.withdrawalChanges`, `field.row.withdrawalChanges`, `server.withdrawalChangesMax` (+ `WithdrawalChangeRequest.cs:28`), `server.withdrawalChangeRepeated` (+ `WithdrawalChangeRequest.cs:43`), `server.plusGraduated` (+ `FreeTier.cs:84`), `runner.graduatedLine`, `runner.handoff.scaled`, the two intro paragraphs (`runner.graduated.intro`, `optimal.graduated.intro`), `runner.graduated.none`, the row hints |
| FR-014 (remaining retirement wording) | `optimal.intro`, `optimal.startSs`, `story.tip.lower`, `story.tip.lowerChosen` |
| FR-015 (kept phrases) | "full retirement age" and "outside retirement accounts" are not changed |
| FR-016 (out of scope) | `gordon.*`, `gordon-script.js`, `info.*`, `lab.*`, identifiers, CSS, key names, URLs, request fields, feature ids (see research.md for the Gordon point) |
| FR-017 (Spanish) | Each changed key gets Spanish in `es.json` in the same commit; the five approved terms are used exactly |
| FR-018 (docs) | README, `.github/ISSUE_TEMPLATE/config.yml`, `.github/ISSUE_TEMPLATE/feature-request.yml`, CLAUDE.md |
| FR-019 (no figures change) | No code outside strings changes. Verified by the seeded tests and the Optimal default result (see quickstart) |
| FR-020 (tests) | The seven test assertions listed above are updated to the new text; none is removed |
| FR-021 (baselines) | `npm run test:update` only if a changed label moves a box; the diff is reviewed |

## Commit plan

Logical steps, each staged by path (CLAUDE.md):

1. `#164 Wording: the English source` — `en.json`, HTML text, the C# messages, and the tests that pin them, so the server and page agree in one commit.
2. `#164 Wording: Spanish and review sheet` — `es.json`, `docs/i18n-review.csv`.
3. `#164 Wording: README, issue templates and CLAUDE.md`.
4. `#164 Baselines` — only if `test:update` moves anything, reviewed first.

## Complexity Tracking

No constitution violations to justify.
