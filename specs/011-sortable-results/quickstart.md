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
3. Keyboard: Tab to a heading, Enter sorts ascending, Space descending; focus stays on the button.
4. Open runs 1, 5, 17, 40 and 80, open a footnote in one; sort by two columns: each year table stays under its run, open, with the footnote still open (not rebuilt).
5. Speed: with five open, time a heading click (`performance.now()` around the click, through the next frame): under 100 ms.
6. Español: the table redraws sorted the same way (open runs closed), headings in Spanish.
7. Tier change (enter or remove a code in another tab): the sort survives, open runs close.
8. Run again: run-number order, no arrow.
9. 375 px wide: the table is no wider with the arrow than without, and moving the sort doesn't shift column widths.
10. Free: open a run after sorting; its tax-detail preview cells are greyed with a working Plus badge.
11. The survival summary, chart, failure trace and Share scenario link are the same before and after a sort.
