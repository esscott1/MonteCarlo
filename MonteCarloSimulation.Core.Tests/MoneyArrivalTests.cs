namespace MonteCarloSimulation.Core.Tests
{
    // Money arriving after retirement (the pages' "money arriving" rows): each amount lands at the end of its model year,
    // after-tax money into Brokerage as basis, Tax Deferred money into Tax Deferred with no basis, from where it's drawn,
    // gated and taxed like the rest of Tax Deferred.
    public class MoneyArrivalTests
    {
        // A flat market (every return 0), so balances move only by what's drawn and what arrives
        private static SimulationParameters Flat(DateOnly birthdate, DateOnly retirement, double withdrawal, params MoneyArrival[] arrivals) => new()
        {
            Years = 20,
            Iterations = 1,
            Withdrawal = withdrawal,
            Birthdate = birthdate,
            RetirementDate = retirement,
            InitialTaxableBalance = 0,
            InitialBrokerageBasis = 300_000,
            Mean = 0,
            StdDev = 0,
            MoneyArrivals = arrivals,
            SocialSecurityStartDate = birthdate.AddYears(70),
            AnnualStandardDeduction = 16_000,
            WithdrawalStrategy = WithdrawalStrategy.ProRata,
            ScenarioDescription = "money arriving"
        };

        private static RunSummary Run(SimulationParameters parameters) =>
            RunSimulator.Simulate(parameters, RetirementTimeline.Build(parameters), WithdrawalStrategies.For(parameters.WithdrawalStrategy), new Random(1));

        [Theory]
        [InlineData(2027, 1, 1, 30)] // the window ends on January 1, so its last calendar year has no days
        [InlineData(2027, 7, 15, 30)]
        [InlineData(2028, 2, 29, 12)]
        [InlineData(2026, 12, 31, 1)]
        public void LastYear_IsTheTimelinesLastModelYear(int year, int month, int day, int years)
        {
            var retirement = new DateOnly(year, month, day);
            var parameters = Flat(new DateOnly(1965, 1, 1), retirement, 0);
            parameters.Years = years;

            Assert.Equal(RetirementTimeline.Build(parameters).Count - 1, MoneyArrival.LastYear(retirement, years));
        }

        [Fact]
        public void PurchaseDate_IsJanuaryFirstAfterTheArrivalsModelYear()
        {
            var retirement = new DateOnly(2027, 6, 15);

            Assert.Equal(new DateOnly(2038, 1, 1), new MoneyArrival(1_000_000, 10).PurchaseDate(retirement));
            Assert.Equal(new DateOnly(2028, 1, 1), new MoneyArrival(1_000_000, 0, MoneyKind.TaxDeferred).PurchaseDate(retirement));
            // The model year's first day is the timeline's own: the day after that year ends
            var parameters = Flat(new DateOnly(1965, 1, 1), retirement, 0);
            Assert.Equal(RetirementTimeline.Build(parameters)[10].End, new MoneyArrival(1, 10).PurchaseDate(retirement));
        }

        [Fact]
        public void ATaxDeferredArrival_LandsInTaxDeferred_AtItsYearsEnd_WithNoBasis()
        {
            var birthdate = new DateOnly(1962, 1, 1);
            var retirement = new DateOnly(2027, 1, 1);
            var without = Run(Flat(birthdate, retirement, 0));
            var with = Run(Flat(birthdate, retirement, 0, new MoneyArrival(250_000, 3, MoneyKind.TaxDeferred)));

            Assert.Equal(250_000, with.Years[3].MoneyArrivedTaxDeferred);
            Assert.Equal(0, with.Years[3].MoneyArrivedAfterTax);
            Assert.Equal(0, with.Years[2].TaxableBalance);
            Assert.Equal(250_000, with.Years[3].TaxableBalance);
            // Nothing else moves: Brokerage and Roth are as without it
            for (int year = 0; year <= 3; year++)
            {
                Assert.Equal(without.Years[year].BrokerageBalance, with.Years[year].BrokerageBalance);
                Assert.Equal(without.Years[year].RothBalance, with.Years[year].RothBalance);
            }
        }

        [Fact]
        public void TwoAfterTaxArrivals_InOneYear_DepositTheirSum_AsBrokerageBasis()
        {
            var parameters = Flat(new DateOnly(1962, 1, 1), new DateOnly(2027, 1, 1), 0,
                new MoneyArrival(100_000, 2), new MoneyArrival(40_000, 2), new MoneyArrival(5_000, 4));
            var run = Run(parameters);

            Assert.Equal(140_000, run.Years[2].MoneyArrivedAfterTax);
            Assert.Equal(300_000 + 140_000, run.Years[2].BrokerageBalance);
            Assert.Equal(5_000, run.Years[4].MoneyArrivedAfterTax);
            Assert.Equal(0, run.Years[3].MoneyArrivedAfterTax);

            // All basis: selling it later realizes no gain
            var accounts = Accounts.FromParameters(parameters);
            accounts.DepositBrokerageCash(140_000);
            Assert.Equal(accounts.Brokerage, accounts.BrokerageBasis);
        }

        [Fact]
        public void ATaxDeferredArrival_BeforeFiftyNineAndAHalf_IsntDrawnUntilTheGateOpens()
        {
            // 55 on the Retire On date: years 0-4 are behind the gate, from 60 the pro-rata order draws Tax Deferred too
            var run = Run(Flat(new DateOnly(1972, 1, 1), new DateOnly(2027, 1, 1), 20_000, new MoneyArrival(500_000, 0, MoneyKind.TaxDeferred)));

            Assert.Equal(500_000, run.Years[0].TaxableBalance);
            foreach (var year in run.Years.Where(y => !y.AgeEligible)) Assert.Equal(0, year.TaxableWithdrawal);
            var firstOpen = run.Years.First(y => y.AgeEligible);
            Assert.True(firstOpen.TaxableWithdrawal > 0);
            Assert.True(firstOpen.OrdinaryTaxAmount >= 0);
        }

        [Fact]
        public void ATaxDeferredArrival_CountsInTheNextYearsRequiredDistribution()
        {
            // Born 1953: RMDs from 73, so they're due from the Retire On date; nothing in Tax Deferred until the arrival
            var run = Run(Flat(new DateOnly(1953, 6, 1), new DateOnly(2027, 1, 1), 0, new MoneyArrival(400_000, 0, MoneyKind.TaxDeferred)));

            Assert.Equal(0, run.Years[0].RequiredMinimumDistribution);
            var next = run.Years[1];
            Assert.NotNull(next.RmdDivisor);
            Assert.Equal(400_000 / next.RmdDivisor!.Value, next.RequiredMinimumDistribution, 6);
        }

        [Fact]
        public void TheTotal_CountsEveryArrival_NegativesAsZero()
        {
            Assert.Equal(0, MoneyArrival.Total([]));
            Assert.Equal(350_000, MoneyArrival.Total([new MoneyArrival(300_000, 1), new MoneyArrival(-10, 2), new MoneyArrival(50_000, 3, MoneyKind.TaxDeferred)]));
        }
    }
}
