using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer.Tests
{
    // Optimize with spending events (#167): every spend the Optimizer tries changes only the Monthly Spending, and each
    // event keeps its own dollars.
    public class SpendingEventOptimizeTests
    {
        private static readonly SpendingEvent MortgageEnds = new(new DateOnly(2036, 5, 1), -500 * 12, true);
        private static readonly SpendingEvent Travel = new(new DateOnly(2030, 1, 1), 300 * 12, false);

        private static SimulationParameters Template(params SpendingEvent[] events) => new()
        {
            ScenarioDescription = "optimize with events",
            Years = 30,
            Birthdate = new DateOnly(1964, 4, 20),
            RetirementDate = new DateOnly(2026, 7, 1),
            SpendingEvents = events,
            InitialTaxableBalance = 1_100_000,
            InitialRothBasis = 80_000,
            InitialRothUnrealizedGain = 70_000,
            InitialBrokerageBasis = 200_000,
            InitialBrokerageUnrealizedGain = 250_000,
            AnnualStandardDeduction = 16_000,
            EnableRothConversions = true,
            Mean = 0.0807,
            StdDev = 0.1915
        };

        private static PathSimulator Simulator(SimulationParameters template) =>
            new(template, new DateOnly(2031, 4, 20), 3_000, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

        [Fact]
        public void EverySpendTried_KeepsEachEventAtItsOwnDollars()
        {
            var with = Simulator(Template(MortgageEnds, Travel));
            var without = Simulator(Template());
            double[]? each = null;
            foreach (double spend in new[] { 60_000.0, 75_000.0, 90_000.0 })
            {
                // What the events add to each year, the same at every spend (path 2 lasts the whole plan at all three)
                var years = with.RunViaEngine(spend, path: 2).Result.Runs[0].Years;
                var plain = without.RunViaEngine(spend, path: 2).Result.Runs[0].Years;
                Assert.Equal(31, years.Count);
                var added = years.Zip(plain, (a, b) => Math.Round(a.Withdrawal - b.Withdrawal, 4)).ToArray();
                Assert.Equal(each ??= added, added);
                for (int path = 0; path < 12; path++)
                    Assert.Equal(with.SurvivesViaEngine(spend, path), with.Probe(spend, path).Survived);
            }
            Assert.Equal(0, each![3]);
            Assert.NotEqual(0, each[4]);
        }

        private static SpendOptimum Optimize(params SpendingEvent[] events) =>
            SpendingOptimizer.Optimize(new OptimizationInputs { Template = Template(events), SocialSecurity = new(2_100, 3_000, 3_720), Paths = 167 }).Optimum;

        [Fact]
        public void Optimize_StartsHigherWhenABillEnds_AndLowerWhenOneStarts()
        {
            double none = Optimize().Recommended.SpendAtMidpoint;
            double ends = Optimize(MortgageEnds).Recommended.SpendAtMidpoint;
            double starts = Optimize(Travel).Recommended.SpendAtMidpoint;

            Assert.True(ends > none, $"ends {ends}, none {none}");
            Assert.True(starts < none, $"starts {starts}, none {none}");
        }

        [Fact]
        public void Optimize_NamesTheFirstYearItsEventsLeaveNothingToSpend()
        {
            Assert.Null(Optimize(MortgageEnds).SpendingBelowZeroYear);
            Assert.Equal(2040, Optimize(new SpendingEvent(new DateOnly(2040, 1, 1), -30_000 * 12, false)).SpendingBelowZeroYear);
        }
    }
}
