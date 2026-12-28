namespace MonteCarloSimulation.Core.Tests
{
    // Graduated withdrawals (#146): from each change's model year on, its amount replaces Withdrawal until a later change,
    // inflated and prorated exactly like Withdrawal. Without changes nothing differs.
    public class WithdrawalChangeTests
    {
        // The owner's example: $7,500 a month to start, plan starting July 1, 2026 (a partial first year)
        private static SimulationParameters Household(double stdDev = 0) => new()
        {
            ScenarioDescription = "Graduated withdrawals",
            Years = 35,
            Iterations = 1,
            Withdrawal = 7_500 * 12,
            Birthdate = new DateOnly(1964, 4, 20),
            RetirementDate = new DateOnly(2026, 7, 1),
            InitialTaxableBalance = 1_100_000,
            InitialRothBasis = 80_000,
            InitialRothUnrealizedGain = 70_000,
            InitialBrokerageBasis = 200_000,
            InitialBrokerageUnrealizedGain = 250_000,
            Mean = 0.06,
            StdDev = stdDev,
            SocialSecurityStartDate = new DateOnly(2031, 4, 20),
            SocialSecurityMonthlyAmount = 2_900,
            AnnualStandardDeduction = 16_000,
            EnableRothConversions = true
        };

        [Fact]
        public void Timeline_HoldsTheAmountInForce_FromEachChangesYear()
        {
            var parameters = Household();
            // Out of order on purpose: the latest change at or before each year applies
            parameters.WithdrawalChanges = [new WithdrawalChange(20, 78_000), new WithdrawalChange(5, 96_000)];

            var timeline = RetirementTimeline.Build(parameters);

            Assert.Equal(2026, timeline[0].CalendarYear);
            for (int i = 0; i < timeline.Count; i++)
            {
                double? expected = i < 5 ? null : i < 20 ? 96_000 : 78_000;
                Assert.Equal(expected, timeline[i].WithdrawalChange);
            }
            // Year 20 starts on January 1, 2046
            Assert.Equal(new DateOnly(2046, 1, 1), timeline[20].Start);
        }

        [Fact]
        public void Timeline_WithoutChanges_HasNoAmountInForce()
        {
            foreach (var year in RetirementTimeline.Build(Household()))
                Assert.Null(year.WithdrawalChange);
        }

        [Fact]
        public void EachYearsWithdrawal_IsTheAmountInForce_InflatedAndProrated()
        {
            var parameters = Household();
            parameters.WithdrawalChanges = [new WithdrawalChange(15, 6_500 * 12)];
            var timeline = RetirementTimeline.Build(parameters);

            var run = RunSimulator.Simulate(parameters, timeline, WithdrawalStrategies.For(WithdrawalStrategy.TaxOptimized), new Random(3));

            Assert.Null(run.FailureYear);
            Assert.Equal(timeline.Count, run.Years.Count);
            for (int i = 0; i < run.Years.Count; i++)
            {
                double planned = i < 15 ? 7_500 * 12 : 6_500 * 12;
                Assert.Equal(planned * timeline[i].InflationFactor * timeline[i].Fraction, run.Years[i].Withdrawal);
            }
            // The change in year 15 applies from January 1, 2041; the partial first year is prorated
            Assert.Equal(2041, run.Years[15].CalendarYear);
            Assert.True(timeline[0].Fraction < 1);
        }

        [Fact]
        public void WithoutChanges_EachYearSpendsWithdrawal_AsBefore()
        {
            var parameters = Household();
            var timeline = RetirementTimeline.Build(parameters);

            var run = RunSimulator.Simulate(parameters, timeline, WithdrawalStrategies.For(WithdrawalStrategy.TaxOptimized), new Random(3));

            for (int i = 0; i < run.Years.Count; i++)
                Assert.Equal(parameters.Withdrawal * timeline[i].InflationFactor * timeline[i].Fraction, run.Years[i].Withdrawal);
        }

        [Fact]
        public void BridgeNeed_SumsTheChangedAmounts_BeforeTheGate()
        {
            // Retiring at 50 in 2027: years before 59.5 are behind the gate
            var parameters = Household();
            parameters.Birthdate = new DateOnly(1977, 1, 1);
            parameters.RetirementDate = new DateOnly(2027, 1, 1);
            parameters.ConversionTaxFunding = ConversionTaxFunding.BridgeAware;
            parameters.WithdrawalChanges = [new WithdrawalChange(3, 120_000)];
            var timeline = RetirementTimeline.Build(parameters);

            double expected = 0;
            for (int i = 1; i < timeline.Count && !timeline[i].AgeEligible; i++)
                expected += (i < 3 ? parameters.Withdrawal : 120_000) * timeline[i].InflationFactor * timeline[i].Fraction;

            Assert.True(expected > 0);
            Assert.Equal(expected, RunSimulator.BridgeNeed(parameters, timeline, timeline[0]));
        }

        [Fact]
        public void TheScale_MultipliesOnlyTheChangedAmounts()
        {
            var parameters = Household();
            parameters.WithdrawalChanges = [new WithdrawalChange(10, 80_000)];
            parameters.WithdrawalChangeScale = 1.25;
            var timeline = RetirementTimeline.Build(parameters);

            var run = RunSimulator.Simulate(parameters, timeline, WithdrawalStrategies.For(WithdrawalStrategy.TaxOptimized), new Random(3));

            Assert.Equal(parameters.Withdrawal * timeline[9].InflationFactor * timeline[9].Fraction, run.Years[9].Withdrawal);
            Assert.Equal(80_000 * 1.25 * timeline[10].InflationFactor * timeline[10].Fraction, run.Years[10].Withdrawal);
        }

        // --- Changes as offsets from Withdrawal (#156: the Optimizer page's monthly changes) ---

        [Fact]
        public void AsOffsets_EachYearSpendsWithdrawalPlusTheOffsetInForce_NeverBelowZero()
        {
            var parameters = Household();
            parameters.Withdrawal = 96_000;
            parameters.WithdrawalChanges = [new WithdrawalChange(18, -24_000), new WithdrawalChange(8, -12_000), new WithdrawalChange(30, -120_000)];
            parameters.WithdrawalChangesAreOffsets = true;
            var timeline = RetirementTimeline.Build(parameters);

            var run = RunSimulator.Simulate(parameters, timeline, WithdrawalStrategies.For(WithdrawalStrategy.TaxOptimized), new Random(3));

            Assert.Equal(timeline.Count, run.Years.Count);
            for (int i = 0; i < run.Years.Count; i++)
            {
                double offset = i < 8 ? 0 : i < 18 ? -12_000 : i < 30 ? -24_000 : -120_000;
                double planned = i < 8 ? 96_000 : Math.Max(0, 96_000 + offset);
                Assert.Equal(planned * timeline[i].InflationFactor * timeline[i].Fraction, run.Years[i].Withdrawal);
            }
            // From year 30 the offsets add up to more than the start: those years spend exactly 0
            Assert.Equal(0, run.Years[30].Withdrawal);
        }

        [Fact]
        public void AsOffsets_IgnoreTheScale()
        {
            var parameters = Household();
            parameters.WithdrawalChanges = [new WithdrawalChange(10, -12_000)];
            parameters.WithdrawalChangesAreOffsets = true;
            parameters.WithdrawalChangeScale = 1.25;
            var timeline = RetirementTimeline.Build(parameters);

            var run = RunSimulator.Simulate(parameters, timeline, WithdrawalStrategies.For(WithdrawalStrategy.TaxOptimized), new Random(3));

            Assert.Equal((parameters.Withdrawal - 12_000) * timeline[10].InflationFactor * timeline[10].Fraction, run.Years[10].Withdrawal);
        }

        [Fact]
        public void NotAsOffsets_TheSameChangesAreTotals_AsBefore()
        {
            var parameters = Household();
            parameters.WithdrawalChanges = [new WithdrawalChange(10, 80_000)];
            var timeline = RetirementTimeline.Build(parameters);

            var run = RunSimulator.Simulate(parameters, timeline, WithdrawalStrategies.For(WithdrawalStrategy.TaxOptimized), new Random(3));

            Assert.False(parameters.WithdrawalChangesAreOffsets);
            Assert.Equal(80_000 * timeline[10].InflationFactor * timeline[10].Fraction, run.Years[10].Withdrawal);
        }

        // --- Survival moves the right way on the same markets (SC-001, SC-002) ---

        private const int Paths = 200;

        // How many of the same seeded paths survive, at a spend where some fail
        private static (int Count, bool[] Each) Survivors(SimulationParameters parameters, WithdrawalStrategy order, RothConversionTarget target)
        {
            var timeline = RetirementTimeline.Build(parameters);
            var returns = RunSimulator.SeededReturns(parameters, timeline.Count, Paths);
            var strategy = WithdrawalStrategies.For(order);
            var ceiling = ConversionTargets.CeilingFor(target);
            var each = new bool[Paths];
            int count = 0;
            for (int path = 0; path < Paths; path++)
                if (each[path] = RunSimulator.Survives(parameters, timeline, strategy, returns[path], ceiling, out _)) count++;
            return (count, each);
        }

        private static SimulationParameters Risky(double? year15Monthly)
        {
            var parameters = Household(stdDev: 0.15);
            parameters.Withdrawal = 8_500 * 12;
            if (year15Monthly is double monthly) parameters.WithdrawalChanges = [new WithdrawalChange(15, monthly * 12)];
            return parameters;
        }

        [Fact]
        public void ALowerLaterAmount_NeverFailsAPathThatSurvivedWithoutIt_WithAFixedOrderAndNoConversions()
        {
            var without = Risky(null);
            without.EnableRothConversions = false;
            var with = Risky(7_000);
            with.EnableRothConversions = false;

            var (countWithout, eachWithout) = Survivors(without, WithdrawalStrategy.TaxOptimized, RothConversionTarget.None);
            var (countWith, eachWith) = Survivors(with, WithdrawalStrategy.TaxOptimized, RothConversionTarget.None);

            Assert.InRange(countWithout, 1, Paths - 1);
            for (int path = 0; path < Paths; path++)
                if (eachWithout[path]) Assert.True(eachWith[path], $"path {path} survived without the change but not with it");
            Assert.True(countWith > countWithout, $"{countWith} with, {countWithout} without");
        }

        [Fact]
        public void ALowerLaterAmount_SurvivesAsOftenOrMore_WithTheAppsOwnChoice()
        {
            var without = Risky(null);
            var with = Risky(7_000);
            var pickWithout = AutomaticStrategy.Resolve(without, RetirementTimeline.Build(without));
            var pickWith = AutomaticStrategy.Resolve(with, RetirementTimeline.Build(with));

            int countWithout = Survivors(without, pickWithout.Order, pickWithout.Target).Count;
            int countWith = Survivors(with, pickWith.Order, pickWith.Target).Count;

            Assert.InRange(countWithout, 1, Paths - 1);
            Assert.True(countWith >= countWithout, $"{countWith} with, {countWithout} without");
        }

        [Fact]
        public void AHigherLaterAmount_SurvivesAsOftenOrLess()
        {
            var without = Risky(null);
            without.EnableRothConversions = false;
            var with = Risky(10_000);
            with.EnableRothConversions = false;

            int countWithout = Survivors(without, WithdrawalStrategy.TaxOptimized, RothConversionTarget.None).Count;
            int countWith = Survivors(with, WithdrawalStrategy.TaxOptimized, RothConversionTarget.None).Count;

            Assert.True(countWith <= countWithout, $"{countWith} with, {countWithout} without");
        }
    }
}
