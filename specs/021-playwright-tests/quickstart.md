# Quickstart: validating the browser suite

**Feature**: [spec.md](spec.md) | **Interface**: [contracts/suite-interface.md](contracts/suite-interface.md)

## Prerequisites

- .NET 10 SDK and Node 22. From Git Bash or PowerShell in `C:\src\MonteCarlo-145-playwright-tests\tests\browser`:

```bash
npm ci
npx playwright install chromium
```

## 1. The suite runs and passes (FR-001, FR-002, FR-004)

```bash
npm test
```

**Expected**: the app is published and started on 127.0.0.1:5291; every test passes; the app stops; exit 0. Then `npx playwright show-report` lists the flows (runner, chart toggle, Optimizer hand-off, language, theme, tiers, fields, layout, guards).

## 2. Watch mode (FR-002)

```bash
npm run test:ui
```

**Expected**: Playwright's UI opens. Choosing a test shows each step on the page as it runs.

## 3. Nothing shared is touched (FR-008, SC-006)

Before and after step 1, compare `MonteCarloSimulation.Web/App_Data/` (hashes of `site-flags.json`, `visits.json`, `spia-index.json`, or their absence). Have your own copy running on 5091 during step 1.

**Expected**: the files are identical, and your copy keeps running. Its next `dotnet build` isn't blocked.

## 4. Breaking things fails the right test (SC-002, SC-005)

One at a time, then revert each:

- In `index.html`, add `hidden` to the Run button. **Expected**: the runner flow fails.
- In `styles.css`, add `padding-top: 12px` to one tab's grid (for example `#panel-money { padding-top: 12px; }`; a 12 px `margin-top` collapses into the tab list's larger margin and moves nothing). **Expected**: the layout check fails for that tab at every window size, naming the moved elements, the page and the window size.
- Delete one Spanish key's text in `es.json` (or the key). **Expected**: the language flow fails, naming the key.
- Add an `<input name="probe">` to a Scenario runner tab. **Expected**: the coverage guard fails, naming `probe`.
- Add `await page.waitForTimeout(100)` to a test. **Expected**: the timing guard fails.

## 5. Updating a baseline (FR-009)

Make an intended layout change, then:

```bash
npm run test:update
```

**Expected**: the baseline JSON is rewritten, its `git diff` shows only the moved elements, and `npm test` passes again.

## 6. CI (FR-003, FR-010, SC-003, SC-004)

Push the branch and open the PR.

**Expected**:
- The CI check runs the browser steps after the Node tests and passes.
- The run has a `browser-test-results` artifact with the report and screenshots.
- The browser steps take no more than 5 minutes.
- Rerunning the workflow 10 times gives 10 passes.

## 7. Instructions (FR-011, SC-007)

Read `CLAUDE.md`'s Commands and testing text, the constitution's principle III and the `/feature` skill's gates 3 and 4.

**Expected**: they say a visible change's browser checks are written as browser tests, and give the commands above. Following them alone, add a throwaway test and see it run in CI. Then remove it.
