using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // One graduated withdrawal (the Scenario runner's Graduated Withdrawals tab, Plus): from Year years after the plan
    // starts (counted like money arriving: year N starts on January 1 of the plan's first calendar year + N), the year's
    // planned spending is Amount (annual, today's dollars, like RunRequest.Withdrawal) until a later row takes over.
    public class WithdrawalChangeRequest
    {
        public int Year { get; set; }
        public double Amount { get; set; }

        // The engine's changes, sorted by year. Call on a validated request.
        public static IReadOnlyList<WithdrawalChange> ToChanges(IReadOnlyList<WithdrawalChangeRequest>? rows) =>
            rows is null ? [] : rows.OrderBy(row => row.Year).Select(row => new WithdrawalChange(row.Year, row.Amount)).ToList();

        // Each row's checks, keyed withdrawalChanges[i].<field>, and at most WithdrawalChange.MaxChanges rows. A row starts
        // in year 1 or later (year 0 is the Monthly Withdrawal's) and inside the horizon (MoneyArrival.LastYear), checked
        // once the plan start date and the horizon are valid themselves; each year can have only one row. Its amount is
        // non-negative unless `allowNegative`: the Optimal page's rows are changes, plus or minus (OptimalRequest).
        public static void Validate(
            IReadOnlyList<WithdrawalChangeRequest>? rows, DateOnly retirementDate, int years, bool horizonValid, Dictionary<string, string> errors,
            bool allowNegative = false)
        {
            if (rows is null) return;
            if (rows.Count > WithdrawalChange.MaxChanges)
            {
                errors["withdrawalChanges"] = $"At most {WithdrawalChange.MaxChanges} withdrawal changes.";
                return;
            }
            int? last = horizonValid && years > 0 && retirementDate.Year + years < 9999 ? MoneyArrival.LastYear(retirementDate, years) : null;
            for (int i = 0; i < rows.Count; i++)
            {
                var row = rows[i];
                if (row is null) { errors[$"withdrawalChanges[{i}]"] = "Must be non-negative."; continue; }
                if (!allowNegative && row.Amount < 0) errors[$"withdrawalChanges[{i}].amount"] = "Must be non-negative.";
                if (row.Year < 1 || (last is int max && row.Year > max))
                    errors[$"withdrawalChanges[{i}].year"] = $"Must be between 1 and {last ?? 1} years after the plan starts.";
                else
                    for (int j = 0; j < rows.Count; j++)
                        if (j != i && rows[j] is { } other && other.Year == row.Year)
                        {
                            errors[$"withdrawalChanges[{i}].year"] = "Each year can have only one withdrawal change.";
                            break;
                        }
            }
        }
    }
}
