namespace MonteCarloSimulation.Core
{
    public class SimulationParameters
    {
        // Years the money must last, counted from RetirementDate.
        public int Years { get; set; }
        public int Iterations { get; set; }
        // Annual spending, in today's (2026) dollars.
        public double Withdrawal { get; set; }
        // Dated changes in spending (the Life Phases tab's events), each added to the year's spending from its date on
        // (SpendingEvent). In any order. Empty: Withdrawal every year.
        public IReadOnlyList<SpendingEvent> SpendingEvents { get; set; } = [];
        public DateOnly Birthdate { get; set; }
        // The simulation starts here: withdrawals begin on this date, and the balances below are as of it.
        public DateOnly RetirementDate { get; set; }
        public double InitialTaxableBalance { get; set; }
        public double InitialRothBasis { get; set; }
        public double InitialRothUnrealizedGain { get; set; }
        public double InitialBrokerageBasis { get; set; }
        public double InitialBrokerageUnrealizedGain { get; set; }
        // A single annual return distribution for the whole portfolio, used when AssetMix is null.
        public double Mean { get; set; }
        public double StdDev { get; set; }
        // Stocks/bonds/cash, each drawn every year (the Scenario runner). Null: draw from Mean/StdDev instead.
        public AssetMix? AssetMix { get; set; }
        // Money arriving after retirement (an inheritance, a rollover): each deposited at the end of its model year into
        // Brokerage or Tax Deferred (MoneyArrival). Empty: none.
        public IReadOnlyList<MoneyArrival> MoneyArrivals { get; set; } = [];
        // First Social Security payment; payments then arrive monthly on the same day of the month.
        public DateOnly SocialSecurityStartDate { get; set; }
        // Monthly Social Security benefit, in today's (2026) dollars.
        public double SocialSecurityMonthlyAmount { get; set; }
        // Income annuities the household buys (the Scenario runner's Annuity tab), each a planned purchase paid from the
        // balances on its date, then paid and taxed on its own terms. Empty: none.
        public IReadOnlyList<Annuity> Annuities { get; set; } = [];
        // One W-2 job (Employment): its pay is income in the years it's paid, taxed first, and anything above the year's
        // spending is saved to Brokerage. Null: no job.
        public Employment? Employment { get; set; }
        // Going back to that job after stopping (WorkPeriod): more stretches of its pay. Only Play the game sets any.
        // Empty: the job's own dates alone.
        public IReadOnlyList<WorkPeriod> ReturnToWork { get; set; } = [];
        // Picks the bracket tables and Medicare IRMAA tiers (FederalTaxBrackets.For).
        public FilingStatus FilingStatus { get; set; } = FilingStatus.Single;
        // Annual standard deduction, in today's (2026) dollars.
        public double AnnualStandardDeduction { get; set; }
        // The user's switch: allow Roth conversions at all. How far to convert is the app's choice (below).
        public bool EnableRothConversions { get; set; }
        // How far a year's conversion fills ordinary income. Not a user input: the app's choice, measured with the Strategy Lab.
        public RothConversionTarget RothConversionTarget { get; set; } = RothConversionTarget.Automatic;
        // Where a conversion's tax comes from. Not a user input: the app's choice, measured with the Strategy Lab.
        public ConversionTaxFunding ConversionTaxFunding { get; set; } = ConversionTaxFunding.FromConversion;
        // Whether and how a year with wages contributes to a Roth IRA (RothContributionYear). Not a user input: the app
        // contributes the most allowed, from the surplus, then from Brokerage while its gains are taxed at 0%; the
        // Strategy Lab sets the others to measure it.
        public RothContributionRule RothContributions { get; set; } = RothContributionRule.ZeroRateSale;
        // Which accounts fund each year's spending. Not a user input: the app's choice, measured with the Strategy Lab.
        public WithdrawalStrategy WithdrawalStrategy { get; set; } = WithdrawalStrategy.Automatic;
        public required string ScenarioDescription { get; set; }
    }
}
