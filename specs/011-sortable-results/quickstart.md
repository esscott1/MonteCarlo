# Quickstart: checking #132

## Build and test

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
node tools/i18n/review-sheet.mjs                             # no change expected
```

## Run the page

```powershell
dotnet run --project MonteCarloSimulation.Web
```

Open http://localhost:5091/index.html, set Iterations to 99 and Run. For Plus, enter a throwaway code on `/access.html` (`$env:Tiers__Plus__AccessCode`, never written to a file); for Free, "Use the Free version".

## Browser checklist

1. Each of the eight headings, once and twice: the column's shown figures ascend, then descend; equal cells stay in run-number order; the arrow and `aria-sort` are on that heading only.
2. Failure Year (with a scenario where some runs fail, e.g. a high monthly withdrawal): ascending lists failures earliest first, then survivors; descending survivors first, then failures latest first.
3. Keyboard: Tab to a heading (a visible focus ring), Enter sorts ascending, Space descending; focus stays on the button. In the developer tools' accessibility tree, each heading's button is named by its heading text (in Spanish after switching), only the sorted `th` has `aria-sort`, and the arrow isn't in the tree.
4. Open runs 1, 5, 17, 40 and 80, open a footnote in one; sort by two columns: each year table stays under its run, open, with the footnote still open (not rebuilt).
5. Speed: with 99 runs and five open, time a heading click from the click to the next painted frame, for example in the console `const b = document.querySelector('.sort-button[data-column="endingBalance"]'); const t0 = performance.now(); b.click(); requestAnimationFrame(() => setTimeout(() => console.log(performance.now() - t0)))`, or with the Performance panel: under 100 ms. Record the figure in the PR.
6. Español: the table redraws sorted the same way (open runs closed), headings in Spanish.
7. Tier change (enter or remove a code in another tab): the sort survives, open runs close.
8. Run again: run-number order, no arrow.
9. 375 px wide (and on a desktop): `document.querySelector('.run-results').scrollWidth` is the same before any sort and after sorting each column, column widths don't shift when the sort moves, the heading text wraps as plain text did, and the arrow doesn't touch a heading's text.
10. Free: open a run after sorting; its tax-detail preview cells are greyed with a working Plus badge.
11. The survival summary, chart, failure trace and Share scenario link are the same before and after a sort, and the Network panel shows no request on a sort.
12. Clicking an open run's year-table headings (Year, Withdrawal, Taxes, Return, Total Balance) does nothing; with a scenario where no run fails, the last successful run's table under "detail" has plain headings; the Optimal page's claiming-age table is unchanged.
13. Errors drop the sort: sort, stop the web app and press Run: the failed request's message replaces the table; start the app again and Run: run-number order, no arrow.
