namespace MonteCarloSimulation.Core.Tests
{
    // Spending events (#167): each adds its amount to the year's spending from its date to the end of the plan, in today's
    // dollars (inflated) or in the actual dollars of the date (never raised). Nothing before the date changes, a year never
    // spends less than 0, and without events nothing differs.
    public class SpendingEventTests
    {
        // $7,500 a month, the plan starting July 1, 2026 (a partial first year)
        private static SimulationParameters Household(double stdDev = 0, params SpendingEvent[] events) => new()
        {
            ScenarioDescription = "Spending events",
            Years = 35,
            Iterations = 1,
            Withdrawal = 7_500 * 12,
            SpendingEvents = events,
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

        private static RunSummary Run(SimulationParameters parameters) =>
            RunSimulator.Simulate(parameters, RetirementTimeline.Build(parameters), WithdrawalStrategies.For(WithdrawalStrategy.TaxOptimized), new Random(3));

        private static double Base(SimulationParameters parameters, RetirementYear year) => parameters.Withdrawal * year.InflationFactor * year.Fraction;

        // The owner's example: $500 a month of principal and interest no longer paid, in the dollars of the day
        [Fact]
        public void InFutureDollars_ExactlyThoseDollarsComeOff_EveryYearFromTheDate()
        {
            var parameters = Household(0, new SpendingEvent(new DateOnly(2036, 1, 1), -500 * 12, true));
            var timeline = RetirementTimeline.Build(parameters);
            var run = Run(parameters);

            Assert.Null(run.FailureYear);
            for (int i = 0; i < run.Years.Count; i++)
            {
                double off = timeline[i].CalendarYear < 2036 ? 0 : -6_000 * timeline[i].Fraction;
                Assert.Equal(Base(parameters, timeline[i]) + off, run.Years[i].Withdrawal, 6);
            }
        }

        [Fact]
        public void InTodaysDollars_TheChangeIsInflatedLikeTheSpending()
        {
            var parameters = Household(0, new SpendingEvent(new DateOnly(2036, 1, 1), 300 * 12, false));
            var timeline = RetirementTimeline.Build(parameters);
            var run = Run(parameters);

            var year = timeline.Single(y => y.CalendarYear == 2040);
            Assert.True(year.InflationFactor > 1.3);
            Assert.Equal((90_000 + 3_600) * year.InflationFactor, run.Years.Single(y => y.CalendarYear == 2040).Withdrawal, 6);
        }

        [Fact]
        public void AnEventDuringAYear_CountsItsDaysFromTheDate_AndNothingBeforeIt()
        {
            var timeline = RetirementTimeline.Build(Household(0, new SpendingEvent(new DateOnly(2036, 5, 1), -6_000, true)));

            Assert.All(timeline.Where(y => y.CalendarYear < 2036), y => Assert.Equal(0, y.EventSpending));
            // 2036 is a leap year: May 1 to December 31 is 245 of its 366 days
            Assert.Equal(-6_000 * 245 / 366.0, timeline.Single(y => y.CalendarYear == 2036).EventSpending, 9);
            Assert.Equal(-6_000, timeline.Single(y => y.CalendarYear == 2037).EventSpending, 9);
        }

        [Fact]
        public void InThePartialFirstAndLastYears_OnlyThePlansDaysCount()
        {
            // From before the plan starts (Medicare's first of the month may be) and from its last day
            var early = RetirementTimeline.Build(Household(0, new SpendingEvent(new DateOnly(2026, 6, 1), 1_200, true)));
            Assert.Equal(1_200 * early[0].Fraction, early[0].EventSpending, 9);
            Assert.Equal(1_200 * early[^1].Fraction, early[^1].EventSpending, 9);

            var late = RetirementTimeline.Build(Household(0, new SpendingEvent(new DateOnly(2061, 6, 30), 1_200, true)));
            Assert.Equal(1_200 / 365.0, late[^1].EventSpending, 9);
            Assert.All(late.SkipLast(1), y => Assert.Equal(0, y.EventSpending));
        }

        [Fact]
        public void SeveralEvents_AddUp_InAnyOrder()
        {
            SpendingEvent mortgage = new(new DateOnly(2036, 5, 1), -6_000, true), medicare = new(new DateOnly(2029, 4, 1), -11_616, false),
                travel = new(new DateOnly(2036, 5, 1), 3_600, false);
            var each = new[] { mortgage, medicare, travel }.Select(e => RetirementTimeline.Build(Household(0, e))).ToArray();
            var together = RetirementTimeline.Build(Household(0, travel, mortgage, medicare));

            for (int i = 0; i < together.Count; i++)
                Assert.Equal(each.Sum(t => t[i].EventSpending), together[i].EventSpending, 6);
        }

        [Fact]
        public void EventsThatTakeOffMoreThanTheSpending_LeaveItAtZero_AndNameTheFirstYear()
        {
            var parameters = Household(0, new SpendingEvent(new DateOnly(2040, 1, 1), -8_000 * 12, false));
            var run = Run(parameters);

            Assert.All(run.Years.Where(y => y.CalendarYear >= 2040), y => Assert.Equal(0, y.Withdrawal));
            Assert.True(run.Years.Single(y => y.CalendarYear == 2039).Withdrawal > 0);
            Assert.Equal(2040, MonteCarloEngine.Run(parameters, new Random(1)).SpendingBelowZeroYear);
            // Just all of it is $0, not below it
            Assert.Null(MonteCarloEngine.Run(Household(0, new SpendingEvent(new DateOnly(2040, 1, 1), -7_000 * 12, false)), new Random(1)).SpendingBelowZeroYear);
        }

        [Fact]
        public void WithoutEvents_EachYearSpendsWithdrawal_Exactly()
        {
            var parameters = Household();
            var timeline = RetirementTimeline.Build(parameters);
            var run = Run(parameters);

            Assert.All(timeline, y => Assert.Equal(0, y.EventSpending));
            for (int i = 0; i < run.Years.Count; i++) Assert.Equal(Base(parameters, timeline[i]), run.Years[i].Withdrawal);
            Assert.Null(MonteCarloEngine.Run(parameters, new Random(1)).SpendingBelowZeroYear);
        }

        [Fact]
        public void BridgeNeed_CountsTheEvents_BeforeTheGate()
        {
            // Starting at 50 in 2027: years before 59.5 are behind the gate
            var parameters = Household(0, new SpendingEvent(new DateOnly(2030, 3, 1), 24_000, false));
            parameters.Birthdate = new DateOnly(1977, 1, 1);
            parameters.RetirementDate = new DateOnly(2027, 1, 1);
            parameters.ConversionTaxFunding = ConversionTaxFunding.BridgeAware;
            var timeline = RetirementTimeline.Build(parameters);

            double expected = 0, events = 0;
            for (int i = 1; i < timeline.Count && !timeline[i].AgeEligible; i++)
            {
                expected += Base(parameters, timeline[i]) + timeline[i].EventSpending;
                events += timeline[i].EventSpending;
            }

            Assert.True(events > 0);
            Assert.Equal(expected, RunSimulator.BridgeNeed(parameters, timeline, timeline[0]), 6);
        }

        [Fact]
        public void TheMedicareEstimate_IsInWholeDollars_ForOnePersonAndTwo()
        {
            Assert.Equal(432, MedicareCosts.MonthlyEstimate(1));
            Assert.Equal(864, MedicareCosts.MonthlyEstimate(2));
        }

        // --- Survival moves the right way on the same markets ---

        private const int Paths = 200;

        private static (int Count, bool[] Each) Survivors(SimulationParameters parameters)
        {
            var timeline = RetirementTimeline.Build(parameters);
            var returns = RunSimulator.SeededReturns(parameters, timeline.Count, Paths);
            var strategy = WithdrawalStrategies.For(WithdrawalStrategy.TaxOptimized);
            var ceiling = ConversionTargets.CeilingFor(RothConversionTarget.None);
            var each = Enumerable.Range(0, Paths).Select(path => RunSimulator.Survives(parameters, timeline, strategy, returns[path], ceiling, out _)).ToArray();
            return (each.Count(s => s), each);
        }

        [Fact]
        public void ABillThatEnds_NeverFailsAPathThatSurvivedWithIt_AndANewOneNeverSavesOne()
        {
            static SimulationParameters Risky(params SpendingEvent[] events)
            {
                var parameters = Household(0.15, events);
                parameters.Withdrawal = 8_500 * 12;
                parameters.EnableRothConversions = false;
                return parameters;
            }
            var without = Survivors(Risky());
            var ends = Survivors(Risky(new SpendingEvent(new DateOnly(2036, 5, 1), -1_500 * 12, true)));
            var starts = Survivors(Risky(new SpendingEvent(new DateOnly(2036, 5, 1), 1_500 * 12, true)));

            Assert.InRange(without.Count, 1, Paths - 1);
            for (int path = 0; path < Paths; path++)
            {
                if (without.Each[path]) Assert.True(ends.Each[path], $"path {path} survived the bill but not its end");
                if (starts.Each[path]) Assert.True(without.Each[path], $"path {path} survived only with the new bill");
            }
            Assert.True(ends.Count > without.Count && without.Count > starts.Count, $"{ends.Count}, {without.Count}, {starts.Count}");
        }
    }
}
