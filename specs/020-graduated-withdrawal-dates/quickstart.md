# Quickstart: checking graduated withdrawals by date or year

1. `dotnet run --project MonteCarloSimulation.Web`, open http://localhost:5091/access.html and enter the Plus code, then open the Scenario runner. Set Plan start date July 1, 2026, Horizon 30, and open the Graduated Withdrawals tab.
2. **Add withdrawal change**: the row shows year 5 and Starts on January 1, 2031.
3. Type 8 in the years field: the date shows January 1, 2034.
4. Pick March 17, 2035 from the calendar, then leave the field: the date shows January 1, 2035 and the years field 9.
5. Type a date in 2027 and leave: years 1. Type a date in 2026: the date field shows its range message, and the years field 0 shows its own range message. Run stops on the tab.
6. Change the Plan start date to March 1, 2027: each date stays, and each years field drops by 1. A date now outside the plan is flagged.
7. Run with a change added by date, then the same change typed by year count: the results summary and More detail read the same.
8. Share scenario, then open the link in a new tab: each row shows its date and year count. Press Optimize: the changes keep their dates.
9. Sign out to Free (`access.html`, Use the Free version): the tab is badged and locked, with no rows.
10. Switch to Spanish: the date field's label and title are in Spanish.
