# Quickstart: checking the date fields

## Automated

From Git Bash in `C:\src\MonteCarlo-149-date-fields`:

```bash
node --test tools/date-fields/date-fields.test.mjs tools/gordon/gordon-script.test.mjs tools/i18n/i18n.test.mjs
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs
dotnet test MonteCarlo.sln
```

Expected: everything passes, including the new date-fields tests and the `PagesTests` date checks.

## By hand (real typing; no browser in the automated tests until #145)

1. Run the app on its own port and enter a throwaway Plus code:
   - `Tiers__Plus__AccessCode=<throwaway>` in the environment only;
   - `dotnet run --project MonteCarloSimulation.Web --urls http://localhost:5191`;
   - open `/access.html` and enter the code.
2. **The bug (SC-001)**:
   - On the Scenario runner's Annuity tab, add an annuity and set Paid with to Brokerage.
   - Click the month of Purchase date and type `01152030`, then Tab.
   - The field shows 01/15/2030. Repeat with ten dates containing zeros.
   - Clear it and Tab: the plan start comes back.
   - Pick a date from the calendar: it stays.
3. **Followers (SC-003)**:
   - Type a new birthdate digit by digit. Social Security start never shows a year before 1900, and ends on the 62nd birthday.
   - Type a new plan start. Job start changes only once it's complete.
   - With a SPIA row, watch the network tab: no `/api/spia-rate` request for a half-typed age.
4. **Ranges (SC-004, SC-006)**, in each of the 11 fields:
   - type a 5-digit year: it stops at four;
   - type a date just outside the range and Tab: the message shows at once;
   - correct it and Tab: the message goes;
   - leave one out of range and Run (or Find optimal): the field's tab opens on it.
   - Switch to Spanish: the message is in Spanish.
5. **Calendar and width (SC-002, SC-005)**:
   - Clicking a part of a date selects it for typing; the icon (or Alt+Down) opens the calendar.
   - All date fields are the same width (DevTools: computed width).
6. **Page fills**: the Optimizer's Run in Scenario runner, a shared link, Gordon's example and Optimize fill their dates and run as before.
7. Do steps 2-5 in Chrome, Edge and Firefox.
8. Stop the app by its process id.
