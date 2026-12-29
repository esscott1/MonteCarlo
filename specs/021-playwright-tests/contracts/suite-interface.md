# Contract: the browser suite's interface

What developers, agents and CI can rely on. Changing any of it means changing `CLAUDE.md` and the `/feature` skill too.

## Commands (run in `tests/browser/`)

| Command | Does | Exit |
|---|---|---|
| `npm ci` | Installs the pinned Playwright. Run once, and after the lockfile changes. | 0 on success |
| `npx playwright install chromium` | Downloads the matching Chromium. Run once per Playwright version; CI adds `--with-deps`. | 0 on success |
| `npm test` | Publishes the web app, starts it on 127.0.0.1:5291 with fresh run-time settings, runs every browser test in Chromium, then stops the app. | 0 if every test passed, otherwise non-zero |
| `npm run test:ui` | The same in Playwright's watch mode (UI mode): each test's steps are shown in the browser and can be rerun one by one. | n/a |
| `npm run test:update` | `npm test` with `--update-snapshots`: rewrites the layout baselines instead of comparing them. Review and commit the diff. | 0 if every test passed |
| `npx playwright show-report` | Opens the last run's HTML report. | n/a |

Arguments after `--` go to Playwright, for example `npm test -- flows/theme.spec.js` or `npm test -- -g "Hide chart"`.

## Guarantees

- **Isolation**: never uses or changes `MonteCarloSimulation.Web/App_Data/*`, a developer's user-secrets, or anything on port 5091.
- **No network**: no request leaves the machine, from the app or from the browser. A browser request elsewhere fails the test.
- **No secrets**: the Plus access code exists only in the run's memory and the started app's environment.
- **No waiting by time**: no test file contains `waitForTimeout` or `setTimeout`, and a guard test enforces it. Failed tests are not retried.
- **No wording pinned**: expected text comes from `wwwroot/i18n/*.json`, and elements are found by role, id, `name` or `data-*`.
- **Layout tolerance**: one, `TOLERANCE_PX` in `support/layout.js`, 2 px. Measured 2026-12-28: Windows repeats every measurement exactly, and Linux CI differs from the Windows baselines by at most 1 px.
- **How it runs**: two workers at once. Each worker loads both pages once before its first test (a worker fixture in `support/fixtures.js`), because on the owner's Windows machine a new browser's first script loads can stall for up to a minute; that load checks nothing and isn't a retry. An action that can't happen fails in 10 s.
- **Unchanged neighbours**: `dotnet test MonteCarlo.sln` and `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"` neither run nor need the suite.

## Adding a browser test

1. Put a `*.spec.js` file in `tests/browser/flows/`, and import `test` and `expect` from `../support/fixtures.js`. That gives you the offline guard, `freePage`/`plusPage`, `text()` for translations and `expectLayout()`.
2. Add any new input to the field inventory (`tests/browser/fields/*.js`), or the coverage guard fails.
3. For a layout change, run `npm run test:update` and commit the baseline diff with the change.
4. Nothing in CI changes: every `flows/*.spec.js` runs.

## CI

- **Where**: the `test` job of `.github/workflows/ci.yml`, on every pull request and on the agent pipeline's dispatched runs, after the Node tests.
- **Fails when**: any browser test fails.
- **Time**: about 1.5 minutes for the browser steps (packages, Chromium, the suite of 223 tests), measured 2026-12-28; under 5 minutes, so they stay in the `test` job.
- **Artifact**: `browser-test-results` (the HTML report, screenshots, and traces of failures), uploaded pass or fail and kept 14 days.
