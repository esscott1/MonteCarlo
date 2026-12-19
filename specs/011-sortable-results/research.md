# Research: sorting the Scenario runner's results table

## 1. Comparing by the figure as shown

- **Decision**: each column's key is the number its cell's text shows: amounts as `Number(value).toFixed(0)`, rates as `(Number(value) * 100).toFixed(2)` (`formatPercent`'s own expression), read back with `Number`. A text starting with "-" that reads zero is kept just below zero (`-Number.MIN_VALUE`).
- **Rationale**: FR-004/FR-005 compare as displayed so that cells reading the same keep run-number order. `formatCurrency` uses `Intl.NumberFormat` with `maximumFractionDigits: 0`; `toFixed(0)` rounds the same exact binary value half away from zero, as `Intl`'s default `halfExpand` does, and both print "-0" for a small negative value ("-$0" on the page), so the keys match the cells digit for digit. Reproducing the formatting in `run-sort.js` (two short expressions) keeps the module free of page code (FR-016); a `PagesTests` check pins that `app.js` still formats the same way, so the two can't drift silently.
- **Alternatives**: comparing raw values (rejected by the review: invisible fractions split equal-looking cells); parsing the rendered cell text (ties the order to the language's formatting and the DOM, and FR-016 forbids page code); calling `formatCurrency` from the module (would need the page's formatter, so not testable in isolation).

## 2. Where the sort lives

- **Decision**: `view.sort`, on the `view` object the results area is drawn from.
- **Rationale**: a language or tier switch redraws from the same `view` (sort kept); every new result, error or loading state is a new `view` (sort dropped), which is exactly FR-010 without a reset call at each of the result sources. Nothing is stored, so nothing survives a reload or another tab.
- **Alternatives**: a module-level variable reset in the submit handler (one more thing to remember at every new source); localStorage (FR-010 forbids keeping it).

## 3. Moving rows without rebuilding

- **Decision**: one `<tbody class="run-group">` per run (its line and its year-table row); a re-sort appends those `tbody` elements in the new order.
- **Rationale**: moving DOM nodes keeps them as they are: an open run stays open with its built year table (and any open footnote) directly beneath it (FR-009), and the `thead`'s buttons don't move, so focus stays (FR-007). Appending 99 nodes is far under the 100 ms bound (FR-011). Several `tbody` elements in one table are valid HTML and need no style change (no `tbody`-level rules apply to `.run-table`).
- **Alternatives**: re-rendering the table on each sort (rebuilds or loses open year tables, and loses focus); moving row pairs inside one `tbody` (works, but each run's pair has to be found and kept together by hand).

## 4. The arrow and column widths

- **Decision**: the arrow is a `span.sort-arrow` with `aria-hidden="true"` after the button, positioned absolutely in the heading cell's right padding.
- **Rationale**: absolutely positioned, it takes no width, so the table at 375 px is no wider than today and the columns don't shift when the sorted heading changes (spec, Edge Cases). Hidden from screen readers, the button's name stays the heading text (FR-008), and the direction is announced from `aria-sort` (FR-006).
- **Alternatives**: an inline arrow (widens a column and shifts the others on every sort); reserving room for an arrow in every heading (widens every column at 375 px).

## 5. Keyboard and accessibility

- **Decision**: a native `<button type="button">` per heading, `aria-sort` on the sorted `th` only, `scope="col"` on each heading.
- **Rationale**: a button gives Tab, Enter and Space, the button role and a focus ring with no script of its own (FR-007). `aria-sort` belongs on the `th` (the columnheader), and is left off unsorted ones rather than set to "none" (FR-006). No new text, so no new keys (FR-008).
