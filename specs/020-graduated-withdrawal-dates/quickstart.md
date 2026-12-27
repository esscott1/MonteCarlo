# Quickstart: validating graduated withdrawals by date

Run from the worktree `C:\src\MonteCarlo-153-graduated-withdrawal-dates`.

## Automated

```bash
dotnet test MonteCarlo.sln
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
node tools/i18n/review-sheet.mjs                            # then check docs/i18n-review.csv changed only for new keys
```

Expected: all pass. In particular:
- `WithdrawalChangeTests`: the January 1 baseline hashes match (FR-008, SC-003); the March 1, 2034 example spends 2/12 at the old amount and 10/12 at the new one (SC-001); first-year and last-year remainders; two changes in one year; survival between the two January 1 placements (SC-002).
- `LeanRunTests`: mid-year changes, lean = full.
- `GraduatedWithdrawalsTests`: each date rule in [contracts/run-request.md](contracts/run-request.md) and the Free 403.
- `date-fields.test.mjs`: the round-trip properties in [contracts/date-fields.md](contracts/date-fields.md).
- `scenario-link.test.mjs`: the pinned version 4 link opens on January 1 dates; version 5 round trip ([contracts/scenario-link-v5.md](contracts/scenario-link-v5.md)).
- The Strategy Lab's tests (the published data still matches `Summary`) and `EngineFingerprint` unchanged.

## In the browser

```bash
dotnet run --project MonteCarloSimulation.Web   # http://localhost:5091, then a Plus code on /access.html
```

1. Scenario runner, Plan start date July 1, 2026, Monthly Withdrawal $7,500. Graduated Withdrawals → Add withdrawal change, $6,000.
2. Type `4.25` in Years after the plan starts: the date shows October 1, 2030. Type `4.3` and leave the field: the date shows November 1, 2030 and the years field 4.34.
3. Type March 17, 2034 in the date and leave it: it becomes March 1, 2034, and the years field shows 7.67.
4. Run. In 2034's row of a run's year table, the planned spending is 2 × $7,500 + 10 × $6,000 inflated to 2034, and its footnote names both parts.
5. More detail lists the change's date, year count and amount.
6. Change the Plan start date to July 15, 2026: the change keeps March 1, 2034 and its year count changes. Shorten the horizon until the date is past the end: the date field is flagged, and Run opens the tab and stops.
7. Add a second change on the same date: both are flagged.
8. Share scenario, open the link in a new tab: the same date and results. Open a version 4 link (from `scenario-link.test.mjs`): its change opens on January 1.
9. Optimize: both amounts change by one factor and the change keeps its date.
10. As a Free visitor: the tab is badged and locked, and a request with a change gets a 403.
11. Switch to Spanish: the tab, the messages and More detail are translated.
