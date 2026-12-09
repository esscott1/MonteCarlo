using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // One annuity (the Scenario runner's Annuity tab, Plus, its COLA too). The monthly payment (the first one: with a COLA
    // the page has already taken its 10% off), the investment amount, "spia" or "dia", and whether it has the app's COLA
    // (Annuity.ColaIncrease, 2% each January).
    //
    // PaidWith says what pays for it: "owned" (the default: already owned, its cost not taken from anything), or a planned
    // purchase (PlannedPurchase) paid with "taxDeferred", "brokerage", "roth" or "arrival1"-"arrival3" (a money-arriving
    // row). An owned annuity's SPIA pays from the Retire On date and its DIA from StartDate, at least two years out; its
    // TaxDeferred box sets the tax treatment. A planned one is bought on PurchaseDate (a money-arriving one as that money
    // arrives, January 1 after its year), its SPIA paying from then and its DIA from StartDate, no more than 2 years
    // later; its source sets the tax treatment (Tax Deferred money buys a pre-tax annuity, anything else an after-tax one).
    public class AnnuityRequest
    {
        public const int MaxRows = 3;

        public double MonthlyAmount { get; set; }
        public double Investment { get; set; }
        public string? Type { get; set; }
        public DateOnly? StartDate { get; set; }
        public bool TaxDeferred { get; set; }
        public bool Cola { get; set; }
        public string? PaidWith { get; set; }
        public DateOnly? PurchaseDate { get; set; }

        public bool IsDia => string.Equals(Type, "dia", StringComparison.OrdinalIgnoreCase);

        // What PaidWith names: no source for owned (or missing), else the source and, for a money-arriving row, its index.
        // Unknown values are Valid: false.
        public (bool Valid, PurchaseSource? Source, int ArrivalIndex) ParsedPaidWith => PaidWith?.ToLowerInvariant() switch
        {
            null or "" or "owned" => (true, null, -1),
            "taxdeferred" => (true, PurchaseSource.TaxDeferred, -1),
            "brokerage" => (true, PurchaseSource.Brokerage, -1),
            "roth" => (true, PurchaseSource.Roth, -1),
            "arrival1" => (true, PurchaseSource.MoneyArriving, 0),
            "arrival2" => (true, PurchaseSource.MoneyArriving, 1),
            "arrival3" => (true, PurchaseSource.MoneyArriving, 2),
            _ => (false, null, -1)
        };

        // The earliest first payment a DIA already owned may have: two years from today, less a day so a visitor whose
        // local date is a day behind the server's isn't refused the page's own minimum
        public static DateOnly EarliestDiaStart(DateOnly today) => today.AddYears(2).AddDays(-1);

        // The day money arriving `years` after retiring can buy an annuity: January 1 after that model year
        public static DateOnly ArrivalPurchaseDate(DateOnly retirementDate, int years) => MoneyArrival.PurchaseDate(retirementDate, years);

        // The engine's annuity. Call on a validated request.
        public Annuity ToAnnuity(DateOnly retirementDate, IReadOnlyList<MoneyArrivalRequest> arrivals)
        {
            var (_, source, arrivalIndex) = ParsedPaidWith;
            if (source is not PurchaseSource from)
            {
                return new Annuity
                {
                    MonthlyPayment = MonthlyAmount,
                    FirstPayment = IsDia ? StartDate!.Value : retirementDate,
                    Basis = TaxDeferred ? 0 : Investment,
                    AnnualIncrease = Cola ? Annuity.ColaIncrease : 0
                };
            }

            var date = from == PurchaseSource.MoneyArriving
                ? ArrivalPurchaseDate(retirementDate, arrivals[arrivalIndex].Years)
                : PurchaseDate!.Value;
            bool preTax = from == PurchaseSource.TaxDeferred
                || (from == PurchaseSource.MoneyArriving && arrivals[arrivalIndex].ParsedKind == MoneyKind.TaxDeferred);
            return new Annuity
            {
                MonthlyPayment = MonthlyAmount,
                FirstPayment = IsDia ? StartDate!.Value : date,
                Basis = preTax ? 0 : Investment,
                AnnualIncrease = Cola ? Annuity.ColaIncrease : 0,
                Purchase = new PlannedPurchase(date, from, Investment, arrivalIndex)
            };
        }

        public static IReadOnlyList<Annuity> ToAnnuities(
            IReadOnlyList<AnnuityRequest>? rows, DateOnly retirementDate, IReadOnlyList<MoneyArrivalRequest>? arrivals) =>
            rows is null ? [] : rows.Select(row => row.ToAnnuity(retirementDate, arrivals ?? [])).ToList();

        // Each row's checks, keyed annuities[i].<field>, and at most MaxRows rows. A planned purchase's dates are checked
        // against the window once the Retire On date and the horizon are valid themselves (horizonValid).
        public static void Validate(
            IReadOnlyList<AnnuityRequest>? rows, DateOnly retirementDate, int years, bool horizonValid,
            IReadOnlyList<MoneyArrivalRequest>? arrivals, Dictionary<string, string> errors)
        {
            if (rows is null) return;
            if (rows.Count > MaxRows)
            {
                errors["annuities"] = "At most 3 can be entered.";
                return;
            }
            arrivals ??= [];
            var earliest = EarliestDiaStart(DateOnly.FromDateTime(DateTime.Today));
            DateOnly? end = horizonValid && years > 0 && retirementDate.Year + years < 9998 ? retirementDate.AddYears(years) : null;
            var spentFromArrival = new double[arrivals.Count];
            for (int i = 0; i < rows.Count; i++)
            {
                var row = rows[i];
                if (row is null) { errors[$"annuities[{i}]"] = "The annuity's monthly payment must be positive."; continue; }
                if (row.MonthlyAmount <= 0) errors[$"annuities[{i}].monthlyAmount"] = "The annuity's monthly payment must be positive.";
                if (row.Investment < 0) errors[$"annuities[{i}].investment"] = "The investment amount must be non-negative.";
                bool typeValid = row.IsDia || string.Equals(row.Type, "spia", StringComparison.OrdinalIgnoreCase);
                if (!typeValid) errors[$"annuities[{i}].type"] = "The annuity must be a SPIA or a DIA.";

                var (paidWithValid, source, arrivalIndex) = row.ParsedPaidWith;
                if (!paidWithValid)
                {
                    errors[$"annuities[{i}].paidWith"] = "Must be Already owned, Tax Deferred, Brokerage, Roth or a money-arriving row.";
                    continue;
                }
                if (source is null)
                {
                    if (typeValid && row.IsDia && (row.StartDate is not DateOnly start || start < earliest))
                        errors[$"annuities[{i}].startDate"] = "A DIA's payments must start at least 2 years from today.";
                    continue;
                }

                // A planned purchase: something to buy, its date, then a DIA's start within 2 years of it
                if (!(row.Investment > 0))
                {
                    errors[$"annuities[{i}].investment"] = "A planned purchase's investment amount must be positive.";
                    continue;
                }
                DateOnly? date = row.PurchaseDate;
                if (source == PurchaseSource.MoneyArriving)
                {
                    var arrival = arrivalIndex < arrivals.Count ? arrivals[arrivalIndex] : null;
                    if (arrival is null || !(arrival.Amount > 0))
                    {
                        errors[$"annuities[{i}].paidWith"] = $"Money arriving {arrivalIndex + 1} has no money to pay for it.";
                        continue;
                    }
                    spentFromArrival[arrivalIndex] += Math.Max(0, row.Investment);
                    if (spentFromArrival[arrivalIndex] > arrival.Amount)
                        errors[$"annuities[{i}].investment"] = $"The annuities paid with money arriving {arrivalIndex + 1} cost more than it brings.";
                    date = arrival.Years >= 0 ? ArrivalPurchaseDate(retirementDate, arrival.Years) : null;
                    if (end is DateOnly last && date is DateOnly arrives && arrives >= last)
                    {
                        errors[$"annuities[{i}].paidWith"] = $"Money arriving {arrivalIndex + 1} arrives too late to buy an annuity before the plan ends.";
                        continue;
                    }
                }
                else if (date is not DateOnly purchase || (end is DateOnly last && (purchase < retirementDate || purchase >= last)))
                {
                    errors[$"annuities[{i}].purchaseDate"] = "The purchase date must be on or after the plan start date and before the plan ends.";
                    continue;
                }

                if (typeValid && row.IsDia && date is DateOnly bought
                    && (row.StartDate is not DateOnly first || first <= bought || first > bought.AddYears(2) || (end is DateOnly stop && first >= stop)))
                    errors[$"annuities[{i}].startDate"] = "A planned DIA's payments must start after its purchase date, no more than 2 years after it, and before the plan ends.";
            }
        }
    }
}
