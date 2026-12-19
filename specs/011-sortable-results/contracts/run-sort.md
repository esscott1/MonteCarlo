# Contract: `window.RunSort` and the results table's markup

## `run-sort.js` (no DOM, no text; loaded after `run-story.js`, before `app.js`)

```text
RunSort.COLUMNS                     -> ['run', 'endingBalance', 'lowestBalance', 'avgReturn',
                                        'avgTaxRate', 'highestReturn', 'lowestReturn', 'failureYear']
RunSort.key(run, index, column)     -> number   the cell's figure as shown (data-model.md); Infinity for a survivor's failure year
RunSort.order(runs, sort)           -> number[] run indices in display order; sort null/undefined -> 0..n-1
RunSort.next(sort, column)          -> { column, direction: 'ascending' | 'descending' }
RunSort.moves(current, target, open) -> [run, beforeRun | null][]  the fewest insertBefore moves from current to target order,
                                        open runs (open(run) true) kept in place where their order allows
```

`order` never changes `runs` and returns a new array. An unknown column throws. `run-sort.js` touches no `document` and calls no `I18n` or `t()` (it only assigns `window.RunSort`); it holds its own `Intl.NumberFormat` with `app.js`'s `usdFormat` options (research §1), and is not in the i18n test's `SCRIPTS` list because it has no `t()`.

## The per-run table (`renderPerRunTable`, `#results`)

```html
<table class="run-table run-results">
  <thead><tr>
    <th scope="col" data-column="run" aria-sort="ascending">
      <button type="button" class="sort-button" data-column="run">Run</button>
      <span class="sort-arrow" aria-hidden="true">&#9650;</span>
    </th>
    <th scope="col" data-column="endingBalance">
      <button type="button" class="sort-button" data-column="endingBalance">Ending Balance</button>
    </th>
    …
  </tr></thead>
  <tbody class="run-group" data-run="0">
    <tr>… the run's line (button.run-toggle data-run="0") …</tr>
    <tr class="run-detail-row" hidden><td colspan="8"></td></tr>
  </tbody>
  …
</table>
```

- Only the sorted heading carries `aria-sort` and the arrow (`&#9650;` ▲ ascending, `&#9660;` ▼ descending); a re-sort removes the attribute (`removeAttribute`, never `aria-sort="none"`) and the arrow from the others.
- The button's text is `t('runner.table.<column>')`, so its accessible name is the heading in the page's language.
- A re-sort moves the table's own groups (`table.querySelectorAll(':scope > tbody.run-group')`, never a year table's `tbody`) into `RunSort.order`, only those out of place (`RunSort.moves`, one `insertBefore` each; plan.md, implementation note 1), and updates the headings' `aria-sort` and arrow (`:scope > thead th[data-column]`); it never sets `innerHTML` on the table, the `thead` or a button, so the activated button keeps focus and nothing is re-rendered.
- The run's line is unchanged from today: `button.run-toggle[data-run]` holds the run's index into `result.runs`, which a sort doesn't change, so `initRunToggles` (detail row = the line's `nextElementSibling`) works as before.
- The year tables inside `run-detail-row` and the last successful run's table keep plain headings with no buttons.
