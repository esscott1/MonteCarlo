namespace MonteCarloSimulation.Core
{
    // One simulated run: its year-by-year detail plus summary stats derived from it. A failed run's
    // Years ends with the failure year itself. A run the engine was asked to carry on (the Scenario runner's, issue #187)
    // also has LaterYears, the years after it to the end of the plan, and ShortYears. Every figure below reads Years
    // only, so a run that fell short is summed up exactly as one that ended there.
    // A year of a run that fell short of its planned spending: its model-year index (RunYearDetail.Year) and what it
    // actually spent, after tax and any Medicare surcharge, which is less than the year's Withdrawal.
    public readonly record struct ShortYear(int Year, double Spent);

    public record RunSummary
    {
        public required IReadOnlyList<RunYearDetail> Years { get; init; }
        public required int? FailureYear { get; init; }
        // The years after the failure year, to the end of the plan; empty for a run that lasted or wasn't carried on
        public IReadOnlyList<RunYearDetail> LaterYears { get; init; } = [];
        // Each year that fell short, the failure year first; empty unless the run was carried on
        public IReadOnlyList<ShortYear> ShortYears { get; init; } = [];

        public bool Failed => FailureYear.HasValue;
        public double EndingBalance => Years[^1].Balance;
        public double AverageAnnualReturn => Years.Average(y => y.RateOfReturn);
        public double AverageTaxRate => Years.Average(y => y.TaxRate);
        // Income tax and capital gains tax, plus payroll tax on any wages
        public double LifetimeTaxesPaid => Years.Sum(y => y.OrdinaryTaxAmount) + Years.Sum(y => y.CapitalGainsTaxAmount) + Years.Sum(y => y.PayrollTax);
        public double LifetimeIrmaaSurcharges => Years.Sum(y => y.IrmaaSurcharge);

        // Ties resolve to the earliest year.
        public int HighestReturnYear => FirstYearOf(y => y.RateOfReturn, Years.Max(y => y.RateOfReturn));
        public double HighestReturnValue => Years.Max(y => y.RateOfReturn);
        public int LowestReturnYear => FirstYearOf(y => y.RateOfReturn, Years.Min(y => y.RateOfReturn));
        public double LowestReturnValue => Years.Min(y => y.RateOfReturn);
        public int LowestBalanceYear => FirstYearOf(y => y.Balance, Years.Min(y => y.Balance));
        public double LowestBalanceValue => Years.Min(y => y.Balance);

        private int FirstYearOf(Func<RunYearDetail, double> selector, double value) =>
            Years.First(y => selector(y) == value).Year;
    }
}
