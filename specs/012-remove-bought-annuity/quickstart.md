# Quickstart: checking #134

## Build and test

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
node tools/i18n/review-sheet.mjs                             # then commit docs/i18n-review.csv if it changed
```

FR-013 check: `git diff origin/master --stat` lists no `.cs` file outside `MonteCarloSimulation.Web.Tests`, and no change to `scenario-link.js` or `paywall.js`.

## Run the pages

```powershell
Get-Process MonteCarloSimulation.Web -ErrorAction SilentlyContinue | Stop-Process -Force
$env:Tiers__Plus__AccessCode = '<a throwaway code, never written to a file>'
dotnet run --project MonteCarloSimulation.Web
```

Open http://localhost:5091/access.html and enter the code (Plus). Use each page's defaults unless a step says otherwise. They buy two annuities on 167 markets: $1,000,000 with Tax Deferred money at the plan start, and $1,000,000 from Brokerage on Jan 1, 2038, after the money arrives. Keep the developer tools' Network tab open, so each request body can be compared.

## Optimal page (http://localhost:5091/optimal.html)

1. **Remove from the tab** (US1.1, US1.3, FR-001, FR-003): choose 167 markets and press Find optimal.
   - While it runs, there's no Remove anywhere.
   - After the result, Tax Deferred reads 0, with its note: today's sentence, the edit sentence (FR-006) and a Remove link.
   - On the Annuity tab, Remove sits under the status line.
   - Press it: Tax Deferred reads 1,000,000, the note is gone, and the tab's bought amount and payment read 0. COLA is unticked, the tax-deferred box is ticked (its default), "Bought after money arrives" is gone, and the status line says the annuity was removed. The money-arriving row still reads 1,000,000.
2. **The card** (FR-004): it stays, with the line saying it still includes the annuity.
   - Press Run in Scenario runner: the runner still gets both purchases and Tax Deferred 0, as in step 12.
   - Come back and run again: the card's line goes.
3. **The request is unchanged** (US2.1, US2.2, SC-002):
   - Note the `/api/optimal` request body of a Find optimal right after a result, with no edits.
   - Run again to the same result, press Remove, and press Find optimal: the body is identical, field for field.
   - The result for unchanged inputs is the same as the first run's.
4. **Retyping after Remove** (SC-004, US2.4): after Remove, type 1,000,000 into Tax Deferred (it already reads that) or 900,000, and press Find optimal. The body carries exactly what was typed, never 2,000,000.
5. **Editing without Remove** (US2.5, FR-006): after a result, read the Tax Deferred note. It says an edit counts as what's left and the purchase is added back. Type 0 and run: the body carries 1,000,000, as today.
6. **After-tax money** (US1.2): set Tax Deferred to 200,000 and Brokerage to 500,000 basis + 500,000 gain (CLAUDE.md's example household, which buys about $900,000 with Brokerage), and run.
   - Note the Brokerage note's amount and estimated tax.
   - Press the note's Remove link: Brokerage basis and gain get back exactly what the result's `source` reported (developer tools: `view.optimum.purchase.source`), with the tax inside those amounts, not added again. Roth, if it paid, is the same.
   - Focus lands on the Brokerage basis field.
7. **Keyboard** (US1.4, FR-015, SC-006): with a purchase shown, Tab to the tab's Remove and press Enter. Focus is on the status line. Run again, Tab to a note's Remove link and press Space: focus is on that balance field. Both buttons have visible focus rings, and the accessibility tree names them.
8. **Language** (US1.6, FR-014): in the removed state, switch to Spanish. The status line, the card's line and (before Remove) the notes, their edit sentence and the buttons are all in Spanish, and the removed state stays.
9. **No purchase, no Remove** (US1.5): untick Consider buying an annuity and run, so there's no Remove. As Free ("Use the Free version"), run the teaser: no Remove, and the teaser card is unchanged (FR-013).
10. **Errors after Remove** (edge cases):
    - Remove, then set Horizon to 0 and run: the errors show, and the balances and the "removed" status stay.
    - Without Remove, cause errors: the purchase stays shown and Remove is offered again.
11. **Losing Plus** (FR-018): with a purchase shown, use the Free version in another tab. Back here, the purchase is still shown, Remove works, and the Free account totals follow the fields.

## Scenario runner (http://localhost:5091/index.html)

12. **Marks** (US3.5, FR-007): press Optimize.
    - The Annuity tab has two rows, each marked "Added by the Optimizer". The first (Already owned) also says "Remove gives back $1,000,000 to Tax Deferred". The second (Brokerage, Jan 1, 2038) has no give-back part.
    - Switch to Spanish: the marks are translated.
13. **Remove gives back** (US3.1, US3.3): remove Annuity 1, and Tax Deferred reads 1,000,000. Optimize again, then remove Annuity 2 (the purchase after money arrives): no balance changes. Focus is on Add annuity.
14. **Marks follow their row** (FR-007): Optimize, then add one row of your own (three rows) and remove the first marked row. The other marked row keeps its mark under its new number.
15. **Edits make a row the visitor's** (US3.4, FR-007): Optimize, then tick or untick a marked row's COLA. The mark goes, and removing that row changes no balance. Repeat with:
    - typing in Return;
    - changing Paid with;
    - pressing Use this rate.
16. **The page's own changes don't count** (FR-007):
    - Optimize, then change the Plan start date and the Horizon, so a planned row's dates move into range. The marks stay.
    - Change the Birthdate, so the suggested rate refreshes. The marks stay.
    - Paywall locks are checked by step 22: locking the rows fires `input` and `change` on them before they're dropped, and the money only comes back if those events didn't release the marks.
17. **Optimize twice** (US4.1, US4.2, SC-003): Optimize, note the form (balances, rows, spend, Social Security start), then Optimize again. The second `/api/run/optimize` body has Tax Deferred 1,000,000 and no annuities, and the form after it is the same as after the first, with no extra rows.
18. **Your own annuity and the cap** (US4.3): reload, add one annuity of your own (Already owned), Optimize, then Optimize again. Each body carries exactly one annuity (yours). Each run could buy, and the new rows follow yours. Add annuity shows or hides by the rows really on the form.
19. **Failures leave the form** (US4.4): Optimize, then make the next Optimize fail, by setting Horizon to 0 or stopping the server mid-run. Rows, marks and balances are exactly as before.
20. **Nothing bought** (US4.6): Optimize, then set the Birthdate so the household is under 55 on the Plan start date and the money arriving to 0 (no SPIA rate then, so the Optimizer can't buy), and Optimize again. The marked rows are gone and the balances are the ones sent.
21. **Other actions use the form as shown** (US4.5): after Optimize, the `/api/run` body of Run, the `/api/run/optimize-social-security` body, and Share scenario's link all include the marked rows and the lowered balances. Open the shared link in a new tab: its rows open unmarked.
22. **Losing `annuity`** (FR-012): after Optimize, use the Free version in another tab and come back. The rows are gone and the Tax Deferred total reads the entered 1,000,000.
23. **The hand-off** (US5, FR-011): from the Optimal page's result (step 1), press Run in Scenario runner.
    - Both rows are marked, and the plan-start one names what Remove gives back. Removing it brings Tax Deferred back to 1,000,000.
    - Optimize then sends the entered balances without those rows.
    - An older hand-off: on the Optimal page after a result, run this in the console: `const h = simulatorHandoff(view.optimum, view.mix); delete h.boughtFrom; sessionStorage.setItem('simulatorHandoff', JSON.stringify(h)); location.href = 'index.html';`. Its rows open unmarked, removing the plan-start row gives nothing back, and the next Optimize sends them, as today (US5.3).
24. **Gordon** (FR-017; Gordon enabled on Observe): ask Gordon for an example, which optimizes. Then choose Change something and give the balances again, or Start over and answer through to Optimize.
    - The marks stop naming the balances Gordon filled.
    - The next Optimize body carries the balances as Gordon filled them, with nothing added.
    - Removing a marked row gives nothing back to those fields.
25. **Keyboard and phone width** (FR-015): Tab through a marked row; the mark is plain text and Remove is a button. At 375 px, the mark wraps inside the row without widening the page.

Stop the server afterwards (only the process you started), and record the results, including which steps were done in Spanish, for the PR.
