---
description: "Tasks: More tab columns when the Scenario runner's inputs are wide"
---

# Tasks: More tab columns when the Scenario runner's inputs are wide

**Input**: `specs/015-tab-columns/` — spec.md (approved, minimal scope), plan.md (the design: read its "Design" section before starting), research.md, quickstart.md (the browser check)

**Prerequisites**: work in the worktree `C:\src\MonteCarlo-139-tab-columns` on branch `feature/139-tab-columns` (draft PR #141), never in `C:\src\MonteCarlo`

**Tests**: wanted (the constitution: new behaviour comes with tests that pin it). A PagesTests pin is written first and fails until the CSS is in; the layout itself is checked in a real browser (quickstart.md), including a before/after geometry comparison whose baseline is taken in Setup, before any CSS change.

**Scope guard**: everything under the spec's "Out of scope" stays out. In particular: no change to `index.html`, `optimal.html` (no class or attribute on `<div class="tabs-tile">`), any script, `en.json`/`es.json`, `docs/i18n-review.csv`, any server, API or Core code; no rule for Asset Classes, Other Income, Employment, Annuity or `.annuity-row`; no new colours; no `!important`.

**Files** (UTF-8, CRLF line endings in the working copy; keep each file's BOM state as it is now): `MonteCarloSimulation.Web/wwwroot/styles.css` starts with a BOM (bytes EF BB BF); `MonteCarloSimulation.Web.Tests/PagesTests.cs` and `CLAUDE.md` have no BOM. Edit with the Edit tool (not `sed -i`, which writes LF in Git Bash). No prices or dollar costs in anything committed.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story the task serves (US1, the only story)

---

## Phase 1: Setup

**Purpose**: start from current master, and record today's layout before anything changes

- [ ] T001 In `C:\src\MonteCarlo-139-tab-columns`, run `git status` (clean, on `feature/139-tab-columns`), `git fetch origin`, and if `git rev-list --count HEAD..origin/master` is above 0, `git merge origin/master` (commit the merge). Then `dotnet build MonteCarlo.sln` succeeds (if it fails with `MSB3021`/`MSB3027`, a `MonteCarloSimulation.Web` process started from this worktree is holding the exe: stop that one only).
- [ ] T002 Baseline geometry, before any CSS change (quickstart.md, "Run", "What the script records" and step 1). Write a Node script in your scratchpad (not in the repo) that drives headless Chrome over the DevTools Protocol (`C:\Program Files\Google\Chrome\Application\chrome.exe --headless=new --remote-debugging-port=<free port> --user-data-dir=<new scratchpad folder>`, one Chrome with its own new profile folder for the Free cases and another for the Plus cases, since the `tier-access` cookie lasts the browser session; the Free profile never opens the access page; `Emulation.setDeviceMetricsOverride` with `width`, `height: 900`, `deviceScaleFactor: 1`, `mobile: false`) and records, per case, every visible element's box inside `.tabs-tile` relative to the tile for each of the six tabs (clicking each tab's button, Demographics included, in every case: the last tab is remembered in localStorage), plus `#panel-demographics`'s and `#panel-money`'s computed `gridTemplateColumns`. Start the app in the background from the worktree with a throwaway Plus code in the process environment only: `$env:Tiers__Plus__AccessCode = "<random string>"; dotnet run --project MonteCarloSimulation.Web --urls http://localhost:5139` (never write the code to a file). Record every case in quickstart.md step 1 (Scenario runner Free and Plus: chart shown at 1200 and 900; chart hidden at 905, 920, 935, 1000 and 1200; Married ticked, shown and hidden, at 1200, and hidden at 1000; Optimal page Free and Plus at 1200 and 900) into `baseline.json` in the scratchpad. Plus means entering the code on `http://localhost:5139/access.html?tier=Plus` (`#access-form`, field `code`). Keep the script and `baseline.json` for T009, and stop the app and Chrome you started.

---

## Phase 2: Foundational

None: the feature is one stylesheet change on existing pages; nothing blocks it beyond Setup.

---

## Phase 3: User Story 1 - Use the freed width for more fields side by side (Priority: P1) 🎯 MVP

**Goal**: with the chart hidden and the inputs tile's content box at least 900px wide, Demographics and Your Money show three columns in today's order (filing status one cell, Roth one row, grand total across); every other tab, every chart-shown width and the Optimal page stay exactly as today (FR-001 to FR-004).

**Independent Test**: quickstart.md steps 2-3 at 1,200px: with the chart hidden, Demographics has Plan start date, Birthdate and Filing status in row 1 and Your Money its three boxes in one row (SC-001); with the chart shown, every tab's geometry equals the baseline (SC-002).

### Test for User Story 1 (write first; it fails until T004 is done)

- [ ] T003 [US1] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, add a `[Fact]` right after `YourMoney_StacksBrokerageUnderTaxDeferred` (about line 564), with the comment above it in the file's style:

  ```csharp
  // More tab columns (#139): the inputs tile is a size container (set in CSS: the markup is captured literally), and once
  // its content box is wider than the tile can be with the chart shown, the hidden chart's layout gives Demographics and
  // Your Money three columns, the filing status one cell and Roth one row; no other tab changes
  [Fact]
  public async Task ScenarioRunner_WideInputsTile_GivesDemographicsAndYourMoneyThreeColumns()
  ```

  It reads `/styles.css`, `/index.html` and `/optimal.html` with `GetAsync` and asserts:
  - The container is its own rule (not the shared `.tabs-tile, .graph-tile` one): `Assert.Matches(@"(?m)^\.tabs-tile\s*\{[^}]*container-name:\s*inputs-tile;[^}]*container-type:\s*inline-size;", css)`.
  - Both pages still contain the literal `<div class="tabs-tile">` (`Assert.Contains(@"<div class=""tabs-tile"">", html)` for each).
  - Exactly one wide block: `var wide = Assert.Single(Regex.Matches(css, @"@container inputs-tile \(min-width: (\d+)px\) \{(.*?)\r?\n\}", RegexOptions.Singleline));`.
  - Its threshold, with the comment `// the spec's FR-001 threshold: 900px of content, clear of the 842px the tile can have with the chart shown`: `Assert.Equal("900", wide.Groups[1].Value);`.
  - With `string rules = wide.Groups[2].Value;`:
    `Assert.Matches(@"\.inputs-layout\.chart-hidden :is\(#panel-demographics, #panel-money\)\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)", rules);`
    `Assert.Matches(@"\.inputs-layout\.chart-hidden #panel-demographics > \.filing-status\s*\{[^}]*grid-column:\s*auto", rules);`
    `Assert.Matches(@"\.inputs-layout\.chart-hidden #panel-money > \.span-two-rows\s*\{[^}]*grid-row:\s*auto", rules);`
  - Scope: `string[] selectors = Regex.Matches(rules, @"([^{}]+)\{").Select(m => m.Groups[1].Value.Trim()).ToArray();` then `Assert.Equal(3, selectors.Length);` and `Assert.All(selectors, s => { Assert.StartsWith(".inputs-layout.chart-hidden ", s); Assert.Matches("#panel-(demographics|money)", s); Assert.DoesNotMatch("panel-(assets|income|employment|annuity)|annuity|one-column", s); });`.

  Run `dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~ScenarioRunner_WideInputsTile"` and confirm it fails (on the container assertion).

### Implementation for User Story 1

- [ ] T004 [US1] In `MonteCarloSimulation.Web/wwwroot/styles.css` (plan.md, Design 1-3; the file starts with a BOM and uses CRLF: keep both):
  1. Right after the `.tabs-tile, .graph-tile { ... }` rule (about line 316-322), add, with this comment:
     ```css
     /* The inputs tile is a size container, so the wide layout below follows the tile's width, not the window's (#139). Set
        here, not in the markup, which PagesTests captures literally; inline-size containment changes no positioning */
     .tabs-tile {
         container-name: inputs-tile;
         container-type: inline-size;
     }
     ```
     Don't add it to the shared `.tabs-tile, .graph-tile` rule (the chart tile isn't a container) and don't touch that rule.
  2. Right after the `.field-grid .span-two-rows { grid-row: span 2; }` rule (about line 406), add, with this comment, and no comment inside the block (T003 reads the selectors between its braces):
     ```css
     /* More tab columns (#139): with the chart hidden and the tile's content box at least 900px (with the chart shown it is
        never wider than 842px: an 868px tile less padding and border), Demographics and Your Money take three columns in the
        page's order: the filing status one cell in its place, Roth one row beside Tax Deferred and Brokerage, the grand total
        still across. Scoped by id: the other tabs, the Optimal page and every chart-shown width keep the rules above. */
     @container inputs-tile (min-width: 900px) {
         .inputs-layout.chart-hidden :is(#panel-demographics, #panel-money) {
             grid-template-columns: repeat(3, minmax(0, 1fr));
         }

         .inputs-layout.chart-hidden #panel-demographics > .filing-status {
             grid-column: auto;
         }

         .inputs-layout.chart-hidden #panel-money > .span-two-rows {
             grid-row: auto;
         }
     }
     ```
     The block's closing `}` is at the start of its line (T003's regex ends the block at the first `\n}`).
  3. Update two existing comments, changing nothing else in their rules:
     - Above `.tab-panel.field-grid` (about line 362), replace the comment with: `/* Each tab's fields and boxes in two columns where two fit (each at least half the panel and 11rem), else one; with the` / `   chart hidden in a wide tile, Demographics and Your Money take three (the @container block below). Widths come from` / `   Inputs.sizeInputs. */` (three lines).
     - Above `.field-grid .span-two-rows`, replace the comment with: `/* A box beside two shorter ones takes both their rows, so they stack with no gap: Roth on Your Money (Tax Deferred,` / `   then Brokerage, in the first column). In the wide layout below it takes one row, the three boxes side by side */` (two lines).
  Don't change `.field-grid`, `.tab-panel.field-grid`, `.one-column`, `.span-all`, `.annuity-row`, `.inputs-layout` or `.inputs-layout.chart-hidden`.
- [ ] T005 [US1] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, update two comments to describe the narrow layout, keeping the tests' names, attributes and regexes exactly as they are:
  - Above `InputTabs_FitTheirFields_InTwoColumns` (about lines 517-518), the comment becomes: `// Inputs.sizeInputs fits each field to its default, so no input on the tabs carries its own width; the boxes that` / `// hold a table, the filing status choice and the grand total span every column of a tab's two-column layout (in` / `// the wide layout with the chart hidden the filing status takes one cell: #139)`.
  - Above `YourMoney_StacksBrokerageUnderTaxDeferred` (about line 551), the comment becomes: `// Your Money, in two columns: Roth spans the second column's two rows, so Brokerage sits right under Tax Deferred` / `// in the first (in the wide layout with the chart hidden the three sit in one row: #139)`.
- [ ] T006 [US1] Run `dotnet test MonteCarloSimulation.Web.Tests --filter "FullyQualifiedName~PagesTests"`: T003's test and every existing PagesTests test pass (depends on T003-T005).

**Checkpoint**: User Story 1 works and is pinned; the rest is records and verification.

---

## Phase 4: Polish & Cross-Cutting Concerns

- [ ] T007 [P] In `CLAUDE.md` (the worktree's; no BOM, CRLF), make exactly these three replacements in the Architecture section's Scenario runner text (each old text occurs once):
  1. `with \`.span-all\` cells - the Asset Classes table, the filing status, the grand total - across both;` becomes `with \`.span-all\` cells - the Asset Classes table, the filing status, the grand total - across both (with the chart hidden in a wide tile, Demographics and Your Money take three: see Hide chart below);`
  2. `Roth beside them spanning both rows (\`.span-two-rows\`, shared with the Optimizer's tab)` becomes `Roth beside them spanning both rows (\`.span-two-rows\`, shared with the Optimizer's tab), or the three in one row in the wide layout`
  3. `so a language switch keeps it right. It plots \`output.balanceBands\`` becomes `so a language switch keeps it right. **More columns when wide** (#139): the inputs tile is a named size container (\`.tabs-tile { container-name: inputs-tile; container-type: inline-size; }\`, in CSS since \`PagesTests\` captures \`<div class="tabs-tile">\` literally), and while the chart is hidden and the tile's content box is at least 900px (\`@container inputs-tile (min-width: 900px)\`, its rules rooted at \`.inputs-layout.chart-hidden\`; with the chart shown or the tiles stacked the tile is never wider than 868px, 842px of content), Demographics and Your Money take three columns in the page's order: the filing status one cell in its place (\`grid-column: auto\`), Roth one row (\`grid-row: auto\`), the grand total still across. The other tabs, the Optimal page and every width the tile had before keep their layout; no markup changed. The chart plots \`output.balanceBands\``
  (The backslashes above only mark the backticks in this list; CLAUDE.md has plain backticks.) Change nothing else in CLAUDE.md, and nothing in `.specify/memory/constitution.md` (no principle changes).
- [ ] T008 Run `dotnet test MonteCarlo.sln -c Release` and, from Git Bash in the worktree, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. Both pass with no failures; record the pass counts (per test project and the Node total) for the PR. Fix any failure before going on.
- [ ] T009 Real-browser check (quickstart.md steps 2-7) with T002's script, the app started again exactly as in T002 (new throwaway code, port 5139, background): record `after.json` for the same cases (same two profiles, every tab clicked) and compare with `baseline.json`, reporting a difference found only inside `.annuity-rate` (the suggested SPIA rate's text, which changes if the weekly fetch writes `App_Data/spia-index.json` between the runs) as that, not as a CSS change; measure SC-001 at 1,200px with the chart hidden, Free and Plus (the tile's border-box and content-box widths, Demographics' and Your Money's track counts, the row-1 tops, Birthdate's left against the tile's midpoint, the three boxes' tops and lefts, the grand total's position and width); the same track, order and no-overflow checks at 1,000px with the chart hidden (just above the threshold), with FR-004's other tabs identical there too; the Married check at 1,200px and 1,000px; the resize 1200 → 920 → 1200; the paid-badge flyout (Free) and footnote tip (Plus) checks, chart shown and hidden; Show chart again. Record for the PR: the number of cases and elements compared and the differences found against quickstart.md step 2's expectations (expected: none outside Demographics and Your Money at 1,200px and 1,000px with the chart hidden, Married cases included), the SC-001 figures, and any step that couldn't be run and why. Stop the app and Chrome you started. If a comparison that should be identical isn't, fix the CSS (within the plan's design) and rerun T006, T008 and T009.
- [ ] T010 **STOP and report; do not commit or push.** Report to the agent that launched you: the files changed (`git status --short` and `git diff --stat`), T008's pass counts, T009's figures and differences, and any step not run. The Architect reviews the local diff before anything is committed; T011 runs only after that review, with any fixes it asks for included (rerun T006, T008 and the affected T009 steps after a fix).
- [ ] T011 After the Architect's review (and any fixes it asked for), tick this file's tasks `[X]`, then stage by path only: `git add MonteCarloSimulation.Web/wwwroot/styles.css MonteCarloSimulation.Web.Tests/PagesTests.cs CLAUDE.md specs/015-tab-columns/tasks.md` (if `git status` shows a `.gitignore` change, review it before deciding whether to stage it; stage nothing else, and nothing under `docs/`). Commit as "#139 Demographics and Your Money take three columns when the inputs tile is wide" with a blank line and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, and push with `timeout 90 git push` to `feature/139-tab-columns`. Then write draft PR #141's description with the repo's `pr-description` skill: what changed and why (the container, the threshold, the scoped rules), the evidence (T008's pass counts, T009's comparison counts and SC-001 figures), and the steps not run; keep "Closes #139" and end with the line "🤖 Generated with [Claude Code](https://claude.com/claude-code)"; no prices or dollar costs. `gh pr edit` fails in this repo, so write the body to a file in your scratchpad and run `gh api -X PATCH repos/esscott1/MonteCarlo/pulls/141 -F body=@<file>`. Wait for CI (`gh pr checks 141 --watch`) to pass and report its result. Keep the PR a draft: don't mark it ready, approve or merge it; that's the owner's gate.

---

## Dependencies & Execution Order

- **Setup**: T001, then T002 (the baseline must be recorded before T004 changes `styles.css`).
- **US1**: T003 (the failing test) first; then T004 (`styles.css`) and T005 (`PagesTests.cs` comments, after T003 in the same file); T006 after both.
- **Polish**: T007 (`CLAUDE.md`) can run any time after T002, in parallel with T003-T006; T008 after T006 and T007; T009 after T008; T010 stops for the Architect's review; T011 last, after that review.

### Parallel example (User Story 1)

```text
After T003:
  T004 styles.css (container and wide block)
  T005 PagesTests.cs comments
  T007 CLAUDE.md (Polish, independent file)
Then T006.
```

## Implementation Strategy

One story, so the MVP is the whole feature: Setup with the baseline, the failing pin, the stylesheet change, the pin passing, then the CLAUDE.md record, the full test runs, the browser check against the baseline with SC-001 measured, a stop for the Architect's review, and one commit to the existing draft PR.
