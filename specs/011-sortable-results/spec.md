# Feature Specification: Sort the Scenario runner's results table by clicking a column heading

**Issue**: #132 (https://github.com/esscott1/MonteCarlo/issues/132)

**Feature Branch**: `feature/132-sortable-results`

**Created**: 2026-12-18

**Status**: Draft

**Input**: The owner's request (2026-12-18), filed as issue #132: "i want to have the result table in the Scenario runner page to be sortable by clicking the header name. the sorting should be acending then decending on the second click."
- **Why.** After a run, the Scenario runner lists every run (up to 99) in the order they ran. To find the runs that ended with the least money, failed earliest or had the worst average return, a visitor has to scan the whole list. Sorting by a column puts them at the top.
- **What.** The per-run results table (one row per run) sorts by any column when its heading is clicked: ascending on the first click, descending on the second.
- **Unchanged.** The runs themselves, their numbers, the survival summary, the balance chart, the failure trace, Gordon's explanation and the shared link. This is display only: no server or engine change.

## Clarifications

### Session 2026-12-18

The owner couldn't answer questions while the spec was written, so each point below was settled with a default to confirm.

- Q: Which table sorts? → A: (default chosen for the owner, to confirm) The per-run results table, one row per run, with its eight columns: **Run**, **Ending Balance**, **Lowest Balance**, **Avg Annual Return**, **Avg Tax Rate**, **Highest Return**, **Lowest Return** and **Failure Year**. Every one of them holds values that can be ordered, so every heading sorts. Each run's expandable year table doesn't sort: its rows are the plan's years in sequence, and reordering them would make the balances and the failure year hard to follow. The last successful run's year table (shown under "detail" when no run failed) doesn't sort either, for the same reason.
- Q: What do clicks do? → A: (default chosen for the owner, to confirm) The first click on a heading sorts by that column ascending; a second click on the same heading sorts it descending; further clicks keep toggling between the two, with no third "unsorted" state. Clicking another heading sorts by it, ascending. Before any click the table is in today's order, by run number. Runs with equal values stay in run-number order (1, 2, 3…) in both directions, so descending is not simply the ascending order reversed.
- Q: What does each column sort by? → A: (default chosen for the owner, to confirm) The value behind the cell, not its formatted text: numbers as numbers, currency without its symbol or commas, percentages by their rate. Per column:
  - **Run**: the run number.
  - **Ending Balance**: the run's ending balance as shown, a failed run's included (which can be below zero, or a positive amount the age gate kept out of reach).
  - **Lowest Balance**: the lowest balance's amount, not its year.
  - **Avg Annual Return**: the run's average annual return.
  - **Avg Tax Rate**: the run's average tax rate.
  - **Highest Return**: the highest year's return rate, not its year.
  - **Lowest Return**: the lowest year's return rate, not its year.
  - **Failure Year**: the year the run ran out of money. A run that survived (its cell shows "—") counts as later than any failure, so ascending lists the failures from earliest to latest and then the survivors; descending lists the survivors first, then the failures from latest to earliest.
  Any other cell with no value sorts the same way: after every value ascending, before every value descending.
- Q: How does the visitor see and reach the sort? → A: (default chosen for the owner, to confirm) The sorted heading shows an arrow for its direction (up for ascending, down for descending), and only that heading carries the accessibility state for its direction (`aria-sort`). Every heading visibly invites a click (pointer, hover and focus styles) and works as a button from the keyboard (Tab to it, Enter or Space to sort). A screen reader hears the column's name, whether and how it's sorted, and what activating it will do, in the page's language (English or Spanish).
- Q: What happens to an open run? → A: (default chosen for the owner, to confirm) A run's year table stays with its run when the table is re-sorted, and a run that was open stays open; a year table already built isn't built again. A run opened for the first time after a sort is built then, as today.
- Q: How long does a sort last? → A: (default chosen for the owner, to confirm) It's kept while the same results are on screen, including through a language switch and a change of tier (both redraw the results without running again; as today, those redraws close any open runs). A new run, from Run, Optimize, the Optimizer's hand-off, a shared link or Gordon, shows its results in run-number order. The sort isn't saved between visits or tabs.
- Q: How fast must it be? → A: (default chosen for the owner, to confirm) The page allows up to 99 runs (the Iterations field's limit). Re-sorting 99 runs, with some of them open, must finish in under 100 ms on a desktop computer, from the click to the reordered table on screen, without rebuilding any run's year table.
- Q: Which tiers get it? → A: (default chosen for the owner, to confirm) Every tier, with no paid feature. None of the eight columns holds a value that a Free visitor can't see: the server's Free view trims tax detail inside the year tables, not the per-run figures, so sorting can't expose a hidden value through the order. Free's tax-detail preview cells inside an open run's year table (greyed, with the Plus badge) look and behave the same after a sort.
- Q: Does the Optimal page's claiming-age table sort too? → A: (default chosen for the owner, to confirm) No. This feature is the Scenario runner only; the Optimal page is out of scope.
- Q: Does anything about the results change? → A: (default chosen for the owner, to confirm) No. Sorting reorders the rows on screen and nothing else: no request is sent, and the run numbers, the survival summary and its "plain words" sentences, the balance chart, the failure trace, Gordon and Share scenario all read the runs exactly as before.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find the worst runs (Priority: P1)

After running 99 simulations, a visitor clicks the **Ending Balance** heading. The table lists the runs from the lowest ending balance to the highest, and an up arrow appears beside "Ending Balance". The visitor clicks it again: the runs are listed from highest to lowest and the arrow points down. They click **Failure Year**: the runs that failed earliest come first, then later failures, then every run that survived.

**Why this priority**: This is the request: one click to order the table by any column, a second to reverse it.

**Independent Test**: Run the default scenario with 99 runs; click each heading once and twice and check the order of the column's values against the rules in Clarifications (numeric, ties in run-number order, survivors after failures when ascending), and that the arrow follows.

**Acceptance Scenarios**:

1. **Given** results on screen in run-number order, **When** the visitor clicks a heading, **Then** the rows are ordered by that column's value, smallest first, and that heading shows an up arrow.
2. **Given** a column sorted ascending, **When** the visitor clicks its heading again, **Then** the rows are ordered largest first and the arrow points down; a third click sorts ascending again.
3. **Given** a column sorted either way, **When** the visitor clicks a different heading, **Then** the rows are ordered by the new column ascending, only the new heading shows an arrow, and the old one shows none.
4. **Given** runs with equal values in the sorted column, **When** the table is sorted either way, **Then** those runs appear in run-number order among themselves.
5. **Given** some runs failed and some survived, **When** the visitor sorts by Failure Year ascending, **Then** the failures come first, earliest year first, and the survivors last; descending puts the survivors first and the failures latest year first.
6. **Given** a currency or percentage column, **When** it's sorted, **Then** the order follows the amounts (for example $9,500 before $10,200, and −2.1% before 0.5%), never the text.
7. **Given** any sort, **When** the visitor looks at the run numbers, survival summary, balance chart and failure trace, **Then** they're exactly as before the sort.

---

### User Story 2 - Sort from the keyboard or a screen reader (Priority: P1)

A visitor who uses the keyboard tabs to the **Avg Annual Return** heading and presses Enter: the table sorts ascending. Pressing Space sorts it descending. A screen reader announces the column, that it's sorted ascending or descending, and what pressing it does next, in English or Spanish as the page is set.

**Why this priority**: Clicking a heading must not be the only way to sort; the results table is the page's main output.

**Independent Test**: With the keyboard only, reach every heading and sort it both ways with Enter and Space; with a screen reader (or the accessibility tree), check each heading's name, its state on the sorted heading and the absence of a state elsewhere, in both languages.

**Acceptance Scenarios**:

1. **Given** results on screen, **When** the visitor tabs through the table's headings, **Then** each one takes focus with a visible focus style.
2. **Given** a focused heading, **When** the visitor presses Enter or Space, **Then** it sorts exactly as a click would, and focus stays on that heading.
3. **Given** a sorted column, **When** assistive technology reads the table, **Then** that heading's state is ascending or descending, and no other heading reports a sort state.
4. **Given** the page in Spanish, **When** a screen reader reads a heading, **Then** its name, state and hint are in Spanish.

---

### User Story 3 - Open runs and redraws keep their place (Priority: P2)

A visitor opens run 17's year table, then sorts by **Lowest Balance**. Run 17 moves to its new place with its year table still open beneath it. They switch the page to Spanish: the table is still sorted by Lowest Balance, with the arrow and headings in Spanish (and, as today, open runs closed). They press Run again: the new results are in run-number order with no arrow.

**Why this priority**: A sort that loses an open run or resets on a language switch would undo what the visitor was looking at.

**Independent Test**: Open two runs, sort by two columns in turn, and check each open year table stays under its own run and isn't rebuilt; switch language and change tier (enter or remove an access code) and check the sort survives; run again and check it resets.

**Acceptance Scenarios**:

1. **Given** an open run, **When** the table is re-sorted, **Then** its year table stays open directly beneath its run, unchanged and not rebuilt.
2. **Given** a sorted table, **When** a closed run is opened for the first time, **Then** its year table is built then and shows that run's years.
3. **Given** a sorted table, **When** the visitor switches language or the page's tier changes, **Then** the table is redrawn sorted by the same column in the same direction.
4. **Given** a sorted table, **When** a new run's results arrive (from Run, Optimize, the Optimizer's hand-off, a shared link or Gordon), **Then** they're in run-number order with no heading sorted.
5. **Given** a sorted table, **When** the visitor reloads the page or opens it in another tab, **Then** no sort is remembered.

---

### User Story 4 - Same for every tier (Priority: P2)

A Free visitor sorts the table exactly as a Plus visitor does. When they open a run after sorting, its first years' tax detail is still the greyed preview with the Plus badge, and later years show their tax totals.

**Why this priority**: The table is every tier's; sorting must not break Free's preview or reveal anything Free isn't sent.

**Independent Test**: As a Free visitor and as a Plus visitor, sort by each column and open a run; check the order rules hold and Free's preview cells and badges look and behave as before.

**Acceptance Scenarios**:

1. **Given** a Free visitor, **When** they click any heading, **Then** the table sorts as for any other tier.
2. **Given** a Free visitor's sorted table, **When** they open a run, **Then** its tax-detail preview cells are greyed with a working Plus badge, as before the sort.
3. **Given** any tier, **When** the table sorts, **Then** no value the visitor wasn't sent is used or shown.

---

### Edge Cases

- One run: every heading still sorts and shows its arrow; the single row doesn't move.
- Every run survived: Failure Year's cells are all "—", so sorting by it either way keeps run-number order, with the arrow shown.
- Every run failed: Failure Year sorts by year, and equal years keep run-number order.
- Many failed runs share the same ending balance or failure year: they stay in run-number order among themselves.
- A failed run's ending balance below zero sorts below every positive balance ascending.
- Sorting by Run ascending before any other click gives today's order, now with the arrow shown; descending lists 99 down to 1.
- A sort while a run's year table is open keeps the table's footnotes, tooltips and badges working.
- A run that fails validation or the request replaces the results with errors; the next successful run starts in run-number order.
- While a new run is loading, the old table is replaced by the loading message as today; the sort doesn't carry over.
- A request with more runs than the page allows (the server doesn't cap it) still sorts correctly; the speed bound is set at the page's 99.
- Narrow screens: the headings' arrows don't force the table wider than today's headings do.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each of the per-run results table's eight column headings (Run, Ending Balance, Lowest Balance, Avg Annual Return, Avg Tax Rate, Highest Return, Lowest Return, Failure Year) MUST sort the table by that column when activated.
- **FR-002**: Activating an unsorted heading MUST sort ascending; activating the sorted heading MUST toggle between ascending and descending, with no unsorted state; activating another heading MUST sort by it ascending.
- **FR-003**: Results MUST first appear in run-number order with no heading sorted.
- **FR-004**: Each column MUST sort by its underlying value as listed in Clarifications (numbers as numbers; Lowest Balance by amount; Highest and Lowest Return by rate; Failure Year by year with survivors after every failure ascending and before them descending; any missing value likewise).
- **FR-005**: Runs with equal values MUST keep run-number order among themselves in both directions.
- **FR-006**: The sorted heading MUST show an arrow for its direction and report its direction to assistive technology; no other heading may show an arrow or report a sort state.
- **FR-007**: Every heading MUST look clickable and be operable from the keyboard (focusable, Enter and Space), keeping focus on the heading after sorting.
- **FR-008**: Each heading's accessible name, state and hint MUST be in the page's language, with every new string in English and Spanish.
- **FR-009**: A run's year table MUST stay directly beneath its run through a sort; an open run MUST stay open, a built year table MUST NOT be rebuilt, and a run first opened after a sort MUST be built then.
- **FR-010**: The sort MUST survive a language switch and a tier change while the same results are shown, MUST reset to run-number order for any new run's results, and MUST NOT be saved between visits or tabs.
- **FR-011**: Re-sorting 99 runs, with open runs among them, MUST complete in under 100 ms on a desktop computer.
- **FR-012**: Sorting MUST be available to every tier with no paid feature, and Free's tax-detail preview cells and badges MUST look and behave as before after a sort.
- **FR-013**: Sorting MUST NOT change the runs, their numbers, the survival summary and its sentences, the balance chart, the failure trace, Gordon's explanation or the shared link, and MUST NOT send a request or change the server or engine.
- **FR-014**: Each run's year table, the last successful run's year table and the Optimal page's claiming-age table MUST NOT become sortable.
- **FR-015**: CLAUDE.md's Scenario runner description MUST describe the sort, so the guide and the code agree.

### Key Entities

- **Run row**: one simulated run's line in the results table, with its run number, ending balance, lowest balance (amount and year), average annual return, average tax rate, highest and lowest return (rate and year) and failure year (or none), and its expandable year table.
- **Sort state**: the column the table is sorted by and its direction (ascending or descending), or none; it belongs to the results on screen.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a 99-run result, each of the eight columns sorts correctly in both directions: 16 of 16 orders match the rules, ties included.
- **SC-002**: Re-sorting 99 runs takes under 100 ms on a desktop computer, from activation to the reordered table on screen.
- **SC-003**: Every heading can be sorted both ways using only the keyboard, and the sorted state is announced in English and in Spanish.
- **SC-004**: After any sequence of sorts, 100% of open year tables are still under their own run and none was rebuilt.
- **SC-005**: The survival summary, balance chart, failure trace and shared link are identical before and after a sort.
- **SC-006**: A visitor can bring the run with the lowest ending balance (or the earliest failure) to the top of the table in one click.

## Assumptions

- The column names in the request ("the header name") are the table's headings; every heading sorts, including Run, which gives today's order ascending.
- "Ascending then descending" means smallest first, then largest first, for every column; for Failure Year a survivor counts as later than any failure.
- The values each column sorts by are already in the results the page receives; nothing new is needed from the server.
- The Iterations field's limit of 99 is the most runs the page shows; the speed bound is set there.
- Closing open runs on a language switch or tier change is today's behaviour and stays; only the sort is kept through those redraws.
- New strings are added through the i18n layer with their Spanish and the review sheet regenerated (constitution, principle IV); the behaviour is pinned by automated tests and checked in a browser (principle III).
