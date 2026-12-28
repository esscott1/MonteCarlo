using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer.Tests
{
    // The Optimizer page's withdrawal changes (#156): signed changes that build on each other, kept at their exact dollars
    // by every spend the Optimizer tries (WithdrawalOffsets).
    public class WithdrawalOffsetsTests
    {
        private static SimulationParameters Template(IReadOnlyList<WithdrawalChange>? changes = null, double withdrawal = 0) => new()
        {
            ScenarioDescription = "optimizer withdrawal changes",
            Years = 30,
            Birthdate = new DateOnly(1964, 4, 20),
            RetirementDate = new DateOnly(2026, 7, 1),
            Withdrawal = withdrawal,
            WithdrawalChanges = changes ?? [],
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

        private static readonly DateOnly ClaimAt67 = new(2031, 4, 20);
        private static readonly SocialSecurityCurve Curve = new(2_100, 3_000, 3_720);

        private static PathSimulator Simulator(SimulationParameters template) =>
            new(template, ClaimAt67, 3_000, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

        private static SimulationParameters WithChanges(params WithdrawalChange[] changes)
        {
            var template = Template();
            WithdrawalOffsets.Apply(template, changes);
            return template;
        }

        [Fact]
        public void Apply_SortsByYear_AndBuildsEachChangeOnTheOnesBefore()
        {
            var template = WithChanges(new WithdrawalChange(18, -12_000), new WithdrawalChange(8, -12_000), new WithdrawalChange(23, 18_000));

            Assert.Equal([new WithdrawalChange(8, -12_000), new WithdrawalChange(18, -24_000), new WithdrawalChange(23, -6_000)], template.WithdrawalChanges);
        }

        [Fact]
        public void Apply_WithNoChanges_LeavesTheTemplateAsItWas()
        {
            var template = Template();
            WithdrawalOffsets.Apply(template, []);

            Assert.Empty(template.WithdrawalChanges);
            for (int path = 0; path < 6; path++)
                Assert.Equal(Simulator(Template()).Probe(80_000, path), Simulator(template).Probe(80_000, path));
        }

        [Fact]
        public void EverySpendTried_KeepsEachChangeAtItsExactDollars()
        {
            // At each spend, the plan is the same as the totals start, start - 12,000, start - 24,000 entered by hand. PathSimulator
            // copies the template (ParametersCopy), so this also fails if the copy loses offsets: they'd be read as totals.
            var simulator = Simulator(WithChanges(new WithdrawalChange(8, -12_000), new WithdrawalChange(18, -12_000)));
            foreach (double spend in new[] { 60_000.0, 90_000.0, 110_000.0 })
            {
                var totals = Simulator(Template([new WithdrawalChange(8, spend - 12_000), new WithdrawalChange(18, spend - 24_000)], spend));
                for (int path = 0; path < 12; path++)
                {
                    Assert.Equal(totals.Probe(spend, path), simulator.Probe(spend, path));
                    Assert.Equal(simulator.SurvivesViaEngine(spend, path), simulator.Probe(spend, path).Survived);
                }
            }
        }

        [Fact]
        public void AYearTheChangesTakeBelowZero_SpendsNothing()
        {
            var simulator = Simulator(WithChanges(new WithdrawalChange(5, -50_000)));
            var run = simulator.RunViaEngine(40_000, path: 2).Result.Runs[0];

            Assert.True(run.Years[4].Withdrawal > 0);
            for (int i = 5; i < run.Years.Count; i++) Assert.Equal(0, run.Years[i].Withdrawal);
        }

        private static double Optimize(SimulationParameters template) =>
            SpendingOptimizer.Optimize(new OptimizationInputs { Template = template, SocialSecurity = Curve, Paths = 167 }).Optimum.Recommended.SpendAtMidpoint;

        [Fact]
        public void Optimize_WithSavingsLater_StartsNoLower_AndWithACostLater_NoHigher()
        {
            double none = Optimize(Template());
            double savings = Optimize(WithChanges(new WithdrawalChange(8, -12_000), new WithdrawalChange(18, -12_000)));
            double cost = Optimize(WithChanges(new WithdrawalChange(10, 18_000)));

            Assert.True(savings >= none - PathSimulator.Precision, $"savings {savings}, none {none}");
            Assert.True(savings > none, $"savings {savings}, none {none}");
            Assert.True(cost <= none + PathSimulator.Precision, $"cost {cost}, none {none}");
        }
    }
}
