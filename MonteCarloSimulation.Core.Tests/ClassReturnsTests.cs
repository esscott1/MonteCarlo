using MonteCarloSimulation.Core;
using Xunit;

namespace MonteCarloSimulation.Core.Tests
{
    // Each year of a run reports the stock, bond and cash returns the asset mix drew (the Game tab's road signs).
    // Keeping them changes no draw: the blended return is the same figure, bit for bit.
    public class ClassReturnsTests
    {
        private static SimulationParameters Parameters(bool mix, double withdrawal = 108_000)
        {
            var parameters = new SimulationParameters
            {
                Years = 38,
                Iterations = 40,
                Withdrawal = withdrawal,
                Birthdate = new DateOnly(1969, 7, 7),
                RetirementDate = new DateOnly(2027, 3, 15),
                InitialTaxableBalance = 1_200_000,
                InitialRothBasis = 150_000,
                InitialRothUnrealizedGain = 50_000,
                InitialBrokerageBasis = 300_000,
                InitialBrokerageUnrealizedGain = 300_000,
                Mean = 0.07,
                StdDev = 0.12,
                SocialSecurityStartDate = new DateOnly(2031, 7, 7),
                SocialSecurityMonthlyAmount = 2_800,
                AnnualStandardDeduction = 16_000,
                EnableRothConversions = true,
                ScenarioDescription = "Class returns"
            };
            return mix ? LeanRunTests.WithAssetMix(parameters) : parameters;
        }

        [Fact]
        public void EveryYear_ReportsTheThreeReturns_WhichBlendToTheYearsReturnExactly()
        {
            var parameters = Parameters(mix: true);
            var mix = parameters.AssetMix!;
            var output = MonteCarloEngine.Run(parameters, new Random(2026));

            int years = 0;
            foreach (var run in output.Result.Runs)
            {
                foreach (var year in run.Years)
                {
                    Assert.NotNull(year.StockReturn);
                    Assert.NotNull(year.BondReturn);
                    Assert.NotNull(year.CashReturn);
                    double blended = mix.StockWeight * year.StockReturn!.Value
                        + mix.BondWeight * year.BondReturn!.Value
                        + mix.CashWeight * year.CashReturn!.Value;
                    Assert.Equal(BitConverter.DoubleToInt64Bits(year.RateOfReturn), BitConverter.DoubleToInt64Bits(blended));
                    years++;
                }
            }
            Assert.True(years > 40 * 20);
        }

        [Fact]
        public void TheReport_DrawsExactlyWhatTheSeededPathsDraw()
        {
            // Path i of SeededReturns is new Random(i), which the lean searches run; the full report with that Random must
            // show the same returns, so keeping the class returns moved no draw
            var parameters = Parameters(mix: true);
            parameters.Iterations = 1;
            var timeline = RetirementTimeline.Build(parameters);
            var paths = RunSimulator.SeededReturns(parameters, timeline.Count, 25);
            var strategy = WithdrawalStrategies.For(WithdrawalStrategy.TaxOptimized);

            for (int path = 0; path < paths.Length; path++)
            {
                var run = RunSimulator.Simulate(parameters, timeline, strategy, new Random(path));
                for (int year = 0; year < run.Years.Count; year++)
                    Assert.Equal(BitConverter.DoubleToInt64Bits(paths[path][year]), BitConverter.DoubleToInt64Bits(run.Years[year].RateOfReturn));
            }
        }

        [Fact]
        public void AFailedRunsLastYear_HasItsReturns()
        {
            var output = MonteCarloEngine.Run(Parameters(mix: true, withdrawal: 260_000), new Random(5));
            var failed = output.Result.Runs.Where(r => r.Failed).ToList();

            Assert.NotEmpty(failed);
            Assert.All(failed, run => Assert.NotNull(run.Years[^1].StockReturn));
        }

        [Fact]
        public void WithoutAnAssetMix_ThereAreNoClassReturns()
        {
            var output = MonteCarloEngine.Run(Parameters(mix: false), new Random(2026));

            Assert.All(output.Result.Runs.SelectMany(r => r.Years), year =>
            {
                Assert.Null(year.StockReturn);
                Assert.Null(year.BondReturn);
                Assert.Null(year.CashReturn);
            });
        }
    }
}
