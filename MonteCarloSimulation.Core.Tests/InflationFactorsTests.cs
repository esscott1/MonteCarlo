using MonteCarloSimulation.Core;
using Xunit;

namespace MonteCarloSimulation.Core.Tests
{
    // SimulationRunOutput.InflationFactors (#197): each model year's inflation factor, reported once with a result so
    // Play the game can show a year's spending in today's dollars without working inflation out itself.
    public class InflationFactorsTests
    {
        private static SimulationParameters Plan(DateOnly start, double withdrawal = 96_000) => new()
        {
            Years = 30, Iterations = 3, Withdrawal = withdrawal,
            Birthdate = new DateOnly(1962, 3, 15), RetirementDate = start,
            InitialTaxableBalance = 3_000_000, InitialRothBasis = 200_000, InitialRothUnrealizedGain = 100_000,
            InitialBrokerageBasis = 1_500_000, InitialBrokerageUnrealizedGain = 500_000,
            Mean = 0.05, StdDev = 0,
            SocialSecurityStartDate = new DateOnly(2032, 3, 15), SocialSecurityMonthlyAmount = 3_000,
            AnnualStandardDeduction = 16_000, EnableRothConversions = true,
            WithdrawalStrategy = WithdrawalStrategy.TaxOptimized, RothConversionTarget = RothConversionTarget.Bracket12,
            ScenarioDescription = "inflation factors"
        };

        [Theory]
        [InlineData(2026, 1, 1)]
        [InlineData(2027, 1, 1)]
        [InlineData(2029, 7, 10)]
        public void ThereIsOneFactorPerModelYear_TheTimelinesOwn(int year, int month, int day)
        {
            var parameters = Plan(new DateOnly(year, month, day));
            var output = MonteCarloEngine.Run(parameters, new Random(5));
            var timeline = RetirementTimeline.Build(parameters);

            Assert.Equal(timeline.Count, output.InflationFactors.Count);
            for (int i = 0; i < timeline.Count; i++)
                Assert.Equal(timeline[i].InflationFactor, output.InflationFactors[i]);
        }

        [Fact]
        public void APlanStartingInTheTablesYear_StartsAtOne_AndPricesOnlyRise()
        {
            var factors = MonteCarloEngine.Run(Plan(new DateOnly(2026, 1, 1)), new Random(5)).InflationFactors;

            Assert.Equal(1.0, factors[0]);
            for (int i = 1; i < factors.Count; i++) Assert.True(factors[i] > factors[i - 1]);
        }

        // What the game relies on: a year's planned spending, divided by its factor and its share of the year, is the
        // plan's spending in today's dollars, exactly.
        [Theory]
        [InlineData(2027, 1, 1)]
        [InlineData(2029, 7, 10)]
        public void AYearsSpendingOverItsFactor_IsThePlansSpendingInTodaysDollars(int year, int month, int day)
        {
            var parameters = Plan(new DateOnly(year, month, day));
            var output = MonteCarloEngine.Run(parameters, new Random(5));
            var run = output.Result.Runs[0];

            Assert.False(run.Failed);
            foreach (var detail in run.Years)
                Assert.Equal(parameters.Withdrawal, detail.Withdrawal / output.InflationFactors[detail.Year] / detail.YearFraction, 6);
        }

        // Another spend and another market: the same factors
        [Fact]
        public void TheFactorsFollowThePlansDatesOnly_NotItsSpendingOrItsMarkets()
        {
            var start = new DateOnly(2028, 4, 1);
            var one = MonteCarloEngine.Run(Plan(start), new Random(1)).InflationFactors;
            var other = MonteCarloEngine.Run(Plan(start, withdrawal: 40_000), new Random(99)).InflationFactors;

            Assert.Equal(one, other);
        }
    }
}
