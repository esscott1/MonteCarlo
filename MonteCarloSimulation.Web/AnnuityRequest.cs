using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // One owned annuity (the Scenario runner's Annuity tab, Plus, its COLA too). The monthly payment (the first one: with
    // a COLA the page has already taken its 10% off), the investment amount (its tax basis, unless it's in a tax-deferred
    // account), "spia" (paying from the Retire On date) or "dia" (from StartDate, at least two years out), and whether it
    // has the app's COLA (Annuity.ColaIncrease, 2% each January).
    public class AnnuityRequest
    {
        public const int MaxRows = 3;

        public double MonthlyAmount { get; set; }
        public double Investment { get; set; }
        public string? Type { get; set; }
        public DateOnly? StartDate { get; set; }
        public bool TaxDeferred { get; set; }
        public bool Cola { get; set; }

        public bool IsDia => string.Equals(Type, "dia", StringComparison.OrdinalIgnoreCase);

        // The earliest first payment a DIA may have: two years from today, less a day so a visitor whose local date is
        // a day behind the server's isn't refused the page's own minimum
        public static DateOnly EarliestDiaStart(DateOnly today) => today.AddYears(2).AddDays(-1);

        // The engine's annuity. Call on a validated request.
        public Annuity ToAnnuity(DateOnly retirementDate) => new()
        {
            MonthlyPayment = MonthlyAmount,
            FirstPayment = IsDia ? StartDate!.Value : retirementDate,
            Basis = TaxDeferred ? 0 : Investment,
            AnnualIncrease = Cola ? Annuity.ColaIncrease : 0
        };

        public static IReadOnlyList<Annuity> ToAnnuities(IReadOnlyList<AnnuityRequest>? rows, DateOnly retirementDate) =>
            rows is null ? [] : rows.Select(row => row.ToAnnuity(retirementDate)).ToList();

        // Each row's checks, keyed annuities[i].<field>, and at most MaxRows rows
        public static void Validate(IReadOnlyList<AnnuityRequest>? rows, Dictionary<string, string> errors)
        {
            if (rows is null) return;
            if (rows.Count > MaxRows)
            {
                errors["annuities"] = "At most 3 can be entered.";
                return;
            }
            var earliest = EarliestDiaStart(DateOnly.FromDateTime(DateTime.Today));
            for (int i = 0; i < rows.Count; i++)
            {
                var row = rows[i];
                if (row is null) { errors[$"annuities[{i}]"] = "The annuity's monthly payment must be positive."; continue; }
                if (row.MonthlyAmount <= 0) errors[$"annuities[{i}].monthlyAmount"] = "The annuity's monthly payment must be positive.";
                if (row.Investment < 0) errors[$"annuities[{i}].investment"] = "The investment amount must be non-negative.";
                if (!row.IsDia && !string.Equals(row.Type, "spia", StringComparison.OrdinalIgnoreCase))
                    errors[$"annuities[{i}].type"] = "The annuity must be a SPIA or a DIA.";
                else if (row.IsDia && (row.StartDate is not DateOnly start || start < earliest))
                    errors[$"annuities[{i}].startDate"] = "A DIA's payments must start at least 2 years from today.";
            }
        }
    }
}
