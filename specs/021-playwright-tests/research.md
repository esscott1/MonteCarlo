# Research: Browser tests with Playwright

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Date**: 2026-12-27

Each decision below settles something the spec left to the plan. Facts about the app come from the code on `master` at `63405f9`.

## R1. Where the suite lives

- **Decision**: A self-contained Node project in `tests/browser/`, with its own `package.json` (`"type": "module"`, `"private": true`), `package-lock.json` and `playwright.config.js`. The tests are plain JavaScript (`*.spec.js`), like the pages' own scripts.
- **Rationale**: Today's Node test command scans `.github/scripts/*.test.mjs` and `tools/*/*.test.mjs`, so a folder under `tests/` is never picked up by it (FR-012). Keeping the manifest out of the root means `dotnet` tooling, the agent handlers and `tools/` scripts see no change. Plain JavaScript matches the repo, which has no build step and no TypeScript.
- **Alternatives**: a root `package.json` (puts Node tooling in front of the whole repo for one suite); TypeScript tests (Playwright runs them without a build, but nothing else in the repo uses TypeScript).

## R2. Pinning Playwright

- **Decision**: `@playwright/test` at an exact version (the newest when the work starts), with the lockfile committed. CI runs `npm ci` and installs only Chromium, with its system packages (`npx playwright install --with-deps chromium`). The browser download is cached by the lockfile's hash.
- **Rationale**: A browser version is tied to the Playwright version, so pinning both keeps local and CI runs on the same Chromium. The cache saves the roughly 100-150 MB download on most runs.
- **Alternatives**: a version range (the browser could change between CI runs without any commit).

## R3. Starting the app without disturbing a developer's copy

- **Decision**: Playwright's `webServer` publishes the web project in Release to `tests/browser/.app/` and runs `dotnet .app/MonteCarloSimulation.Web.dll` on `http://127.0.0.1:5291`, with `reuseExistingServer: false`. `ASPNETCORE_CONTENTROOT` points at `.app` so `wwwroot` is found, and `ASPNETCORE_ENVIRONMENT=Production`. Playwright stops the process tree when the run ends, failed or not.
- **Rationale**:
  - A developer's own copy runs in Debug on 5091 from `bin/Debug`. A Release publish to a separate folder never rewrites the files that copy has locked, which is the `MSB3021` gotcha in `CLAUDE.md`.
  - With its own port and `reuseExistingServer: false`, the suite never tests a developer's running copy, which has their real data files.
  - Production mode doesn't load user-secrets, so the developer's real access codes are never used. The environment variables below would override them anyway.
- **Alternatives**: `dotnet run` (builds into the folder a running copy may have locked); `WebApplicationFactory` with Kestrel (that's .NET; the owner chose the Node runner).
- **To verify in the build**: the content-root variable is honoured, and the CI publish reuses the Release build `dotnet test` just made.

## R4. Run-time settings: data files, access code, no network

- **Decision**: `playwright.config.js` makes the run-time settings once, in the runner's main process. It sets them on `process.env`, so the workers inherit them, and skips making them again if they already exist:
  - `E2E_DATA_DIR`: a new temporary folder (`fs.mkdtempSync` under the OS temp folder). The app gets `SiteFlags__Path`, `Visits__Path` and `SpiaRates__Path` inside it.
  - `E2E_PLUS_CODE`: 24 random bytes as base64url (`crypto.randomBytes`). The app gets it as `Tiers__Plus__AccessCode`.
  - `SpiaRates__IndexUrl=http://127.0.0.1:9/`: a closed local port, so the SPIA index fetch fails at once. Failed fetches are only logged, and the committed seed figures are used.
- **Rationale**:
  - Config files are loaded again in every worker, so values made there without the `process.env` guard would differ between the runner and its workers. The access code would no longer match.
  - The data paths are exactly the keys `SiteFlags`, `VisitCounter` and `SpiaPayoutIndex` read before falling back to `App_Data`, so the shared files are never opened (FR-008, SC-006).
  - The site switches start from their defaults: Plus on, Pro off, Gordon on.
  - Visits: `visit.js` already returns early under `navigator.webdriver`.
- **Alternatives**: a fixed test code in a file or a repository secret (both ruled out by FR-007); blocking the SPIA host with a firewall (not portable).

## R5. Keeping the browser off the network

- **Decision**: A shared fixture routes every request in each browser context. Anything not to `http://127.0.0.1:5291` is aborted and recorded, and the test fails at its end if anything was recorded.
- **Rationale**: The pages use no CDN or outside fonts today. The guard keeps it that way and makes FR-008 a check rather than an assumption.

## R6. Plus visitors without the access quota

- **Decision**: A `globalSetup` signs in once: it `POST`s the generated code to `/api/tier-access` and saves the cookie as Playwright storage state (`tests/browser/.auth/plus.json`, gitignored). Plus tests use that state. Free tests use a fresh context.
- **Rationale**: `/api/tier-access` allows 20 attempts an hour per address. Signing in once per run stays far below that whatever the number of tests. The token lasts 12 hours, longer than any run.
- **Alternatives**: going through `access.html` in every Plus test (slow, and would hit the quota).

## R7. Expected text without pinning wording

- **Decision**: A helper reads `wwwroot/i18n/en.json` and `es.json` from the repository. Tests find elements by role, id, `name` or `data-*`. Where they check text, they compare with those files:
  - A key's text with its tags removed.
  - A message with placeholders becomes a pattern: the text around each `{placeholder}` is exact, and the placeholder matches anything.
- **Rationale**: The translation handler rewrites `es.json`, and agent handlers edit HTML text. Reading the same files the page reads means those changes don't break tests (FR-006).
- **Language check**: after switching to Spanish, every visible `[data-i18n]` element whose Spanish text has no placeholder must show that text, compared after normalising whitespace and removing tags. Switching back must show the English. Placeholders are filled by scripts and are covered by the flows that use them.

## R8. Layout baselines

- **Decision**: a helper, `expectLayout(page, name, targets)`:
  - It measures each target's `getBoundingClientRect()` (x, y, width and height, measured from the top-left corner of the element's section - the inputs tile, the `.withdrawal-focus` bar or the chart tile - and rounded to 0.5 px) after the page is idle: fonts loaded and no pending requests.
  - It compares the measurements with `tests/browser/baselines/layout/<name>.json`, using one tolerance in px.
  - It fails with a list of every element that moved, appeared or disappeared, giving the page, the window size, the element and the difference.
  - Running Playwright with `--update-snapshots` (`npm run test:update`) rewrites the baselines instead of comparing.
  - `updateSnapshots` is `'none'` in CI, so a missing baseline fails there. Locally it is `'missing'`, so a new layout test records its first baseline.
- **Section origins**: the agent-title-change handler may edit only `wwwroot/*.html`, never a baseline. Measuring from the page origin would let a longer, wrapping title move every element and fail a PR the handler can't fix. So positions are measured within each section, and the page header isn't measured.
- **Rationale**: Playwright's own snapshot matchers compare images or exact text. Neither gives a per-element tolerance in px, so a small helper (about 100 lines) does what #139 did by hand. Using Playwright's own update flag means there's one update command for everything.
- **Fonts**: the pages use Arial/Helvetica. Linux CI has no Arial, but Playwright's system packages install Liberation Sans, which has Arial's metrics. That's why one baseline with a small tolerance is realistic.
- **Tolerance**: start at 3 px. The build records the baseline on Windows, runs it in CI, and sets the tolerance to the largest difference seen plus 1 px, with a floor of 2 px. If CI differs by more than 6 px, stop and report it to the owner before going on: it would mean the platforms don't draw alike and the clarified approach needs another look.
  - **Outcome (2026-12-28)**: with the tolerance at 0, Windows repeated every measurement exactly and CI differed by 0.5 px on 37 elements and 1 px on 14 (money fields 1 px narrower), so the tolerance is 2 px.
- **Alternatives**: a baseline per platform, or only Linux (both declined in clarify); image comparison (declined in clarify).

## R9. Window sizes for layouts

- **Decision**: three sizes, each matching a layout the pages have:
  - `desktop` 1280×900: inputs and chart side by side; tabs in two columns.
  - `wide` 1600×1000 with the chart hidden: the inputs tile's content is over 900 px, so #139's three columns apply.
  - `narrow` 820×1000: the tiles stack, at 900 px and narrower.

  The Optimizer has no Hide chart, so it uses `desktop` and `narrow`.
- **Rationale**: These are the layouts that exist (spec FR-013). There's no phone size in this version.

## R10. Covering every field

- **Decision**: a **field inventory** per page (`tests/browser/fields/runner.js`, `optimizer.js`): each input by its `name` (rows by a pattern such as `annuityMonthlyAmount{i}`), its tab, kind, a valid sample, and where the field has a rule, an invalid sample and the `en.json` key of its message.
  - A data-driven test uses each entry as a Plus visitor: fill, pick, tick, add or remove rows. It then checks the response: money formatting, the validity message (matched by R7's pattern), and Run stopping on the field and opening its tab.
  - A **coverage guard** test fails when the page has a named input the inventory lacks, or the inventory names one the page lacks. A field added later fails CI until it's covered. That's what keeps browser checks permanent (story 1).
- **Rationale**: One inventory turns "every field" into data, and the guard makes coverage self-checking. The inventory is written from a review of `master` after #151 and #153 are deployed (spec FR-013), not now.
- **Alternatives**: one hand-written test per field (dozens of near-identical tests, and nothing notices a new field).

## R11. CI

- **Decision**: new steps in the existing `test` job of `.github/workflows/ci.yml`, after the Node tests:
  1. Set up the npm cache for `tests/browser/package-lock.json`.
  2. `npm ci`.
  3. Cache `~/.cache/ms-playwright`.
  4. `npx playwright install --with-deps chromium`.
  5. `npx playwright test`.
  6. Upload `tests/browser/playwright-report/` and `tests/browser/test-results/` as `browser-test-results` with `if: always()`, kept 14 days.

  In CI: 2 workers, `retries: 0`, `forbidOnly`, `trace: 'retain-on-failure'`, `screenshot: 'on'`, and the `list` and `html` reporters.
- **Rationale**: In the same job, the result rides the existing pass/fail check and the commit status the agent-dispatched runs report, with no new status context. `retries: 0` keeps flakiness visible (FR-005, SC-003). `screenshot: 'on'` keeps a picture of every test's last state for review (FR-010).
- **Time**: the browser and system packages take about 1 minute uncached, the publish under 30 s and the suite an estimated 2-3 minutes with 2 workers. The total should be within SC-004's 5 minutes. The build measures it. If it's over, split the browser tests into their own job in parallel, which needs its own dispatched-status step.
- **The deploy workflow** is unchanged (spec Assumptions).

## R12. Waiting and reliability

- **Decision**: only web-first assertions and locators (`expect(locator).toBeVisible()`, `toHaveText`, `toHaveAttribute`, `toHaveValue`) and `waitForURL`/`waitForEvent`. No `waitForTimeout`, no loops, no `retries`. A lint check in the suite's own test fails if any test file contains `waitForTimeout` or `setTimeout`.
  - A run is done when the survival summary is visible.
  - The Optimizer is done when the recommendation card shows its spend.
  - A language switch is done when `<html lang>` changes.
  - A theme switch is done when `data-theme` changes.
- **Rationale**: FR-005 and SC-003. The guard makes the rule enforceable rather than a convention.
- **Speed**: the Optimizer test chooses the smallest **Simulated markets** setting (167), as a Free visitor's request already does, to keep it to a few seconds on CI's cores.

## R13. Instructions

- **Decision**:
  - `CLAUDE.md`: the suite's commands under Commands; a paragraph in the testing description replacing "verification has been manual"; the rule that a visible change's browser checks are written as browser tests; and how to update layout baselines.
  - The constitution: principle III changes "user-visible changes are also checked in a browser" to "checked by browser tests that stay in the repo", and adds the browser suite to the commands that pass before a PR. The version goes to **2.1.0** (MINOR, materially expanded guidance) and Last Amended is updated.
  - The `/feature` skill: gate 3 runs the browser suite and adds browser tests for visible changes; gate 4's "check it in a browser" becomes the suite plus watch mode.
- **Rationale**: FR-011 and story 1. The constitution and `CLAUDE.md` must agree (its Governance section).
