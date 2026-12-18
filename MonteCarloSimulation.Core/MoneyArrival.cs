namespace MonteCarloSimulation.Core
{
    // Which account money arriving after retirement goes into: after-tax money (an inheritance, a home sale) into
    // Brokerage as basis, or Tax Deferred money (a rollover such as a pension or a spouse's 401(k)) into Tax Deferred,
    // with no basis, to be drawn and taxed like the rest of it.
    public enum MoneyKind
    {
        AfterTax,
        TaxDeferred
    }

    // Money that arrives after retirement (the pages' "money arriving" rows): Amount nominal dollars (not inflated),
    // arriving at the end of model year Year (0 = the calendar year of the Retire On date), into the account Kind names.
    // Market-independent, so RetirementTimeline lays each year's arrivals out ahead of time.
    public sealed record MoneyArrival(double Amount, int Year, MoneyKind Kind = MoneyKind.AfterTax)
    {
        // The last model year money can arrive in: the window's last calendar year, or the one before it when the window
        // ends on January 1 (that year has no days in the window). RetirementTimeline.Build(...).Count - 1, without
        // building it.
        public static int LastYear(DateOnly retirementDate, int years)
        {
            var end = retirementDate.AddYears(years);
            return end.Year - retirementDate.Year - (end.Month == 1 && end.Day == 1 ? 1 : 0);
        }

        // The day this money can first buy an annuity: January 1 after its model year, since it arrives at that year's end
        // (the Optimizer's purchase after it arrives, paid from the account it landed in, is dated then)
        public DateOnly PurchaseDate(DateOnly retirementDate) => PurchaseDate(retirementDate, Year);

        public static DateOnly PurchaseDate(DateOnly retirementDate, int year) => new(retirementDate.Year + year + 1, 1, 1);

        // Every arrival's amount (negatives as 0), in list order: the searches' upper bound on what a plan can spend
        public static double Total(IReadOnlyList<MoneyArrival> arrivals)
        {
            double total = 0;
            for (int i = 0; i < arrivals.Count; i++) total += Math.Max(0, arrivals[i].Amount);
            return total;
        }
    }
}
