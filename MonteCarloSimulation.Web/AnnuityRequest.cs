using System.Globalization;
using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // One annuity (the Scenario runner's Annuity tab, Plus, its COLA too). The monthly payment (the first one: with a COLA
    // the page has already taken its 10% off), the investment amount, "spia" or "dia", and whether it has the app's COLA
    // (Annuity.ColaIncrease, 2% each January).
    //
    // Every annuity is a purchase (PlannedPurchase, #159), bought on PurchaseDate with the money PaidWith names:
    // "taxDeferred" (a pre-tax annuity: every payment is ordinary income) or "afterTax" (Brokerage first, then Roth; an
    // after-tax annuity whose price comes back tax-free). Money arriving lands in Brokerage or Tax Deferred, which then
    // pays. Its SPIA pays from the purchase date and its DIA from StartDate, after the purchase and no more than 2 years
    // later. One paid with Tax Deferred money can't have the COLA when it starts paying before 59½ - a SPIA on its
    // purchase date, a DIA on its StartDate (Annuity.ColaAllowedFromTaxDeferred, section 72(t)).
    public class AnnuityRequest
    {
        public const int MaxRows = 3;

        public double MonthlyAmount { get; set; }
        public double Investment { get; set; }
        public string? Type { get; set; }
        public DateOnly? StartDate { get; set; }
        public bool Cola { get; set; }
        public string? PaidWith { get; set; }
        public DateOnly? PurchaseDate { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public bool IsDia => string.Equals(Type, "dia", StringComparison.OrdinalIgnoreCase);

        // The money PaidWith names, or null when it's missing or anything else (the retired "owned", "brokerage", "roth"
        // and "arrival1"-"arrival3" among them)
        [System.Text.Json.Serialization.JsonIgnore]
        public PurchaseSource? ParsedPaidWith => PaidWith?.ToLowerInvariant() switch
        {
            "taxdeferred" => PurchaseSource.TaxDeferred,
            "aftertax" => PurchaseSource.AfterTax,
            _ => null
        };

        // The engine's annuity. Call on a validated request.
        public Annuity ToAnnuity()
        {
            var from = ParsedPaidWith!.Value;
            var date = PurchaseDate!.Value;
            return new Annuity
            {
                MonthlyPayment = MonthlyAmount,
                FirstPayment = IsDia ? StartDate!.Value : date,
                Basis = from == PurchaseSource.TaxDeferred ? 0 : Investment,
                AnnualIncrease = Cola ? Annuity.ColaIncrease : 0,
                Purchase = new PlannedPurchase(date, from, Investment)
            };
        }

        public static IReadOnlyList<Annuity> ToAnnuities(IReadOnlyList<AnnuityRequest>? rows) =>
            rows is null ? [] : rows.Select(row => row.ToAnnuity()).ToList();

        // Each row's checks, keyed annuities[i].<field>, and at most MaxRows rows. A purchase's dates are checked
        // against the window once the Retire On date and the horizon are valid themselves (horizonValid), and a Tax
        // Deferred COLA purchase's first payment against the household's 59½ date once the birthdate is valid (birthdate
        // null: it isn't).
        public static void Validate(
            IReadOnlyList<AnnuityRequest>? rows, DateOnly retirementDate, int years, bool horizonValid,
            DateOnly? birthdate, Dictionary<string, string> errors)
        {
            if (rows is null) return;
            if (rows.Count > MaxRows)
            {
                errors["annuities"] = "At most 3 can be entered.";
                return;
            }
            DateOnly? end = horizonValid && years > 0 && retirementDate.Year + years < 9998 ? retirementDate.AddYears(years) : null;
            for (int i = 0; i < rows.Count; i++)
            {
                var row = rows[i];
                if (row is null) { errors[$"annuities[{i}]"] = "The annuity's monthly payment must be positive."; continue; }
                if (row.MonthlyAmount <= 0) errors[$"annuities[{i}].monthlyAmount"] = "The annuity's monthly payment must be positive.";
                bool typeValid = row.IsDia || string.Equals(row.Type, "spia", StringComparison.OrdinalIgnoreCase);
                if (!typeValid) errors[$"annuities[{i}].type"] = "The annuity must be a SPIA or a DIA.";

                if (row.ParsedPaidWith is not PurchaseSource source)
                {
                    errors[$"annuities[{i}].paidWith"] = "Must be Tax Deferred or After-tax.";
                    continue;
                }

                // Something to buy, its date, then a DIA's start within 2 years of it
                if (!(row.Investment > 0))
                {
                    errors[$"annuities[{i}].investment"] = "A planned purchase's investment amount must be positive.";
                    continue;
                }
                DateOnly? date = row.PurchaseDate;
                if (date is not DateOnly purchase || (end is DateOnly last && (purchase < retirementDate || purchase >= last)))
                {
                    errors[$"annuities[{i}].purchaseDate"] = "The purchase date must be on or after the day your plan starts and before the plan ends.";
                    continue;
                }

                // Before 59½, payments from Tax Deferred money must stay equal: no COLA on one that starts paying before then
                // (a SPIA on its purchase date, a DIA on its start date)
                bool taxDeferredMoney = source == PurchaseSource.TaxDeferred;
                DateOnly? firstPayment = row.IsDia ? row.StartDate : date;
                if (row.Cola && taxDeferredMoney && birthdate is DateOnly born && firstPayment is DateOnly paying && !Annuity.ColaAllowedFromTaxDeferred(born, paying))
                    errors[$"annuities[{i}].cola"] = $"A COLA annuity bought with Tax Deferred money can't start paying before 59½: payments before 59½ must stay equal. Untick the COLA, pay with after-tax money, or have it start paying on or after {Annuity.FiftyNineAndAHalf(born).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}.";

                if (typeValid && row.IsDia && date is DateOnly bought
                    && (row.StartDate is not DateOnly first || first <= bought || first > bought.AddYears(2) || (end is DateOnly stop && first >= stop)))
                    errors[$"annuities[{i}].startDate"] = "A planned DIA's payments must start after its purchase date, no more than 2 years after it, and before the plan ends.";
            }
        }
    }
}
