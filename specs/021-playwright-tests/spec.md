# Feature Specification: Browser tests with Playwright

**Issue**: #145 (https://github.com/esscott1/MonteCarlo/issues/145)

**Feature Branch**: `feature/145-playwright-tests`

**Created**: 2026-12-27

**Status**: Draft

**Input**: Issue #145 and the owner's confirmed summary (2026-12-27). Nothing tests the pages in a real browser: the engine's math and the pages' HTML text are tested, but a broken button, a layout that shifts, English left behind after switching to Spanish, or dark mode losing a colour is caught only by hand. The browser checks of recent features (#136, #139) were one-off Chrome DevTools scripts, written during the work and thrown away, so no test fails when a later change breaks what they checked. The owner's goal: browser tests with Playwright, using its Node test runner (the owner's choice), **replace that throwaway script writing**: from now on a feature's browser checks are written as browser tests that stay in the repo and run on every pull request, and the project's instructions say so. Internal test infrastructure; nothing changes for site visitors. Out of scope: replacing PagesTests or the engine tests.

## Background

Today the repo has two kinds of tests. `dotnet test` covers the engine, the Optimizer, the Strategy Lab and the web API (in memory), and `PagesTests` reads the pages' raw HTML. The Node tests cover the page scripts that run without a browser (`run-story.js`, `run-sort.js`, `scenario-link.js`, `date-fields.js`, the Gordon script), the translations and the agent workflows' scripts. CI runs both on every pull request.

What no test does is open a page in a browser and use it. When a feature changes something visible, its browser checks are written by hand as a script for that one piece of work: #136 wrote two, and #139 wrote about 15 KB that needed three attempts before it ran reliably. Each was deleted when the work was done. Their checks (the chart hides and comes back, the tabs gain columns, "nothing else moved") are now protected by nothing.

Playwright drives real browsers and waits for the page by itself, so a test doesn't need hand-written pauses. Its Node test runner also starts the app, compares a page with a saved baseline, keeps screenshots and step-by-step traces of failures, and writes a report.

## Clarifications

### Session 2026-12-27

- Q: Windows and CI's Linux draw text slightly differently, so positions differ by a few pixels; which saved positions do the layout checks compare against? → A: One baseline, compared with a tolerance loose enough to pass on both platforms.
- Q: Are screenshots only kept with each CI run for review, or also compared against saved images? → A: Kept only; no reference images are stored or compared. Movement is the layout checks' job, and colours are checked by the light/dark flow.
- Q: Is an automated accessibility check (axe-core) in this first version? → A: Not now; it's left for a later issue.
- Q: Besides the six flows, should the first version rebuild the checks recent features did by hand? → A: Go further: review the pages on `master` when the suite is built, and cover all of their fields and layouts. Two features in progress now change the layout (#151 and #153), so the build waits until both are deployed.

## User Scenarios & Testing *(mandatory)*

The "users" here are the people and agents who change the app: the owner, Claude in the owner's session, and the agent pipeline's handlers.

### User Story 1 - A feature's browser checks become permanent tests (Priority: P1)

When a feature changes something visible, whoever builds it writes its browser checks as tests in the browser suite, beside the feature's code, instead of a script that is thrown away. The tests run on every later pull request, so a later change that breaks the feature fails a check before it is merged.

**Why this priority**: This is the owner's goal for the feature. Without it, the suite is a one-time set of tests and the throwaway scripts carry on.

**Independent Test**: Read the project's instructions (`CLAUDE.md`, the constitution, the `/feature` skill) and confirm they say a feature's browser checks are written as browser tests, and how to add, run and update one. Then add a small test following those instructions alone and confirm it runs locally and in CI.

**Acceptance Scenarios**:

1. **Given** the project's instructions, **When** someone builds a feature with a visible change, **Then** the instructions tell them to write its browser checks as tests in the browser suite, and the `/feature` skill's build and review gates name that step.
2. **Given** a new browser test added to the suite, **When** a pull request is opened, **Then** CI runs it with the rest of the suite without any change to the CI setup.
3. **Given** a later change that breaks what the test checks, **When** its pull request runs CI, **Then** the browser check fails and names the test.

---

### User Story 2 - The app's main flows are covered in a real browser (Priority: P1)

A first set of browser tests covers the flows the app depends on, so the suite protects something from its first day:

- the Scenario runner runs with its default inputs and shows results (the survival summary, the chart, the per-run table);
- Hide chart and Show chart: the chart tile hides, the inputs take the width, and the chart comes back drawn;
- the Optimizer finds a plan and **Run in Scenario runner** hands it over: the runner opens with the plan's inputs and runs;
- switching to Spanish and back: every visible text that has a translation changes, and switching back restores English;
- light and dark mode: the toggle switches the page's colours, and the choice carries to the other pages;
- a Free visitor sees the paid inputs locked; a Plus visitor (after entering an access code) sees them unlocked;
- **every field and every layout** of the Scenario runner and the Optimizer, as they are on `master` when the suite is built: each input on each tab can be used (typed into, picked, ticked, added and removed where it has rows) and the page responds as it should (its formatting, its validation message, the tab it opens), and each tab's layout (two columns, the wide chart-hidden layout of #139, and stacked at narrow widths) is in the layout baselines.

**Why this priority**: These are the flows that a broken script or style would hurt most, and the ones recent features had to check by hand.

**Independent Test**: Run the suite locally against the app; every flow above passes. Break one on purpose (for example, hide the Run button) and confirm the matching test fails.

**Acceptance Scenarios**:

1. **Given** the Scenario runner with its default inputs, **When** the test presses Run, **Then** it sees the survival summary, the chart and one line per run.
2. **Given** results on screen, **When** the test presses Hide chart, **Then** the chart tile is hidden and the inputs tile takes the full width; **When** it presses Show chart, **Then** the chart is back and drawn.
3. **Given** the Optimizer with its defaults, **When** the test presses Find optimal and then Run in Scenario runner, **Then** the Scenario runner opens with the recommended monthly withdrawal in its form and shows results with the hand-off note.
4. **Given** any of the main pages in English, **When** the test switches to Spanish, **Then** each text with a translation shows its Spanish, and **When** it switches back, **Then** the English returns.
5. **Given** a page in light mode, **When** the test uses the light/dark toggle, **Then** the page's colours are the dark ones, and another page opened afterwards is dark too.
6. **Given** a Free visitor, **When** the Scenario runner loads, **Then** the inputs a paid feature covers are locked; **Given** a visitor who entered a valid Plus code, **Then** those inputs are unlocked.
7. **Given** a Plus visitor on the Scenario runner or the Optimizer, **When** the tests go through every tab, **Then** every input is used at least once (a valid value, and an invalid one where the field has a rule), and each responds as the page defines: its formatting, its validation message, and the tab opening when Run stops on it.

---

### User Story 3 - "Nothing else moved" is a test (Priority: P2)

Layout checks record where the main elements of a page are and how big they are, at set window sizes, and compare them with a saved baseline. A change that moves something it didn't mean to fails the check. When a change is meant to move things, one explicit command records the new baseline, and the new baseline is reviewed and committed with the change.

**Why this priority**: #139 checked this by hand; it is the check most likely to catch an unintended side effect of a style change. It depends on the suite existing (stories 1 and 2).

**Independent Test**: Run the layout checks on an unchanged app: they pass. Change one element's margin: the check fails and names the element and how far it moved. Record a new baseline with the update command: the check passes again, and the saved baseline's difference shows exactly what moved.

**Acceptance Scenarios**:

1. **Given** an unchanged app, on Windows or in CI, **When** the layout checks run, **Then** every recorded element is where the baseline says, within the tolerance.
2. **Given** a change that moves an element, **When** the layout checks run, **Then** the check fails naming the page, window size, element and the difference.
3. **Given** an intended layout change, **When** the developer runs the update command, **Then** the baseline is rewritten and its diff in the pull request shows what moved.

---

### User Story 4 - Failures can be seen, not just read (Priority: P3)

Every CI run keeps screenshots of the pages the suite visited, and for a failed test a step-by-step record of what it did, as downloadable results of the run, so the owner can look at what the browser saw.

**Why this priority**: Useful for reviewing a pull request and diagnosing a failure, but the tests protect the app without it.

**Independent Test**: Open a CI run of a pull request and download its browser test results; they contain screenshots of the main pages, and for a deliberately failed test its record.

**Acceptance Scenarios**:

1. **Given** a CI run, **When** it finishes, pass or fail, **Then** its browser test results (screenshots and the report) are kept with the run.
2. **Given** a failed browser test, **When** the owner opens its results, **Then** they show the steps it took and the page at the moment it failed.

---

### Edge Cases

- **Timing.** The Optimizer and a run take a few seconds. Tests wait for what the page shows (results, a progress line ending), never for a fixed time; there are no hand-written sleeps or retries, and a test that fails once isn't silently rerun until it passes.
- **Wording changes.** The agent pipeline's handlers change page text (for example, a page's title) and Spanish translations. Browser tests find elements by their role, id, `name`, data attributes or a stable class, never by their text, and take expected text from the translation files, so a wording change doesn't break them. The title handler can change only the pages' HTML, never a layout baseline, so layout checks measure each element within its own section and leave the page header out: a longer title can't move what they measure.
- **Shared local files.** The app keeps switches, visit counts and SPIA rates in files under `App_Data`, shared by everyone running in the main folder. The suite runs the app with its own temporary files, so running it never flips the local switches or adds visits, and starts from the same state every time.
- **No outside network.** The app fetches the SPIA payout index from an outside site. The suite never depends on it: the tests' results are the same with or without network access, and no request leaves the machine.
- **The access code.** A Plus visitor needs an access code. The suite makes up a throwaway code for each run and gives it to the app it starts; no code is stored in a file or in the repository's secrets.
- **The port.** The app the suite starts uses a port that doesn't collide with a developer's own running copy (5091).
- **The existing Node tests.** The command that runs today's Node tests must not pick up the browser tests, which need the browser runner.
- **Windows and Linux.** Developers run the suite on Windows; CI runs on Linux, where text draws slightly differently. There is one layout baseline, and the checks compare with a tolerance just loose enough that an unchanged app passes on both; the update command may be run on either. A shift smaller than the tolerance isn't caught.
- **A stray app process.** If the suite stops early, the app it started is stopped too, so the next build isn't blocked by a locked file (the Windows gotcha in `CLAUDE.md`).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The repository MUST have a browser test suite, using Playwright's Node test runner, that starts the web app on a local port with its own temporary data files, drives it in Chromium, and stops it at the end.
- **FR-002**: One documented command MUST run the whole suite on a developer's Windows machine, and another MUST open it in Playwright's watch mode (its UI mode), where each test's steps can be seen in the browser.
- **FR-003**: CI MUST run the browser suite on every pull request beside `dotnet test` and the Node tests, and a failing browser test MUST fail the pull request's check.
- **FR-004**: The suite MUST cover the flows of User Story 2: the Scenario runner's run and results, Hide/Show chart, the Optimizer's plan handed to the Scenario runner, English/Spanish switching, light/dark mode, Free versus Plus locks, and every field and layout of the Scenario runner and the Optimizer.
- **FR-013**: The field and layout coverage MUST be built from a review of the Scenario runner and the Optimizer on `master` at the time the suite is built, after #151 and #153 are deployed: every input on every tab is used at least once, and every tab appears in the layout baselines in each layout it has (two columns; the wide chart-hidden layout; stacked at 900px and narrower).
- **FR-005**: Tests MUST rely on Playwright's own waiting for what the page shows: no fixed sleeps, no hand-written retry loops, and no automatic reruns of failed tests in CI.
- **FR-006**: Tests MUST NOT pin wording that the agent pipeline may change: they find elements by role, id, `name`, data attribute or a stable class (never by text), expected text comes from the translation files, and layout baselines leave out the page header and measure each element within its section.
- **FR-007**: The Plus access code MUST be generated for each run and passed to the app the suite starts; it MUST NOT be committed, stored in a file, or kept as a repository secret.
- **FR-008**: The suite MUST NOT depend on any outside service, and MUST NOT change the developer's shared local files (site switches, visit counts, SPIA rates).
- **FR-009**: Layout checks MUST record the position and size of each page's main elements at set window sizes, compare them with a committed baseline, and on a difference name the page, window size, element and how far it moved. One explicit command MUST rewrite the baseline. There is one baseline for Windows and Linux, compared with a single tolerance in pixels, the smallest with which an unchanged app passes on both (the plan measures it).
- **FR-010**: Every CI run MUST keep the suite's report and screenshots of the main pages as downloadable results, and for a failed test its step-by-step record. Screenshots are for review only: no reference images are committed or compared.
- **FR-011**: `CLAUDE.md`, the constitution (its "Tested before it ships" principle) and the `/feature` skill MUST say that a feature's browser checks are written as tests in the browser suite, not as one-off scripts, and how to add, run and update them (layout baselines included). The constitution's version is raised as its Governance section requires.
- **FR-012**: The existing test commands MUST keep working unchanged: `dotnet test MonteCarlo.sln` and the Node test command don't run, need or break on the browser suite.

### Key Entities

- **Browser test**: one scenario run in a real browser against the app the suite started, named for what it checks.
- **Layout baseline**: for each page and window size, the main elements' positions and sizes, committed in the repository and rewritten only by the update command.
- **Test results**: per CI run, the report, screenshots and failure records, kept with the run, not committed and never compared with saved images.
- **Run-time settings**: what the suite gives the app it starts (port, throwaway access code, temporary data files); made fresh each run, never committed.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After this feature, no feature's browser checks are written as one-off scripts: the next feature with a visible change adds its checks to the suite.
- **SC-002**: The suite covers the flows of User Story 2, each failing when its flow is broken on purpose, and every input on the Scenario runner's and the Optimizer's tabs is used by at least one test.
- **SC-003**: The suite passes 10 runs in a row in CI and locally without a failure on an unchanged app (no flaky tests).
- **SC-004**: The browser checks add no more than 5 minutes to a pull request's CI time.
- **SC-005**: Moving or resizing one element of a covered page by more than the tolerance fails the layout check on both Windows and Linux, naming the element.
- **SC-006**: Running the suite leaves the developer's local switch, visit and SPIA files exactly as they were.
- **SC-007**: A new browser test can be added by following the project's instructions alone, with no change to CI.

## Assumptions

- **Dependency:** #151 (Optimize and planned purchases) and #153 (Graduated Withdrawals by date) are in progress and change the pages' layout. The suite's field and layout coverage is built only after both are merged and deployed, against `master` as it is then; the spec, plan and tasks can be written before.
- Chromium only for now; Firefox and WebKit can be added later.
- Desktop window sizes, plus one narrow width where the layout changes (the tiles stack at 900px and narrower); phones are out of scope for this first version.
- The suite runs on pull requests only; the deploy workflow is unchanged.
- The browser suite gets its own Node project files (the repository's first package manifest); installed packages and the downloaded browser are not committed.
- The suite lives in its own folder, outside the folders today's Node test command scans.
- The Observe and Translations pages, Gordon and the paid-tier switches on Observe are not in the first set of flows; tests for them can follow.
- The test that hands the Optimizer's plan to the Scenario runner checks that the hand-off happened (the inputs moved over and a run finished), not the simulation's numbers, which are random.
- Out of scope: replacing `PagesTests` or the engine tests, testing the live site, and an automated accessibility check (axe-core), which is left for a later issue.
