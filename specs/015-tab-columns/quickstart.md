# Quickstart: check the wide tab columns in a browser

The check is scripted, so its numbers go into the PR: headless Chrome driven over the DevTools Protocol by a Node script the coding agent writes in its scratchpad (not committed), as on #136. `Emulation.setDeviceMetricsOverride` (`width`, `height: 900`, `deviceScaleFactor: 1`, `mobile: false`) sets each window width exactly. Chrome is at `C:\Program Files\Google\Chrome\Application\chrome.exe`; start it with `--headless=new --remote-debugging-port=<free port> --user-data-dir=<a new folder in the scratchpad>`.

## Run

From the worktree `C:\src\MonteCarlo-139-tab-columns`, start the app on a port no other agent uses, with a throwaway Plus access code in the process's environment only (never written to a file):

```powershell
$env:Tiers__Plus__AccessCode = "<a random throwaway string>"; dotnet run --project MonteCarloSimulation.Web --urls http://localhost:5139
```

Free and Plus each run in their own Chrome, started with its own new `--user-data-dir` folder: the `tier-access` cookie lasts the browser session, so a profile that has entered the code can't record a Free case. The Free profile never opens the access page. Plus: in its own profile, open `http://localhost:5139/access.html?tier=Plus`, enter the code in `#access-form`'s `code` field and submit. Plus is on offer by default (`FeatureManagement` `TierPlus`), so don't touch Observe's switches. Stop only the app and the Chrome you started when done.

## What the script records

- **Geometry** of the inputs tile, for one page, window width, tier and chart state: for each of the six tabs (activate each one, Demographics included, by clicking its `[role="tab"]` button, in every case: the page remembers the last tab in localStorage, so the tab shown on load can't be assumed), every visible element inside `.tabs-tile` (`getClientRects().length > 0`), identified by its DOM path (tag and child index from the tile), with its `getBoundingClientRect()` relative to the tile's, rounded to 0.5px; plus the tile's own size. On the Scenario runner as Plus, press **Add annuity** once before recording the Annuity tab, so a row is included. Hide the chart with `#chart-toggle` where a case says hidden.
- **Settling**: record only once the page has settled: after load, wait for `I18n.ready` and `Paywall.ready` and a short pause (fonts, `Inputs.sizeInputs`); after **Add annuity**, wait until the row's suggested SPIA rate has loaded (or a fixed pause of a second or two), so the baseline and the later run record the same state.
- **Columns**: `getComputedStyle(panel).gridTemplateColumns` split into tracks, for `#panel-demographics` and `#panel-money` (a hidden panel computes no tracks, so read each while its tab is active).

## Steps

1. **Baseline, before any CSS change** (tasks.md's baseline task): record the geometry for every case below into `baseline.json` in the scratchpad.
   - Scenario runner, Free and Plus: chart shown at 1,200px and 900px; chart hidden at 905px, 920px, 935px, 1,000px and 1,200px; Married filing jointly ticked, chart shown and hidden, at 1,200px, and chart hidden at 1,000px.
   - Optimal page, Free and Plus: 1,200px and 900px.
2. **After the change**, record the same cases into `after.json` and compare:
   - **SC-002 / FR-002**: every chart-shown case (1,200px and 900px), every Optimal-page case and the chart-hidden 905px, 920px and 935px cases (tiles below the 926px threshold, which the spec's Assumptions keep as today) are identical to the baseline, element for element. Report the number of cases and elements compared and any difference (there should be none).
   - **FR-004**: at 1,200px and 1,000px with the chart hidden, the Asset Classes, Other Income, Employment and Annuity tabs are identical to the baseline; only Demographics and Your Money differ.
   - **The suggested SPIA rate**: a difference found only inside `.annuity-rate` (the rate's text, which changes if the weekly fetch writes `App_Data/spia-index.json` between the baseline and this run) is reported as that, not as a CSS change; any other difference is a layout difference.
3. **SC-001**, 1,200px, chart hidden, Free and Plus (record the tile's border-box and content-box widths):
   - Demographics has three column tracks; Plan start date, Birthdate and the filing status share a top (row 1: at least three fields), Horizon and Iterations are in row 2; Birthdate's left edge is less than the tile's left plus half its width.
   - Your Money has exactly three tracks; Tax Deferred, Roth and Brokerage share a top and their lefts increase in that order, with no empty track; the grand total is below all three and spans the panel's content width.
   - **Just above the threshold**, 1,000px, chart hidden, Free and Plus (the tile about 950-970px, its content box about 925-945px, just over the threshold: the narrowest three-column layout): record the tile's border-box and content-box widths; Demographics and Your Money have three tracks with the same row-1 and order checks as at 1,200px, and neither panel nor the tile overflows sideways (`scrollWidth <= clientWidth`).
4. **Married**: at 1,200px and 1,000px with the chart hidden, tick Married filing jointly: the hint shows inside the filing status's cell (its right edge at or inside the fieldset's), and no panel overflows sideways (`scrollWidth <= clientWidth` for the panel and the tile).
5. **Resize**: with the chart hidden, go 1,200px → 920px → 1,200px: Your Money's tracks go 3 → 2 → 3, and at 920px its geometry equals the baseline's 920px hidden case.
6. **Flyouts and tips** (the tile is now a container), chart shown and hidden at 1,200px:
   - Free: focus a Your Money paid badge (`.paid-badge` in the Roth legend; paywall.js opens its `.paid-tip` on hover, focus or tap). The tip is visible and `document.elementFromPoint` at its centre is inside it.
   - Plus: on the Annuity tab, click the footnote link in `p.annuity-owned` (`.footnote-ref`). Its `.footnote-tip` shows, `elementFromPoint` at its centre is inside it, and its right edge is within the window.
7. **Show again**: press **Show chart** at 1,200px: every tab's geometry equals the baseline's 1,200px chart-shown case.

Note any step that couldn't be run, and why, for the PR description.
