using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // One "money arriving" row (both pages' Other Income tab): Amount arriving at the end of the model year Years after
    // retiring (0 = the Retire On date's calendar year), "afterTax" (into Brokerage as basis: an inheritance, a home
    // sale; the default) or "taxDeferred" (into Tax Deferred with no basis: a rollover such as a pension).
    public class MoneyArrivalRequest
    {
        public const int MaxRows = 3;

        public double Amount { get; set; }
        public int Years { get; set; }
        public string? Kind { get; set; }

        // The kind, or null when it's neither (a 400)
        [System.Text.Json.Serialization.JsonIgnore]
        public MoneyKind? ParsedKind => string.IsNullOrWhiteSpace(Kind) || string.Equals(Kind.Trim(), "afterTax", StringComparison.OrdinalIgnoreCase)
            ? MoneyKind.AfterTax
            : string.Equals(Kind.Trim(), "taxDeferred", StringComparison.OrdinalIgnoreCase) ? MoneyKind.TaxDeferred : null;

        // The engine's arrival. Call on a validated request.
        public MoneyArrival ToArrival() => new(Amount, Years, ParsedKind ?? MoneyKind.AfterTax);

        public static IReadOnlyList<MoneyArrival> ToArrivals(IReadOnlyList<MoneyArrivalRequest>? rows) =>
            rows is null ? [] : rows.Select(row => row.ToArrival()).ToList();

        // Each row's checks, keyed moneyArrivals[i].<field>, and at most MaxRows rows. Money must arrive inside the
        // horizon (MoneyArrival.LastYear), checked once the Retire On date and the horizon are valid themselves; a row
        // of 0 is no money, so its year isn't held to the horizon (a Free visitor's locked row keeps its default year).
        public static void Validate(
            IReadOnlyList<MoneyArrivalRequest>? rows, DateOnly retirementDate, int years, bool horizonValid, Dictionary<string, string> errors)
        {
            if (rows is null) return;
            if (rows.Count > MaxRows)
            {
                errors["moneyArrivals"] = "At most 3 can be entered.";
                return;
            }
            int? last = horizonValid && years > 0 && retirementDate.Year + years < 9999 ? MoneyArrival.LastYear(retirementDate, years) : null;
            for (int i = 0; i < rows.Count; i++)
            {
                var row = rows[i];
                if (row is null) { errors[$"moneyArrivals[{i}]"] = "Must be non-negative."; continue; }
                if (row.Amount < 0) errors[$"moneyArrivals[{i}].amount"] = "Must be non-negative.";
                if (row.Years < 0 || (row.Amount > 0 && last is int max && row.Years > max))
                    errors[$"moneyArrivals[{i}].years"] = $"Must be between 0 and {last ?? 0} years after the plan starts.";
                if (row.ParsedKind is null) errors[$"moneyArrivals[{i}].kind"] = "Must be After-tax or Tax Deferred.";
            }
        }
    }
}
