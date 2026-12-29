# Tasks: Browser tests with Playwright

**Input**: Design documents from `specs/021-playwright-tests/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/suite-interface.md](contracts/suite-interface.md), [quickstart.md](quickstart.md)

**Tests**: This feature *is* tests. Each story's tasks write the browser tests themselves; there are no separate test-first tasks.

**Organization**: by user story. User Story 2's first flows come before User Story 1's CI and instructions, because there must be something worth running in CI. Phases 6 and 7 wait for #151 and #153 to be deployed (spec FR-013, plan "Build order").

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1-US4, from spec.md
- All paths are relative to the worktree `C:\src\MonteCarlo-145-playwright-tests`. New files are UTF-8 without a BOM, with CRLF in the working copy (`CLAUDE.md`).

## Path Conventions

- The suite: `tests/browser/` (plan "Project Structure")
- The app under test: `MonteCarloSimulation.Web/` (read only; no app code changes)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: the suite's Node project and its ignores.

- [X] T001 Create `tests/browser/package.json`:
  - `"name": "montecarlo-browser-tests"`, `"private": true`, `"type": "module"`;
  - scripts `"test": "playwright test"`, `"test:ui": "playwright test --ui"`, `"test:update": "playwright test --update-snapshots"`;
  - then run `npm install --save-dev --save-exact @playwright/test@latest` in `tests/browser/`, which writes the exact version and `tests/browser/package-lock.json` (research R1, R2).
- [X] T002 [P] Add to `.gitignore`: `tests/browser/node_modules/`, `tests/browser/.app/`, `tests/browser/.auth/`, `tests/browser/test-results/` and `tests/browser/playwright-report/`. Check first whether the root `.gitignore` already ignores `node_modules/`, and don't duplicate it.
- [X] T003 Run `npx playwright install chromium` in `tests/browser/`, and confirm `npx playwright --version` matches the pinned version.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: starting the app safely, the run-time settings and the shared fixtures. Every story needs them.

**⚠️ CRITICAL**: no flow can be written until this phase is done.

- [X] T004 Write `tests/browser/playwright.config.js` (research R3, R4, R11, R12):
  - **Run-time settings**, made once in the main process and guarded by `process.env.E2E_DATA_DIR`:
    - `E2E_DATA_DIR` = `fs.mkdtempSync(path.join(os.tmpdir(), 'mc-e2e-'))`;
    - `E2E_PLUS_CODE` = `crypto.randomBytes(24).toString('base64url')`;
    - `E2E_PORT` = `5291`.
  - **`webServer`**:
    - command: `dotnet publish ../../MonteCarloSimulation.Web/MonteCarloSimulation.Web.csproj -c Release -o .app --nologo -v q && dotnet .app/MonteCarloSimulation.Web.dll --urls http://127.0.0.1:5291`;
    - `url: 'http://127.0.0.1:5291/'`, `reuseExistingServer: false`, `timeout: 180_000`;
    - `env`: `ASPNETCORE_ENVIRONMENT=Production`, `ASPNETCORE_CONTENTROOT=<absolute .app>`, `SiteFlags__Path=<E2E_DATA_DIR>/site-flags.json`, `Visits__Path=<E2E_DATA_DIR>/visits.json`, `SpiaRates__Path=<E2E_DATA_DIR>/spia-index.json`, `SpiaRates__IndexUrl=http://127.0.0.1:9/`, `Tiers__Plus__AccessCode=<E2E_PLUS_CODE>`.
  - **`use`**: `baseURL`, `trace: 'retain-on-failure'`, `screenshot: 'on'`, `viewport` 1280×900.
  - **Runner options**: `testDir: 'flows'`; `retries: 0`; `forbidOnly: !!process.env.CI`; `workers: process.env.CI ? 2 : undefined`; reporters `list` and `html` (`open: 'never'`); `updateSnapshots: process.env.CI ? 'none' : 'missing'`; one project, `chromium`; `globalSetup: './global-setup.js'`.
- [X] T005 Verify T004's app start on Windows, using a placeholder test that opens `/` and expects the splash's `.page-header`:
  - `npm test` publishes, serves the pages with their CSS (so `wwwroot` was found through the content root), and stops the app afterwards (no `MonteCarloSimulation.Web` process left);
  - with your own `dotnet run --project MonteCarloSimulation.Web` running on 5091, both work, and a later `dotnet build` isn't blocked;
  - if `ASPNETCORE_CONTENTROOT` isn't honoured, switch to the plan's fallback, `tests/browser/support/start-app.js`: publish, then spawn `dotnet MonteCarloSimulation.Web.dll` with `cwd: .app`, passing signals through.

  Delete the placeholder afterwards.
- [X] T006 Write `tests/browser/global-setup.js` (research R6): with Playwright's `request.newContext({ baseURL })`, `POST /api/tier-access` with the body `TierAccessRequest` expects (read `MonteCarloSimulation.Web/TierAccess.cs` for its fields) and `process.env.E2E_PLUS_CODE` as the code. Assert 200, then save `storageState` to `tests/browser/.auth/plus.json`. Never log the code.
- [X] T007 [P] Write `tests/browser/support/i18n.js` (research R7):
  - load `../../MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json` once;
  - export `text(lang, key)` (tags stripped, whitespace normalised), `pattern(lang, key)` (a RegExp: the text around each `{placeholder}` escaped and exact, each placeholder `.+?`) and `hasPlaceholder(lang, key)`.
- [X] T008 [P] Write `tests/browser/support/pages.js`, shared steps found only by id, `name`, role or `data-*`:
  - `openRunner(page)`;
  - `openOptimizer(page)`;
  - `openTab(page, tabId)`;
  - `runAndWait(page)`: click `#run`, or the Run button's real id from `index.html`, then wait until the survival summary is visible;
  - `setLanguage(page, lang)`: click `.lang-toggle`, then wait for `<html lang>`;
  - `setTheme(page, theme)`: click `.theme-toggle`, then wait for `html[data-theme]`.

  Check each selector against the current HTML and scripts.
- [X] T009 Write `tests/browser/support/fixtures.js`: `test = base.extend({...})` with:
  - an automatic `context` override, the offline guard (research R5): `context.route('**/*', …)` aborts and records every request whose origin isn't `http://127.0.0.1:5291`, and after each test `expect(recorded).toEqual([])`;
  - `freePage`: a new context, no storage state;
  - `plusPage`: a new context with `storageState: '.auth/plus.json'`;
  - `text` and `pattern` re-exported from `support/i18n.js`.

  Export `test` and `expect`. Depends on T006 and T007.
- [X] T010 Write the timing guard, `tests/browser/flows/guards.spec.js` (research R12): read every file under `tests/browser/flows/` and `tests/browser/support/`, and fail, naming the file and line, if any contains `waitForTimeout(` or `setTimeout(`. The file excludes itself by its own path.

**Checkpoint**: `npm test` starts the app in isolation and runs the guard green. Flows can now be written in parallel.

---

## Phase 3: User Story 2 (first part) - the app's main flows (Priority: P1) 🎯 MVP

**Goal**: the six flows that don't depend on every field (spec User Story 2, scenarios 1-6).

**Independent Test**: `npm test` passes, and each flow fails when its feature is broken on purpose (quickstart §4).

- [X] T011 [P] [US2] Write `tests/browser/flows/runner.spec.js` (scenario 1): as a Free visitor, open the Scenario runner, `runAndWait`, then expect the survival summary to be visible; the chart's SVG to have a plotted path; and the per-run table to have one `tbody.run-group` per iteration (read the Iterations field's value; don't hard-code 99). Check no numbers.
- [X] T012 [P] [US2] Write `tests/browser/flows/chart-toggle.spec.js` (scenario 2):
  - after a run, click `#chart-toggle`;
  - expect `#chart-tile` hidden, `.inputs-layout` to have class `chart-hidden`, and the inputs tile's width to be at least 95% of `.inputs-layout`'s width;
  - click again: `#chart-tile` visible, with an SVG path drawn.
- [X] T013 [P] [US2] Write `tests/browser/flows/optimizer-handoff.spec.js` (scenario 3):
  - as a Plus visitor (`plusPage`), open the Optimizer, choose the 167 **Simulated markets** radio, and click Find optimal;
  - wait for the recommendation card's spend, and read the monthly spend shown;
  - click Run in Scenario runner, handling both a same-tab navigation (`waitForURL(/index\.html/)`) and a new page (`context.waitForEvent('page')`), whichever `optimal.js` does;
  - on the runner, expect the Monthly Withdrawal field to equal the card's spend, the hand-off note to be visible, and the survival summary to appear.
- [X] T014 [P] [US2] Write `tests/browser/flows/language.spec.js` (scenario 4), for each of splash `/`, `/index.html`, `/optimal.html` and `/model-info.html`:
  - `setLanguage(page, 'es')`;
  - for every visible `[data-i18n]` element whose key has no placeholder in `es.json`, expect its normalised `innerText` to equal `text('es', key)`, collecting every mismatch into one failure message listing page, key and what was shown;
  - then `setLanguage(page, 'en')` and expect `text('en', key)` the same way.

  Elements whose text a script replaces (a `data-i18n` element that is also filled by `t()`) may need skipping; list any skips in the file with the reason.
- [X] T015 [P] [US2] Write `tests/browser/flows/theme.spec.js` (scenario 5):
  - on `/index.html`, read `getComputedStyle(document.body).backgroundColor` and the button's label;
  - `setTheme(page, 'dark')`, then expect `html[data-theme=dark]` and the body's background colour to differ from light and to equal the resolved `--page` custom property;
  - open `/optimal.html` in the same context and expect `data-theme=dark` there too;
  - switch back and expect the light colour.
- [X] T016 [P] [US2] Write `tests/browser/flows/tiers.spec.js` (scenario 6): for `/index.html` and `/optimal.html`, as `freePage` and as `plusPage`, read `/api/me` through `page.request` to get the visitor's `features`. For every `[data-requires]` input (inputs revealed by a row button included: add one annuity row as Plus first):
  - when its feature is in `features`, expect it enabled and not `readonly`;
  - otherwise, expect it locked (`readonly`, or `disabled` for buttons, checkboxes, radios and selects).

  Also expect a visible `.paid-badge` for a Free visitor, and the header tier marker for Plus. Never compare tier names with features.

**Checkpoint**: the suite protects the main flows locally.

---

## Phase 4: User Story 1 - browser checks become permanent tests (Priority: P1)

**Goal**: the suite runs on every PR, and the instructions make browser tests the way a feature's browser checks are done.

**Independent Test**: a PR's CI runs the suite; following the instructions alone, a throwaway test is added and runs in CI with no CI change (quickstart §6, §7).

- [X] T017 [US1] Add the browser steps to the `test` job in `.github/workflows/ci.yml`, after "Test the agent workflow scripts…" (research R11):
  1. `actions/setup-node` already exists. Add `cache: npm` and `cache-dependency-path: tests/browser/package-lock.json` to it.
  2. `npm ci` (`working-directory: tests/browser`).
  3. `actions/cache` for `~/.cache/ms-playwright`, keyed on `runner.os` and `hashFiles('tests/browser/package-lock.json')`.
  4. `npx playwright install --with-deps chromium`.
  5. `npx playwright test` (GitHub Actions already sets `CI`).

  Keep the comments' style. The final "Report the result on the commit" step stays last.
- [X] T018 [US1] Push and confirm on the draft PR: the CI check runs the browser steps, and they pass. Record how long the browser steps took (from install to test). If it's over 5 minutes (SC-004), move them into a parallel `browser` job with its own dispatched-status steps, copying the `test` job's pattern, and say so in the PR. *Done 2026-12-28: 33 s from `npm ci` to the artifact on a cold cache (13 tests in 13.9 s), so they stay in the `test` job.*
- [X] T019 [P] [US1] Update `CLAUDE.md`:
  - **Commands**: the suite's commands from `contracts/suite-interface.md` (`npm ci`, `npx playwright install chromium`, `npm test`, `npm run test:ui`, `npm run test:update`, in `tests/browser/`).
  - **Testing description**: replace "Beyond that, verification has been manual: exercising the web app live in a browser." with a paragraph on the browser suite: where it lives; what it covers; its isolation (port 5291, temporary data files, the generated Plus code, no network); the layout baselines and their tolerance; the field inventory and coverage guard; and the rule that **a visible change's browser checks are written as tests in `tests/browser/flows/`, never as one-off scripts**.
  - **Deployment**: the CI paragraph names the browser steps and the `browser-test-results` artifact.
- [X] T020 [P] [US1] Amend `.specify/memory/constitution.md` principle III:
  - the commands that pass before a PR include the browser suite (`npm test` in `tests/browser/`);
  - "user-visible changes are also checked in a browser" becomes "user-visible changes are checked by browser tests that stay in the repo (`tests/browser/`), not by one-off scripts".

  Version **2.1.0**; Last Amended **the date of the commit**. Keep it consistent with T019's `CLAUDE.md` text (Governance section).
- [X] T021 [P] [US1] Update `.claude/skills/feature/SKILL.md`:
  - **Gate 3, step 2**: also run the browser suite (`npm test` in `tests/browser/`), and for a visible change, add its browser checks as tests in `tests/browser/flows/` (and the field inventory, and `npm run test:update` for intended layout changes) instead of a one-off script.
  - **Gate 4**: "check it in a browser first" becomes "the browser suite passes; watch the new tests in `npm run test:ui` if useful".
- [X] T022 [US1] Check SC-007 by following T019-T021's text alone:
  - add `tests/browser/flows/zz-probe.spec.js` with one trivial test, push, and see it run in CI;
  - then delete it and push again.

**Checkpoint**: every PR runs the suite, and the rule is written down.

---

## Phase 5: User Story 4 - failures can be seen (Priority: P3)

**Goal**: each CI run keeps the report, screenshots and failure traces.

**Independent Test**: a CI run's `browser-test-results` artifact has the report and screenshots, and a deliberately failed test's trace (quickstart §6).

- [X] T023 [US4] In `.github/workflows/ci.yml`, after the Playwright step, add `actions/upload-artifact@v4`:
  - `if: always() && hashFiles('tests/browser/playwright-report/**') != ''`, `name: browser-test-results`;
  - `path:` `tests/browser/playwright-report/` and `tests/browser/test-results/`;
  - `retention-days: 14`, `if-no-files-found: ignore`.
- [X] T024 [US4] On a throwaway commit, make one flow fail (for example expect a wrong theme), push, and confirm:
  - the check fails;
  - the artifact holds the HTML report, each test's screenshot, and the failed test's `trace.zip`, which opens in `npx playwright show-trace`.

  Revert the commit.

**Checkpoint**: all pre-dependency work is done. Stop here until #151 and #153 are deployed.

---

## Phase 6: User Story 2 (second part) - every field (Priority: P1) ⏸ after #151 and #153 are deployed

**Goal**: every input on every tab of the Scenario runner and the Optimizer is used, and the coverage guard keeps it so (spec scenario 7, FR-013).

**Independent Test**: the field tests pass; adding an `<input name="probe">` makes the coverage guard fail (quickstart §4).

- [X] T025 [US2] Confirm #151 (PR #152) and #153 (PR #154) are merged and deployed (both were, 2026-12-28, with #156 (PR #158) merged too) (`gh pr view <n> --json state,mergedAt`, and the deploy run that followed). Then `git fetch origin` and rebase `feature/145-playwright-tests` onto `origin/master`. Rerun `npm test`; fix any flow that the two features changed.
- [X] T026 [US2] Review the Scenario runner on the rebased `master` (`MonteCarloSimulation.Web/wwwroot/index.html`, `app.js`, `inputs.js`, `date-fields.js`): list every named control on each of its tabs (Demographics, Asset Classes, Your Money, Other Income, Employment, Graduated Withdrawals, Annuity, and whatever #151/#153 added). For each, note its kind, rule and message key (`inputs.*`, `runner.*`). Rows use a `{i}` pattern.

  Write the result as `tests/browser/fields/runner.js` in the data-model's shape, with these fields exactly: `name`, `tab`, `kind` (one of "`money`, `number`, `percent`, `date`, `radio`, `checkbox`, `select` or `text`"), `valid`, optional `invalid` (value plus `en.json` key), optional `rows` (add button, row selector, most allowed) and optional `requires`.
- [X] T027 [P] [US2] Do the same for the Optimizer (`optimal.html`, `optimal.js`, `inputs.js`): `tests/browser/fields/optimizer.js`, every one of its tabs (seven since #156 added Graduated Withdrawals), the Survival range, the Simulated markets and the read-only Annuity tab's two controls.
- [X] T028 [US2] Write `tests/browser/flows/fields-runner.spec.js`, data-driven from `fields/runner.js`, as `plusPage`. For each entry:
  - open its tab and enter `valid`, then expect what the page should show (money formatting, the field's value, any dependent field updated);
  - if it has `invalid`: enter it, expect `validationMessage` to match `pattern('en', key)`, then press Run and expect its tab to be selected and no run started;
  - for `rows`: add up to the maximum, expect the add button hidden at the maximum, and remove one.

  One `test()` per entry, named by field, so a failure names the field.
- [X] T029 [P] [US2] Write `tests/browser/flows/fields-optimizer.spec.js`, the same for `fields/optimizer.js`.
- [X] T030 [US2] Add the coverage guard to `tests/browser/flows/guards.spec.js` (data-model "the coverage guard"):
  - for each page, as `plusPage`, add every row type up to its maximum;
  - collect `name` of every enabled `input, select, textarea` in the inputs form, across all tabs;
  - fail listing names without an inventory entry, and inventory entries with no control.

**Checkpoint**: every field is covered, and a new field fails CI until it's added.

---

## Phase 7: User Story 3 - "nothing else moved" is a test (Priority: P2) ⏸ after #151 and #153 are deployed

**Goal**: layout baselines for every tab in every layout it has, with one tolerance that passes on Windows and Linux.

**Independent Test**: on an unchanged app the layout checks pass on Windows and in CI; a 12 px margin added to one tab's grid fails, naming the moved elements; `npm run test:update` rewrites the baseline (quickstart §4, §5).

- [X] T031 [US3] Write `tests/browser/support/layout.js` (research R8, data-model "Layout baseline"):
  - `measure(page, selectors)`: wait for `document.fonts.ready` and the network to be idle, then for each selector take the first match's `getBoundingClientRect()` minus its section's (the `section` selector given: the inputs tile, `.withdrawal-focus` or the chart tile), as `{ x, y, width, height }` rounded to 0.5;
  - `expectLayout(page, testInfo, name, meta, selectors)`:
    - when `testInfo.config.updateSnapshots` is `'all'` or `'changed'`, or when it is `'missing'` and the file doesn't exist, write `tests/browser/baselines/layout/<name>.json` as `{ page, size, variant, section, elements }`;
    - otherwise compare every element: each must exist, and each of x, y, width and height must be within `TOLERANCE_PX` (start at 3); extra or missing elements fail too;
    - throw one error listing page, size, variant, element and each difference.

  Export `TOLERANCE_PX`. Add `expectLayout` to `support/fixtures.js`.
- [X] T032 [US3] Write `tests/browser/flows/layout.spec.js` (research R9). For each case, measure, each within its section: `.withdrawal-focus`'s controls; the tab list and each field's label and control on that tab (by `name` from the field inventories), within the inputs tile; and the chart tile's own box within `.inputs-layout` when shown. **Never the page header or title**: the title handler may change them and can't update baselines (research R8).
  - **Scenario runner**: every tab at `desktop` 1280×900; every tab at `wide` 1600×1000 with the chart hidden; every tab at `narrow` 820×1000.
  - **Optimizer**: every tab at `desktop` and `narrow`.

  As `plusPage`, so every input is shown, with the default inputs and the light theme.
- [X] T033 [US3] Record the baselines on Windows (`npm run test:update`), commit `tests/browser/baselines/layout/*.json`, push, and read CI's result:
  - if CI passes, lower `TOLERANCE_PX` toward 2 while both still pass;
  - if it fails, take the largest difference CI reported and set `TOLERANCE_PX` to that plus 1 (at least 2).

  **If CI's largest difference is over 6 px, stop and report it to the owner** before going on (research R8). Note the final tolerance and the largest difference seen in the PR.
- [X] T034 [US3] Check SC-005 on both platforms: add `margin-top: 12px` (done as `padding-top: 12px`: the margin collapses) to one tab's grid in `MonteCarloSimulation.Web/wwwroot/styles.css` and confirm the layout check fails locally and in CI, naming the moved elements. Revert it.

**Checkpoint**: all user stories are complete.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T035 Run quickstart §3: hash `MonteCarloSimulation.Web/App_Data/*` before and after `npm test`, with your own copy running on 5091. Expect identical files, and your copy still running (SC-006).
- [X] T036 Run quickstart §4's five deliberate breaks one at a time, then revert each, and confirm the named test fails each time (SC-002, SC-005).
- [X] T037 Rerun the PR's CI workflow until it has passed 10 times in a row, with no failure (SC-003), and run `npm test` 10 times locally (Git Bash: `for i in $(seq 10); do npm test || break; done`). Any failure is a flaky test to fix, never a retry to add. Done 2026-12-28: CI run 52375762654 passed 10 attempts in a row (223 passed each, 1.0-1.5 min); locally 10 runs in a row, 223 passed each (1.4-1.6 min).
- [X] T038 Run the full checks from Git Bash: `dotnet test MonteCarlo.sln`, `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"` (unchanged: FR-012) and `npm test` in `tests/browser/`. Done 2026-12-28: dotnet test 934 passed (27 + 397 + 124 + 386), Node tests 160 passed, `npm test` 223 passed.
- [X] T039 Measure the CI browser steps' time again with the whole suite (fields and layout included), from install to test. If it's over 5 minutes (SC-004), split them into a parallel job as T018 describes. Done 2026-12-28: install to results kept took 1 min 37 s (packages 2 s, Chromium 22 s, tests 62 s, artifact 4 s), under 5 minutes, so no split.
- [X] T040 Update `specs/021-playwright-tests/quickstart.md` and `contracts/suite-interface.md` if anything changed in the build (for example the start-script fallback, the final tolerance, or a separate CI job), and confirm `CLAUDE.md`, the constitution and the `/feature` skill still match them. Done 2026-12-28: contract (tolerance, workers, warm-up, action timeout, CI time), research R8, quickstart breaks and CLAUDE.md updated; the constitution (III) and the `/feature` skill (gates 3 and 4) match them.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (1)** → **Foundational (2)** → Phases 3, 4 and 5 in order. Phase 4's CI needs flows to run; Phase 5 adds to Phase 4's CI steps.
- **Phases 6 and 7** wait for **#151 and #153 to be deployed** (T025). Phase 7 uses Phase 6's field inventories for its selectors.
- **Polish (8)** needs everything.

### User Story Dependencies

- **US2 (first part)** needs only Phase 2.
- **US1** needs US2's first flows (something to run in CI).
- **US4** needs US1's CI steps.
- **US2 (fields)** needs the dependency and T025.
- **US3** needs US2's field inventories.

### Within Each User Story

- Fixtures and helpers before the specs that use them; inventories before the tests that read them; a baseline before tuning its tolerance.

### Parallel Opportunities

- T002 beside T001.
- T007 and T008 together.
- T011-T016, six independent spec files.
- T019, T020 and T021 (three different files).
- T026 and T027, then T028 and T029.

**40 tasks in all.**

## Parallel Example: User Story 2 (first part)

```text
After T010: T011 runner.spec.js | T012 chart-toggle.spec.js | T013 optimizer-handoff.spec.js
            T014 language.spec.js | T015 theme.spec.js | T016 tiers.spec.js
```

## Implementation Strategy

### MVP First

Phases 1-4: an isolated suite with the six main flows, running on every PR, and the instructions that make browser tests the rule. That alone ends the throwaway scripts (story 1's goal).

### Incremental Delivery

1. Phases 1-5 at gate 3 (before #151 and #153): the suite, the flows, CI with artifacts, the instructions.
2. When #151 and #153 are deployed: Phase 6 (every field and the coverage guard), then Phase 7 (layout baselines and their tolerance).
3. Phase 8: the reliability and isolation checks, before gate 4.

### Parallel Team Strategy

One builder (this session). The [P] marks show what can be written side by side.

## Notes

- No hand-written sleeps or retries anywhere. The timing guard (T010) enforces it.
- Find elements by id, `name`, role or `data-*`. Take expected text from `wwwroot/i18n/*.json`, never from literals (FR-006).
- Commit in logical steps (`#145 <what changed>`), staging by path.
- Never commit `.auth/`, `.app/`, `test-results/`, `playwright-report/` or anything holding the access code.
