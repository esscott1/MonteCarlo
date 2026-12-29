# Implementation Plan: Browser tests with Playwright

**Branch**: `feature/145-playwright-tests` | **Date**: 2026-12-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/021-playwright-tests/spec.md` (approved by the owner 2026-12-27)

## Summary

The plan adds a self-contained Playwright suite (Node test runner, Chromium) in `tests/browser/`.

- **Starting the app**: it publishes the web app in Release to its own folder and starts it on `127.0.0.1:5291`, with fresh run-time settings for each run: temporary data files, a random Plus access code, and a SPIA index URL that goes nowhere. It drives the app in Chromium, with a fixture that fails any request leaving the machine.
- **Flows**: the Scenario runner's run, Hide/Show chart, the Optimizer's hand-off, English/Spanish, light/dark, Free/Plus locks (derived from `/api/me`), and every field (a field inventory plus a coverage guard).
- **Layout baselines**: committed JSON of element positions and sizes, compared with one tolerance that both Windows and Linux pass. Playwright's `--update-snapshots` rewrites them.
- **CI**: runs the suite in the existing `test` job and keeps the report and screenshots as an artifact.
- **Instructions**: `CLAUDE.md`, the constitution (2.1.0) and the `/feature` skill are changed so that a visible change's browser checks are written as browser tests from now on.

Field and layout coverage waits until #151 and #153 are deployed (spec FR-013). The rest can be built before that.

## Technical Context

**Language/Version**: JavaScript (ES modules) on Node 22, the version CI already uses; .NET 10 for the app under test

**Primary Dependencies**: `@playwright/test`, pinned exactly, with the lockfile committed; Chromium from Playwright

**Storage**: committed layout baselines (JSON) and field inventories (JS modules) in `tests/browser/`; per-run temporary data files outside the repo

**Testing**: the Playwright test runner. The suite's own guards (timing, coverage) are Playwright tests in the same suite.

**Target Platform**: Windows 11 (developers) and `ubuntu-latest` (CI), both headless Chromium

**Project Type**: test infrastructure for an existing web app; no change to the app's code or pages

**Performance Goals**: no more than 5 minutes added to a PR's CI (SC-004); a local run in a few minutes

**Constraints**: no network, no shared files, no secrets, no time-based waits or retries (FR-005, FR-007, FR-008); no wording pinned (FR-006)

**Scale/Scope**:
- 7 flows, plus field coverage of the Scenario runner's 7 tabs and the Optimizer's 7 (Graduated Withdrawals added by #156);
- layout baselines for 3 window sizes (2 on the Optimizer) across each tab;
- about 15-20 spec files.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. The goal decides | No model choice changes; the Strategy Lab doesn't need a rerun. | Pass |
| II. One engine | No financial math anywhere in the suite; tests never check simulated numbers. | Pass |
| III. Tested before it ships | Strengthened: the suite joins the commands that pass before a PR, and the principle's browser check becomes permanent tests. Amended to 2.1.0 (research R13). | Pass (amends) |
| IV. English and Spanish | No visible strings added. The language flow enforces this principle in the browser. | Pass |
| V. Paid features in one place | Tier expectations come from `/api/me`'s features and each input's `data-requires`, never from a tier name. | Pass |
| Infrastructure and records | No Terraform. The access code is generated per run, never committed or stored. No prices. | Pass |
| Requirements and approvals | Issue #145, approved; the spec records it; owner gates via `/feature`. | Pass |
| Development workflow | Feature branch, worktree, spec committed with the work. | Pass |

**Post-design re-check** (after research, data model, contract and quickstart): still passes. The design adds no app code. The only governance change is the planned amendment to III, made in the same PR as `CLAUDE.md`'s change, as the Governance section requires.

## Project Structure

### Documentation (this feature)

```text
specs/021-playwright-tests/
├── spec.md
├── plan.md              # this file
├── research.md          # decisions R1-R13
├── data-model.md        # run-time settings, baselines, field inventory
├── quickstart.md        # how to validate the suite
├── contracts/
│   └── suite-interface.md   # commands, guarantees, adding a test, CI
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
tests/browser/                       # new, self-contained Node project
├── package.json                     # private, type module; scripts test, test:ui, test:update
├── package-lock.json
├── playwright.config.js             # run-time settings (R4), webServer (R3), CI options (R11)
├── global-setup.js                  # Plus sign-in → .auth/plus.json (R6)
├── support/
│   ├── fixtures.js                  # test.extend: offline guard (R5), freePage, plusPage, text(), expectLayout()
│   ├── i18n.js                      # en.json/es.json reader, tag stripping, placeholder patterns (R7)
│   ├── layout.js                    # measure, compare with the tolerance, update (R8)
│   └── pages.js                     # small shared steps: open a tab, press Run and wait for results
├── fields/                          # after #151 and #153 are deployed
│   ├── runner.js
│   └── optimizer.js
├── baselines/layout/*.json          # committed layout baselines
└── flows/
    ├── runner.spec.js
    ├── chart-toggle.spec.js
    ├── optimizer-handoff.spec.js
    ├── language.spec.js
    ├── theme.spec.js
    ├── tiers.spec.js
    ├── fields-runner.spec.js        # after #151 and #153
    ├── fields-optimizer.spec.js     # after #151 and #153
    ├── layout.spec.js               # after #151 and #153
    └── guards.spec.js               # timing guard; field coverage guard once the inventories exist

.github/workflows/ci.yml             # browser steps in the test job, plus the artifact upload
.gitignore                           # tests/browser/{node_modules,.app,.auth,test-results,playwright-report}
CLAUDE.md                            # commands, testing text, the rule
.specify/memory/constitution.md      # principle III, version 2.1.0
.claude/skills/feature/SKILL.md      # gates 3 and 4
```

**Structure Decision**: one new folder, `tests/browser/`, holding everything the suite needs, outside the paths the existing test commands scan (research R1). No change under `MonteCarloSimulation.*`. Where the suite needs something from the app (data paths, the access code, the SPIA URL), it uses configuration keys the app already reads.

## Build order and the dependency on #151 and #153

1. **Before #151 and #153 are deployed** (may start at gate 3):
   - the setup;
   - the run-time settings and app start;
   - the fixtures;
   - the six flows of User Story 2 that don't depend on every field;
   - the timing guard;
   - CI;
   - the instructions.

   These flows touch only stable controls (Run, Hide chart, the language and theme toggles, `data-requires` inputs).
2. **After both are merged and deployed**:
   - rebase onto `master`;
   - review the Scenario runner and Optimizer;
   - write the field inventories, the field tests and the coverage guard;
   - record the layout baselines on Windows;
   - measure the tolerance in CI (research R8; stop and ask the owner if it exceeds 6 px).

## Risks

| Risk | Mitigation |
|---|---|
| Windows and Linux differ by more than a small tolerance | Liberation Sans matches Arial's metrics. Measure first, and stop at 6 px (R8). |
| The CI time goes over 5 minutes | Browser cache and 2 workers; the Optimizer at 167 markets. Fallback: a separate parallel job (R11). |
| The content-root variable isn't honoured by `dotnet <dll>` | Verified in the first task. Fallback: start the app with `.app` as its working folder through a small start script. |
| Flaky timing on CI's fewer cores | Only web-first waits. No retries, so flakiness shows, and SC-003 requires 10 green runs. |
| The title handler changes a page's title and can't update baselines | Layout positions are measured within each section, and the header isn't measured (research R8). |
| The coverage guard is noisy when a feature adds fields | Intended: it is the reminder to add tests. The instructions say so. |

## Complexity Tracking

No constitution violations to justify.
