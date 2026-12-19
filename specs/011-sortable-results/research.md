# Research: sorting the Scenario runner's results table

## 1. Comparing by the figure as shown

- **Decision**: each column's key is read back from the very text its cell prints, made the way the cell makes it:
  - amounts through an `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })` held in `run-sort.js`, the same constructor and options as `app.js`'s `usdFormat` (behind `formatCurrency`), as `run-story.js` already holds its own copy;
  - rates through `(Number(value) * 100).toFixed(2)`, `formatPercent`'s own expression;
  - the text read back as a number from its digits, decimal point and leading "-" (dropping "$" and ","); a text with a leading "-" that reads zero ("-$0", "-0.00") is kept just below zero (`-Number.MIN_VALUE`), so it sorts below a shown "$0" or "0.00%" and equal texts stay equal.
- **Rationale**: FR-004/FR-005 compare as displayed so that cells reading the same keep run-number order. Formatting with the cell's own formatter, rather than re-deriving its rounding, keeps the key right on every edge without an argument about rounding modes. Checked in Node 22: `Intl` and `toFixed(0)` agree on halves (`2.5` → 3, `-0.5` → -1), but not on an exact negative zero: `Intl` prints "-$0" for `-0` while `(-0).toFixed(0)` is "0". A `-0` could reach the page (.NET prints a negative zero double as `-0`, and `JSON.parse('-0')` is `-0`), and then a `toFixed` copy would sort a cell reading "-$0" as $0. For rates the cell itself uses `toFixed`, which prints "0.00" for `-0`, and the key follows the same text. The copy is two expressions, not page code (FR-016); a `PagesTests` check pins the formatter's options and the percent expression in both `app.js` and `run-sort.js`, and the cells' source fields in `renderPerRunTable`, so they can't drift silently.
- **Alternatives**: comparing raw values (rejected by the spec review: invisible fractions split equal-looking cells); `toFixed(0)` for amounts (the plan's first draft: wrong for `-0`, above); parsing the rendered cell's DOM text (ties the order to the DOM and to each column's sentence, such as "$1,234 (year 5)", and FR-016 forbids page code); calling `app.js`'s `formatCurrency` from the module (needs the page script, so not testable in Node; making every `formatCurrency` call go through `RunSort` would couple the whole page's money formatting to the sort for no gain).

## 2. Where the sort lives

- **Decision**: `view.sort`, on the `view` object the results area is drawn from.
- **Rationale**: a language or tier switch redraws from the same `view` (sort kept); every new result, error or loading state is a new `view` (sort dropped), which is exactly FR-010 without a reset call at each of the result sources. Nothing is stored, so nothing survives a reload or another tab.
- **Alternatives**: a module-level variable reset in the submit handler (one more thing to remember at every new source); localStorage (FR-010 forbids keeping it).

## 3. Moving rows without rebuilding

- **Decision**: one `<tbody class="run-group">` per run (its line and its year-table row); a re-sort appends those `tbody` elements in the new order.
- **Rationale**: moving DOM nodes keeps them as they are: an open run stays open with its built year table (and any open footnote, whose `.open` class `initFootnotes` set) directly beneath it (FR-009), the badges `Paywall.decorate` filled stay filled (it only sets their contents, nothing to redo), and the `thead`'s buttons don't move, so focus stays (FR-007). One `table.append(...groups)` call moves all 99 at once, far under the 100 ms bound (FR-011). Several `tbody` elements in one table are valid HTML and need no style change: checked in `styles.css`, no rule targets a `tbody` or uses `nth-child` on `.run-table` rows (`.asset-table tbody` is another table). Checked in the scripts: `initRunToggles` finds a run's detail row as its line's `nextElementSibling` (still true inside the `tbody`) and its run by the toggle's `data-run` (the run's index, which doesn't change with the order); the failure trace is plain text in a `<pre>` with no links into the table; nothing else (Gordon, `RunStory`, Share scenario) reads the rows.
- **Alternatives**: re-rendering the table on each sort (rebuilds or loses open year tables, and loses focus); moving row pairs inside one `tbody` (works, but each run's pair has to be found and kept together by hand).

## 4. The arrow and column widths

- **Decision**: the arrow is a `span.sort-arrow` with `aria-hidden="true"` after the button, positioned absolutely in the heading cell's right padding (`.run-table th` has 0.6rem of it), at about 0.6rem, vertically centred, with `pointer-events: none`. Written as `&#9650;`/`&#9660;`, like the run toggle's `&#9656;`.
- **Rationale**: absolutely positioned, it takes no width, so the table at 375 px is no wider than today and the columns don't shift when the sorted heading changes (spec, Edge Cases). Hidden from screen readers, the button's name stays the heading text (FR-008), and the direction is announced from `aria-sort` (FR-006). The right padding is narrow, so the browser check looks for the arrow touching a heading's text at 375 px and on a desktop; if it does, every heading of the per-run table (not only the sorted one, so nothing jumps) may get a little more right padding, as long as the 375 px table is no wider for it.
- **Alternatives**: an inline arrow (widens a column and shifts the others on every sort); reserving room for an arrow in every heading (widens every column at 375 px).

## 5. Keyboard and accessibility

- **Decision**: a native `<button type="button">` per heading, `aria-sort` on the sorted `th` only, `scope="col"` on each heading.
- **Rationale**: a button gives Tab, Enter and Space, the button role and a focus ring with no script of its own (FR-007). `aria-sort` belongs on the `th` (the columnheader), and is left off unsorted ones rather than set to "none" (FR-006). No new text, so no new keys (FR-008).
