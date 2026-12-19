# Feature Specification: Sort the Scenario runner's results table by clicking a column heading

**Issue**: #132 (https://github.com/esscott1/MonteCarlo/issues/132)

**Feature Branch**: `feature/132-sortable-results`

**Created**: 2026-12-18

**Status**: Approved (spec review, 2026-12-18; see Review notes)

**Input**: The owner's request (2026-12-18), filed as issue #132: "i want to have the result table in the Scenario runner page to be sortable by clicking the header name. the sorting should be acending then decending on the second click."
- **Why.** After a run, the Scenario runner lists every run (up to 99) in the order they ran. To find the runs that ended with the least money, failed earliest or had the worst average return, a visitor has to scan the whole list. Sorting by a column puts them at the top.
- **What.** The per-run results table (one row per run) sorts by any column when its heading is clicked: ascending on the first click, descending on the second.
- **Unchanged.** The runs themselves, their numbers, the survival summary, the balance chart, the failure trace, Gordon's explanation and the shared link. This is display only: no server or engine change.

## Clarifications

### Session 2026-12-18

The owner couldn't answer questions while the spec was written, so each point below was settled with a default to confirm. The spec review (2026-12-18) checked each one against the code and corrected some; see Review notes.

- Q: Which table sorts? → A: (default chosen for the owner, to confirm) The per-run results table, one row per run, with its eight columns: **Run**, **Ending Balance**, **Lowest Balance**, **Avg Annual Return**, **Avg Tax Rate**, **Highest Return**, **Lowest Return** and **Failure Year**. Every one of them holds values that can be ordered, so every heading sorts. Each run's expandable year table doesn't sort: its rows are the plan's years in sequence, and reordering them would make the balances and the failure year hard to follow. The last successful run's year table (shown under "detail" when no run failed) doesn't sort either, for the same reason.
- Q: What do clicks do? → A: (default chosen for the owner, to confirm) The first click on a heading sorts by that column ascending; a second click on the same heading sorts it descending; further clicks keep toggling between the two, with no third "unsorted" state. Clicking another heading sorts by it, ascending. Before any click the table is in today's order, by run number. Runs with equal values stay in run-number order (1, 2, 3…) in both directions, so descending is not simply the ascending order reversed.
- Q: What does each column sort by? → A: (default chosen for the owner, to confirm; refined in review) The number behind the cell, not its text: currency without its symbol or commas, percentages by their rate. Each number is compared **as the cell shows it** (amounts to the whole dollar, percentages to two decimals, as the table already rounds them), so runs whose cells read the same are equal and stay in run-number order rather than being split by an invisible fraction. A failed run's figures cover its years up to and including the year it failed, as the table already shows them. Per column:
  - **Run**: the run number.
  - **Ending Balance**: the amount shown, which is the run's total balance at the end of its last year. For a failed run that's the failure year's closing balance as the table shows it today: usually about $0, sometimes a positive amount the age gate held out of reach, and in rare cases slightly below zero. (The summary's average ending balance and the balance chart count a failed run as $0; the table and its sort use the table's own figure.)
  - **Lowest Balance**: the lowest balance's amount, not its year.
  - **Avg Annual Return**: the run's average annual return.
  - **Avg Tax Rate**: the run's average tax rate.
  - **Highest Return**: the highest year's return rate, not its year.
  - **Lowest Return**: the lowest year's return rate, not its year.
  - **Failure Year**: the year the run ran out of money (the number in "ran out of money in year N"). A run that survived (its cell shows "—") counts as later than any failure, so ascending lists the failures from earliest to latest and then the survivors; descending lists the survivors first, then the failures from latest to earliest.
  Failure Year is the only column with an empty cell; every run has a value in the other seven.
- Q: How does the visitor see and reach the sort? → A: (default chosen for the owner, to confirm; refined in review) Each heading's text is a button inside the heading cell. The sorted heading shows an arrow for its direction (up for ascending, down for descending); the arrow is decoration, hidden from screen readers. Only the sorted heading carries the accessibility state for its direction (`aria-sort`, ascending or descending); the others carry none. Every heading visibly invites a click (pointer, hover and focus styles) and works from the keyboard as any button does (Tab to it, Enter or Space to sort). A screen reader hears the column's name (the heading's own text, in the page's language) as a button, and the sorted heading's direction, which the screen reader speaks from `aria-sort` in its own language. No extra hint text is added.
- Q: What happens to an open run? → A: (default chosen for the owner, to confirm) A run's year table stays with its run when the table is re-sorted, and a run that was open stays open; a year table already built isn't built again. A run opened for the first time after a sort is built then, as today.
- Q: How long does a sort last? → A: (default chosen for the owner, to confirm) It's kept while the same results are on screen, including through a language switch and a change of tier (both redraw the results without running again; as today, those redraws close any open runs). Any new results, from Run, Optimize, Optimize Social Security, the Optimizer's hand-off, a shared link or Gordon, show in run-number order. Results replaced by errors or a failed request take the sort with them. The sort isn't saved between visits or tabs.
- Q: How fast must it be? → A: (default chosen for the owner, to confirm; made measurable in review) The page allows up to 99 runs (the Iterations field's limit, `max="99"`; the server itself doesn't cap the count). Re-sorting 99 runs with five of them open must finish in under 100 ms on a desktop computer, from the click to the reordered table on screen, without rebuilding any run's year table. It's measured by hand in the browser (the developer tools' Performance panel, or a timer around the sort).
- Q: Which tiers get it? → A: (default chosen for the owner, to confirm) Every tier, with no paid feature. None of the eight columns holds a value that differs by tier or that a Free visitor can't see: the server's Free view (`FreeRunView`) leaves out tax detail inside the year tables from the fourth model year on and each run's lifetime Medicare surcharge, none of which is a column, so sorting can't expose a hidden value through the order. Free's tax-detail preview cells inside an open run's year table (greyed, with the Plus badge) look and behave the same after a sort.
- Q: Does the Optimal page's claiming-age table sort too? → A: (default chosen for the owner, to confirm) No. This feature is the Scenario runner only; the Optimal page is out of scope.
- Q: Does anything about the results change? → A: (default chosen for the owner, to confirm) No. Sorting reorders the rows on screen and nothing else: no request is sent, and the run numbers, the survival summary and its "plain words" sentences, the balance chart, the failure trace, Gordon and Share scenario all read the runs exactly as before.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find the worst runs (Priority: P1)

After running 99 simulations, a visitor clicks the **Ending Balance** heading. The table lists the runs from the lowest ending balance to the highest, and an up arrow appears beside "Ending Balance". The visitor clicks it again: the runs are listed from highest to lowest and the arrow points down. They click **Failure Year**: the runs that failed earliest come first, then later failures, then every run that survived.

**Why this priority**: This is the request: one click to order the table by any column, a second to reverse it.

**Independent Test**: The order rules are pinned by an automated test of the sort on its own (see How it's verified). In the browser, run the default scenario with 99 runs; click each heading once and twice and check the order of the column's values against the rules in Clarifications (by the number shown, ties in run-number order, survivors after failures when ascending), and that the arrow follows.

**Acceptance Scenarios**:

1. **Given** results on screen in run-number order, **When** the visitor clicks a heading, **Then** the rows are ordered by that column's value, smallest first, and that heading shows an up arrow.
2. **Given** a column sorted ascending, **When** the visitor clicks its heading again, **Then** the rows are ordered largest first and the arrow points down; a third click sorts ascending again.
3. **Given** a column sorted either way, **When** the visitor clicks a different heading, **Then** the rows are ordered by the new column ascending, only the new heading shows an arrow, and the old one shows none.
4. **Given** runs whose cells in the sorted column read the same, **When** the table is sorted either way, **Then** those runs appear in run-number order among themselves.
5. **Given** some runs failed and some survived, **When** the visitor sorts by Failure Year ascending, **Then** the failures come first, earliest year first, and the survivors last; descending puts the survivors first and the failures latest year first.
6. **Given** a currency or percentage column, **When** it's sorted, **Then** the order follows the amounts (for example $9,500 before $10,200, and −2.10% before 0.50%), never the text.
7. **Given** any sort, **When** the visitor looks at the run numbers, survival summary, balance chart and failure trace, **Then** they're exactly as before the sort.

---

### User Story 2 - Sort from the keyboard or a screen reader (Priority: P1)

A visitor who uses the keyboard tabs to the **Avg Annual Return** heading and presses Enter: the table sorts ascending. Pressing Space sorts it descending. A screen reader announces the column's name as a button and, on the sorted heading, that it's sorted ascending or descending.

**Why this priority**: Clicking a heading must not be the only way to sort; the results table is the page's main output.

**Independent Test**: In the browser, with the keyboard only, reach every heading and sort it both ways with Enter and Space; in the developer tools' accessibility tree (or with a screen reader), check each heading's name and role, `aria-sort` on the sorted heading only, in both languages.

**Acceptance Scenarios**:

1. **Given** results on screen, **When** the visitor tabs through the table's headings, **Then** each one takes focus with a visible focus style.
2. **Given** a focused heading, **When** the visitor presses Enter or Space, **Then** it sorts exactly as a click would, and focus stays on that heading.
3. **Given** a sorted column, **When** assistive technology reads the table, **Then** that heading's state is ascending or descending, and no other heading reports a sort state.
4. **Given** the page in Spanish, **When** a screen reader reads a heading, **Then** its name is the Spanish heading text; the sort state comes from `aria-sort` as in English.

---

### User Story 3 - Open runs and redraws keep their place (Priority: P2)

A visitor opens run 17's year table, then sorts by **Lowest Balance**. Run 17 moves to its new place with its year table still open beneath it. They switch the page to Spanish: the table is still sorted by Lowest Balance, with the arrow and headings in Spanish (and, as today, open runs closed). They press Run again: the new results are in run-number order with no arrow.

**Why this priority**: A sort that loses an open run or resets on a language switch would undo what the visitor was looking at.

**Independent Test**: In the browser, open two runs, sort by two columns in turn, and check each open year table stays under its own run and isn't rebuilt (for example, a footnote left open in it stays open); switch language and change tier (enter or remove an access code in another tab) and check the sort survives while open runs close; run again and check it resets.

**Acceptance Scenarios**:

1. **Given** an open run, **When** the table is re-sorted, **Then** its year table stays open directly beneath its run, unchanged and not rebuilt.
2. **Given** a sorted table, **When** a closed run is opened for the first time, **Then** its year table is built then and shows that run's years.
3. **Given** a sorted table, **When** the visitor switches language or the page's tier changes, **Then** the table is redrawn sorted by the same column in the same direction, with every run closed as today.
4. **Given** a sorted table, **When** new results arrive (from Run, Optimize, Optimize Social Security, the Optimizer's hand-off, a shared link or Gordon), **Then** they're in run-number order with no heading sorted.
5. **Given** a sorted table, **When** the visitor reloads the page or opens it in another tab, **Then** no sort is remembered.

---

### User Story 4 - Same for every tier (Priority: P2)

A Free visitor sorts the table exactly as a Plus visitor does. When they open a run after sorting, its first years' tax detail is still the greyed preview with the Plus badge, and later years show their tax totals.

**Why this priority**: The table is every tier's; sorting must not break Free's preview or reveal anything Free isn't sent.

**Independent Test**: In the browser, as a Free visitor and as a Plus visitor, sort by each column and open a run; check the order rules hold and Free's preview cells and badges look and behave as before.

**Acceptance Scenarios**:

1. **Given** a Free visitor, **When** they click any heading, **Then** the table sorts as for any other tier.
2. **Given** a Free visitor's sorted table, **When** they open a run, **Then** its tax-detail preview cells are greyed with a working Plus badge, as before the sort.
3. **Given** any tier, **When** the table sorts, **Then** it sorts only by the eight columns' figures, which every tier is sent.

---

### Edge Cases

- One run: every heading still sorts and shows its arrow; the single row doesn't move.
- Every run survived: Failure Year's cells are all "—", so sorting by it either way keeps run-number order, with the arrow shown.
- Every run failed: Failure Year sorts by year, and equal years keep run-number order. Many of them may show an ending balance of about $0: those that read the same keep run-number order.
- A failed run's ending balance below zero sorts below every balance of $0 or more when ascending.
- Sorting by Run ascending before any other click gives today's order, now with the arrow shown; descending lists the last run down to 1.
- An open run's year table has its own headings (Year, Withdrawal, Taxes, Return, Total Balance) inside the results table; clicking them doesn't sort anything.
- A sort while a run's year table is open keeps the table's footnotes, tooltips and badges working.
- Results replaced by errors (a run that fails validation, a failed request, or Optimize stopping without a result) drop the sort; the next results start in run-number order.
- While a new run is loading, the old table is replaced by the loading message as today; the sort doesn't carry over.
- The sort's correctness doesn't depend on the number of runs; only the speed bound is set at the page's 99.
- Narrow screens: on a phone-width window (375 px) the table doesn't get wider than it is today because of the arrows, and changing the sort doesn't make the columns jump in width.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each of the per-run results table's eight column headings (Run, Ending Balance, Lowest Balance, Avg Annual Return, Avg Tax Rate, Highest Return, Lowest Return, Failure Year) MUST sort the table by that column when activated.
- **FR-002**: Activating an unsorted heading MUST sort ascending; activating the sorted heading MUST toggle between ascending and descending, with no unsorted state; activating another heading MUST sort by it ascending.
- **FR-003**: Results MUST first appear in run-number order with no heading sorted.
- **FR-004**: Each column MUST sort by the number its cell shows, as listed in Clarifications: amounts rounded to the whole dollar and percentages to two decimals, as displayed; Lowest Balance by amount; Highest and Lowest Return by rate; Failure Year by year with survivors after every failure ascending and before them descending.
- **FR-005**: Runs whose sorted cells read the same MUST keep run-number order among themselves in both directions.
- **FR-006**: The sorted heading MUST show an arrow for its direction (hidden from screen readers) and carry `aria-sort` with its direction; no other heading may show an arrow or carry `aria-sort`.
- **FR-007**: Each heading's text MUST be a button inside its heading cell: it looks clickable (pointer, hover and focus styles), is reachable with Tab and activated with Enter or Space, and keeps focus after sorting.
- **FR-008**: Each heading button's accessible name MUST be its heading text, which is already translated (`runner.table.*`). The feature needs no new visible or announced text; any text the plan does add MUST go through `t()` with English in `en.json`, Spanish in `es.json` and the review sheet regenerated (`node tools/i18n/review-sheet.mjs`).
- **FR-009**: A run's year table MUST stay directly beneath its run through a sort; an open run MUST stay open, a built year table MUST NOT be rebuilt, and a run first opened after a sort MUST be built then.
- **FR-010**: The sort MUST survive a language switch and a tier change while the same results are shown (those redraws still close open runs, as today), MUST reset to run-number order for any new results, and MUST NOT be saved between visits or tabs.
- **FR-011**: Re-sorting 99 runs with five open MUST complete in under 100 ms on a desktop computer, measured by hand in the browser.
- **FR-012**: Sorting MUST be available to every tier with no paid feature, and Free's tax-detail preview cells and badges MUST look and behave as before after a sort.
- **FR-013**: Sorting MUST NOT change the runs, their numbers, the survival summary and its sentences, the balance chart, the failure trace, Gordon's explanation or the shared link, and MUST NOT send a request or change the server or engine.
- **FR-014**: Each run's year table, the last successful run's year table and the Optimal page's claiming-age table MUST NOT become sortable.
- **FR-015**: CLAUDE.md's Scenario runner description MUST describe the sort, so the guide and the code agree.
- **FR-016**: The ordering MUST be decided by code with no page or text in it (each column's sort value as shown, the direction toggle, the run-number tie order, survivors' place), so that a Node test can pin it, as `run-story.js` is pinned.

### How it's verified

There is no browser test framework in this repo, so the requirements split as follows.

- **Node test** (`tools/<name>/<name>.test.mjs`, run by CI with the other Node tests): the ordering (FR-002 to FR-005, FR-016) on made-up runs: every column both ways, values that differ only below the shown precision, ties, survivors and failures, one run, all survived, all failed, a negative ending balance; and that the next sort state follows FR-002.
- **`PagesTests`**: that the Scenario runner loads the sort's script before `app.js`, if it's a separate file (as it does for `run-story.js`).
- **i18n test** (`tools/i18n/i18n.test.mjs`): any new key has its Spanish and the review sheet is current (FR-008).
- **By hand in the browser**, recorded in the PR: the arrow and `aria-sort` on the live page, keyboard and focus (FR-006, FR-007), open runs and redraws (FR-009, FR-010), Free's preview (FR-012), nothing else changing (FR-013, FR-014), the speed (FR-011) and narrow screens.

### Key Entities

- **Run row**: one simulated run's line in the results table, with its run number, ending balance, lowest balance (amount and year), average annual return, average tax rate, highest and lowest return (rate and year) and failure year (or none), and its expandable year table.
- **Sort state**: the column the table is sorted by and its direction (ascending or descending), or none; it belongs to the results on screen.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Each of the eight columns sorts correctly in both directions: 16 of 16 orders match the rules, ties included, in the Node test and in the browser check of a 99-run result.
- **SC-002**: Re-sorting 99 runs with five open takes under 100 ms on a desktop computer, from activation to the reordered table on screen.
- **SC-003**: Every heading can be sorted both ways using only the keyboard; the sorted heading, and only it, reports its direction to assistive technology, and each heading's name is in the page's language (English or Spanish).
- **SC-004**: After any sequence of sorts, 100% of open year tables are still under their own run and none was rebuilt.
- **SC-005**: The survival summary, balance chart, failure trace and shared link are identical before and after a sort.
- **SC-006**: A visitor can bring the run with the lowest ending balance (or the earliest failure) to the top of the table in one click.

## Assumptions

- The column names in the request ("the header name") are the table's headings; every heading sorts, including Run, which gives today's order ascending.
- "Ascending then descending" means smallest first, then largest first, for every column; for Failure Year a survivor counts as later than any failure.
- The values each column sorts by are already in the results the page receives; nothing new is needed from the server.
- The Iterations field's limit of 99 is the most runs the page shows; the speed bound is set there.
- Closing open runs on a language switch or tier change is today's behaviour and stays; only the sort is kept through those redraws.
- New strings, if any, are added through the i18n layer with their Spanish and the review sheet regenerated (constitution, principle IV); the ordering is pinned by a Node test and the page's behaviour is checked in a browser (principle III), as listed under How it's verified.

## Review notes (2026-12-18)

Reviewed against the code on this branch (`app.js`'s `renderPerRunTable`, `initRunToggles`, `renderView` and its `i18n:change`/`paywall:change` callers, `formatCurrency`/`formatPercent`; `index.html`; `styles.css`; `paywall.js`; `FreeRunView`; Core's `RunSummary` and `RunSimulator`; the i18n files and test; `PagesTests`). What was checked and found right: the eight columns and the values behind them; no column differs by tier (`FreeRunView` drops year-level tax detail from model year 3 and each run's lifetime IRMAA, and a run's average tax rate comes from the years' effective rates, which Free keeps); the page's limit of 99 runs (`max="99"`; the server only requires a positive count); a language or tier redraw rebuilds the table collapsed, and `paywall:change` fires only when access really changes; nothing else (Gordon, `RunStory`, Share scenario) reads the table's rows.

Changes:

1. **Sort by the number as shown.** The cells round amounts to whole dollars and percentages to two decimals. Sorting by the raw value would split runs that read the same (for example several failed runs ending at "$0") by invisible fractions, so they'd look out of run-number order. FR-004, FR-005 and story 1's scenarios 4 and 6 now compare as displayed.
2. **Ending Balance for a failed run** described as it really is: the failure year's closing total from `RunSummary.EndingBalance`, usually about $0, sometimes a positive amount held back by the age gate, rarely slightly negative. Noted that the summary's average and the chart count a failed run as $0, while the table and its sort use the table's own figure. A failed run's other figures cover its years up to the failure.
3. **Removed the "any other cell with no value" rule**: only Failure Year has an empty cell.
4. **Accessibility made correct and testable.** A button inside each heading, `aria-sort` on the sorted heading only, the arrow hidden from screen readers. Removed the promise that the sort *state* is spoken in the page's language: a screen reader speaks `aria-sort` in its own language, which the page can't control. Dropped the extra spoken "hint", which the owner didn't ask for; a button's role already says the heading can be activated. FR-006 to FR-008, story 2 and SC-003 changed to match.
5. **i18n**: the headings already use `runner.table.*` through `t()`, so no new text is needed. Any text the plan adds follows the `t()`/`es.json`/review-sheet rule (FR-008).
6. **Speed bound made measurable**: 99 runs with five open, timed by hand in the browser (FR-011, SC-002).
7. **Re-renders made consistent**: added Optimize Social Security to the sources of new results, and results replaced by errors (including Optimize stopping without a result) to the cases that drop the sort. Said everywhere that a language or tier redraw keeps the sort and closes open runs.
8. **Testability.** Added FR-016 (the ordering lives in code with no page or text, so a Node test can pin it) and a *How it's verified* section. It splits the requirements between the Node test, `PagesTests`, the i18n test and the manual browser check, so the spec doesn't promise automated tests of page behaviour that this repo can't run.
9. **Edge cases**: an open run's own headings don't sort; narrow screens get a checkable rule (375 px); the "more runs than allowed" case reduced to what matters.

**Verdict: APPROVED.** Everything found is fixed above. Points left for the owner to confirm at their leisure, none blocking: the defaults in Clarifications. The one most worth a look is that the sort survives a language or tier switch while open runs close.
