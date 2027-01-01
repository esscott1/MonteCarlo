using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // One event of the Life Phases tab (both pages, Plus), which changes monthly spending from its date to the end of the
    // plan. Kind is "mortgage", "medicare", "other" or "care" (later-life care, #189, at most one). Mortgage, other and care
    // carry MonthlyChange, signed; Medicare carries the health insurance Premium that ends and the expected Medicare Costs,
    // and its change is costs less premium. All are a month's, in today's dollars, or in the actual dollars of the date with
    // FutureDollars.
    public class SpendingEventRequest
    {
        public const int MaxNameLength = 40;

        public string? Kind { get; set; }
        // Other's, typed by the visitor. The engine never sees it.
        public string? Name { get; set; }
        public DateOnly? Date { get; set; }
        public double MonthlyChange { get; set; }
        public double Premium { get; set; }
        public double Costs { get; set; }
        public bool FutureDollars { get; set; }

        private bool IsMedicare => Kind == "medicare";

        // The engine's events. Call on a validated request.
        public static IReadOnlyList<SpendingEvent> ToEvents(IReadOnlyList<SpendingEventRequest>? rows) =>
            rows is null ? [] : rows.Select(row =>
                new SpendingEvent(row.Date!.Value, (row.IsMedicare ? row.Costs - row.Premium : row.MonthlyChange) * 12, row.FutureDollars)).ToList();

        // The day Medicare starts: the first of the 65th-birthday month, as the engine counts it (RetirementTimeline)
        public static DateOnly MedicareDate(DateOnly birthdate)
        {
            var sixtyFive = birthdate.AddYears(65);
            return new DateOnly(sixtyFive.Year, sixtyFive.Month, 1);
        }

        // Each row's checks, keyed spendingEvents[i].<field>, and the limits on the list. The dates are checked once the
        // plan's own dates and length are valid (`planValid`).
        public static void Validate(
            IReadOnlyList<SpendingEventRequest>? rows, DateOnly birthdate, DateOnly planStart, int years, bool planValid, Dictionary<string, string> errors)
        {
            if (rows is null) return;
            if (rows.Count > SpendingEvent.MaxEvents)
            {
                errors["spendingEvents"] = $"At most {SpendingEvent.MaxEvents} events.";
                return;
            }
            if (rows.Count(row => row is { IsMedicare: true }) > 1) errors["spendingEvents"] = "Medicare can start only once.";
            else if (rows.Count(row => row?.Kind == "care") > 1) errors["spendingEvents"] = "Later-life care can be added only once.";
            bool datesKnown = planValid && years > 0 && planStart.Year + years < 9999;
            for (int i = 0; i < rows.Count; i++)
            {
                string key = $"spendingEvents[{i}]";
                var row = rows[i];
                if (row?.Kind is not ("mortgage" or "medicare" or "other" or "care"))
                {
                    errors[$"{key}.kind"] = "Must be mortgage, medicare, other or care.";
                    continue;
                }
                if (row.IsMedicare)
                {
                    if (!(row.Premium >= 0) || double.IsInfinity(row.Premium)) errors[$"{key}.premium"] = "Must be non-negative.";
                    if (!(row.Costs >= 0) || double.IsInfinity(row.Costs)) errors[$"{key}.costs"] = "Must be non-negative.";
                }
                else if (!double.IsFinite(row.MonthlyChange)) errors[$"{key}.monthlyChange"] = "Must be a number.";
                if (row.Kind == "other" && (string.IsNullOrWhiteSpace(row.Name) || row.Name.Length > MaxNameLength))
                    errors[$"{key}.name"] = $"Enter a name of up to {MaxNameLength} characters.";

                if (row.Date is not { } date) errors[$"{key}.date"] = "Enter the event's date.";
                else if (!datesKnown) continue;
                else if (row.IsMedicare && birthdate.AddYears(65) <= planStart)
                    errors[$"{key}.date"] = "Medicare has already started on the Balances as of date.";
                else if (row.IsMedicare && date != MedicareDate(birthdate))
                    errors[$"{key}.date"] = "Medicare starts on the first day of the month you turn 65.";
                // Medicare's first of the month may be just before a plan that starts later in it, which changes nothing
                else if ((!row.IsMedicare && date < planStart) || date >= planStart.AddYears(years))
                    errors[$"{key}.date"] = "The event must fall inside the plan.";
            }
        }
    }
}
