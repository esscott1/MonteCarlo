using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer.Tests
{
    // Optimize on a graduated plan (#146): every spend the Optimizer tries scales the starting amount and every
    // graduated withdrawal by the same factor, so the plan keeps its shape.
    public class GraduatedOptimizeTests
    {
        private const double StartAnnual = 7_500 * 12;

        private static SimulationParameters Template(double withdrawal = StartAnnual, IReadOnlyList<WithdrawalChange>? changes = null) => new()
        {
            ScenarioDescription = "graduated optimize",
            Years = 30,
            Birthdate = new DateOnly(1964, 4, 20),
            RetirementDate = new DateOnly(2026, 7, 1),
            Withdrawal = withdrawal,
            WithdrawalChanges = changes ?? [new WithdrawalChange(5, 8_000 * 12), new WithdrawalChange(20, 6_500 * 12)],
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

        private static PathSimulator Simulator(SimulationParameters template) =>
            new(template, ClaimAt67, 3_000, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

        [Fact]
        public void AProbe_RunsThePlanScaledByOneFactor_ExactlyAsThePreScaledPlan()
        {
            var simulator = Simulator(Template());
            foreach (double spend in new[] { 70_000.0, 90_000.0, 104_000.0 })
            {
                double factor = spend / StartAnnual;
                // The same plan with every amount already scaled, tried at its own withdrawal (a factor of exactly 1)
                var scaled = Simulator(Template(spend, [new WithdrawalChange(5, 8_000 * 12 * factor), new WithdrawalChange(20, 6_500 * 12 * factor)]));
                for (int path = 0; path < 12; path++)
                    Assert.Equal(scaled.Probe(spend, path), simulator.Probe(spend, path));
            }
        }

        [Fact]
        public void AProbeAtTheTemplatesOwnWithdrawal_RunsTheRowsAsEntered_LikeTheEngine()
        {
            var simulator = Simulator(Template());
            int survived = 0;
            for (int path = 0; path < 30; path++)
            {
                bool probe = simulator.Probe(StartAnnual, path).Survived;
                Assert.Equal(simulator.SurvivesViaEngine(StartAnnual, path), probe);
                if (probe) survived++;
            }
            Assert.InRange(survived, 1, 29);
        }

        [Fact]
        public void WithAZeroStartingAmount_ProbesKeepTheRowsAsEntered()
        {
            var simulator = Simulator(Template(0));
            var entered = Simulator(Template(50_000));
            for (int path = 0; path < 12; path++)
                Assert.Equal(entered.Probe(50_000, path), simulator.Probe(50_000, path));
        }

        [Fact]
        public void Optimize_OnAGraduatedPlan_SpendsMoreToStartWhenLaterAmountsAreLower()
        {
            var curve = new SocialSecurityCurve(2_100, 3_000, 3_720);
            var level = Template(changes: []);
            var lowerLater = Template(changes: [new WithdrawalChange(15, 5_000 * 12)]);

            double levelSpend = SpendingOptimizer.Optimize(new OptimizationInputs { Template = level, SocialSecurity = curve, Paths = 167 }).Optimum.Recommended.SpendAtMidpoint;
            double graduatedSpend = SpendingOptimizer.Optimize(new OptimizationInputs { Template = lowerLater, SocialSecurity = curve, Paths = 167 }).Optimum.Recommended.SpendAtMidpoint;

            // The graduated plan's later amount is two-thirds of its start, so its starting amount can be higher
            Assert.True(graduatedSpend > levelSpend, $"graduated {graduatedSpend}, level {levelSpend}");
        }
    }
}
