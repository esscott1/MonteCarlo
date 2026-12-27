# Data model: Browser tests with Playwright

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Date**: 2026-12-27

The suite stores no application data. These are the test-side records it reads and writes.

## Run-time settings (made per run, never committed)

| Field | Made by | Given to the app as | Notes |
|---|---|---|---|
| `E2E_PORT` | config, fixed 5291 | `--urls http://127.0.0.1:5291` | Never 5091, a developer's own copy. |
| `E2E_DATA_DIR` | config, `fs.mkdtempSync` | `SiteFlags__Path`, `Visits__Path`, `SpiaRates__Path` (files inside it) | Fresh each run. The site switches start at their defaults (Plus on, Pro off, Gordon on). |
| `E2E_PLUS_CODE` | config, 24 random bytes, base64url | `Tiers__Plus__AccessCode` | Only in process memory and the app's environment. |
| SPIA index URL | config, constant | `SpiaRates__IndexUrl=http://127.0.0.1:9/` | Fetches fail at once, and the seed figures are used. |

The settings are made once in the runner's main process and shared with the workers through `process.env` (research R4).

## Plus storage state

- `tests/browser/.auth/plus.json`: the browser cookies after `globalSetup` signs in with `E2E_PLUS_CODE`. Gitignored and rewritten each run.

## Layout baseline (committed)

One file per page and window size: `tests/browser/baselines/layout/<page>-<size>[-<variant>].json`, such as `runner-desktop-demographics.json` or `runner-wide-chart-hidden-your-money.json`.

```json
{
  "page": "runner",
  "size": { "name": "wide", "width": 1600, "height": 1000 },
  "variant": "chart-hidden / Your Money tab",
  "section": ".tabs-tile",
  "elements": {
    "#tab-your-money": { "x": 24, "y": 312.5, "width": 1152, "height": 410 },
    "[name=taxDeferred]": { "x": 48, "y": 360, "width": 141.5, "height": 30 }
  }
}
```

- **Keys** are the selectors the test measured: ids, `name` attributes, or stable classes. They are never text.
- **Values** are CSS px from the top-left corner of the element's section (the inputs tile, the `.withdrawal-focus` bar or the chart tile), rounded to 0.5. The page header is never measured: the title handler may change its text (research R8).
- **Rules**:
  - On compare, each element must exist, and each of x, y, width and height must be within the tolerance.
  - An element in the page and not the file, or the other way round, fails too.
  - `--update-snapshots` rewrites the whole file. The file is reviewed in the PR's diff.
- **Tolerance**: one number for the suite, in `tests/browser/support/layout.js`, set by measurement (research R8).

## Field inventory (committed, written after #151 and #153 are deployed)

One module per page: `tests/browser/fields/runner.js` and `optimizer.js`, exporting a list of entries.

| Field | Meaning |
|---|---|
| `name` | The input's `name`, or a pattern with `{i}` for row inputs (`annuityMonthlyAmount{i}`). |
| `tab` | The tab panel's id. |
| `kind` | `money`, `number`, `percent`, `date`, `radio`, `checkbox`, `select` or `text`. |
| `valid` | A value to enter, and what the page should show afterwards, such as the formatted money. |
| `invalid` | Optional. A value that breaks the field's rule, and the `en.json` key of its message. |
| `rows` | For row inputs: the button that adds a row, the row selector and the most rows allowed. |
| `requires` | Optional. The `data-requires` feature, for inputs only a paid tier may use. |

**The coverage guard** compares the inventory with the page:
- every enabled named control inside the page's inputs form, on every tab, with rows added up to their maximum, must match one entry;
- every entry must match at least one control.

## Expected text

Read at run time from `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`. Never copied into tests (research R7).

## Test results (CI artifact, never committed)

`tests/browser/playwright-report/` (the HTML report) and `tests/browser/test-results/` (each test's last screenshot, and for failures its trace). Uploaded as `browser-test-results` and kept 14 days.
