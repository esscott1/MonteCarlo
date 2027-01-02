using MonteCarloSimulation.Core;
using Xunit;

namespace MonteCarloSimulation.Core.Tests
{
    // SimulationParameters.ReturnToWork (Play the game, #190): more stretches of the job's pay after it stopped. Empty,
    // nothing changes; a stretch pays, is taxed and contributes to Roth exactly as a job over the same dates.
    public class ReturnToWorkTests
    {
        private static SimulationParameters Plan(Employment? job, params WorkPeriod[] periods)
        {
            var parameters = LeanRunTests.Households()[9];   // the household with a job
            parameters.Iterations = 8;
            parameters.WithdrawalStrategy = WithdrawalStrategy.TaxOptimized;
            parameters.RothConversionTarget = RothConversionTarget.Bracket12;
            parameters.Employment = job;
            parameters.ReturnToWork = periods;
            return parameters;
        }

        private static readonly DateOnly Start = new(2027, 1, 1);

        [Fact]
        public void TheHouseholdHasAJob() => Assert.NotNull(LeanRunTests.Households()[9].Employment);

        [Fact]
        public void WithoutAStretch_EveryRunIsWhatItWas()
        {
            for (int i = 0; i < LeanRunTests.Households().Length; i++)
            {
                var plain = LeanRunTests.Households()[i];
                var withEmpty = LeanRunTests.Households()[i];
                plain.Iterations = withEmpty.Iterations = 8;
                withEmpty.ReturnToWork = new List<WorkPeriod>();

                var before = MonteCarloEngine.Run(plain, new Random(40 + i), new Random(7));
                var after = MonteCarloEngine.Run(withEmpty, new Random(40 + i), new Random(7));
                for (int r = 0; r < before.Result.Runs.Count; r++)
                {
                    Assert.Equal(before.Result.Runs[r].Years, after.Result.Runs[r].Years);
                    Assert.Equal(before.Result.Runs[r].LaterYears, after.Result.Runs[r].LaterYears);
                }
            }
        }

        [Fact]
        public void AStretch_PaysInItsYears_AsAJobOverTheSameDates()
        {
            var back = new WorkPeriod(new DateOnly(2031, 1, 1), new DateOnly(2033, 12, 31));
            var stopped = RetirementTimeline.Build(Plan(new Employment(9_000, Start, new DateOnly(2028, 12, 31)), back));
            var oneJob = RetirementTimeline.Build(Plan(new Employment(9_000, back.Start, back.End)));
            var first = RetirementTimeline.Build(Plan(new Employment(9_000, Start, new DateOnly(2028, 12, 31))));

            foreach (var year in stopped)
            {
                var same = year.CalendarYear >= 2031 ? oneJob[year.Index] : first[year.Index];
                Assert.Equal(same.WageMonths, year.WageMonths);
                Assert.Equal(same.WageIncome, year.WageIncome);
                Assert.Equal(same.PayrollTax, year.PayrollTax);
                Assert.Equal(same.RothContributionLimit, year.RothContributionLimit);
                Assert.Equal(same.RothPhaseOutLow, year.RothPhaseOutLow);
                Assert.Equal(same.RothPhaseOutHigh, year.RothPhaseOutHigh);
            }
            Assert.Equal(12, stopped.Single(y => y.CalendarYear == 2032).WageMonths);
            Assert.Equal(0, stopped.Single(y => y.CalendarYear == 2030).WageMonths);
            Assert.Equal(0, stopped.Single(y => y.CalendarYear == 2034).WageMonths);
        }

        [Fact]
        public void AJobStoppedAndTakenUpTheNextDay_RunsAsOneJob()
        {
            var whole = Plan(new Employment(9_000, Start, new DateOnly(2033, 12, 31)));
            var inTwo = Plan(new Employment(9_000, Start, new DateOnly(2029, 12, 31)),
                new WorkPeriod(new DateOnly(2030, 1, 1), new DateOnly(2033, 12, 31)));

            var before = MonteCarloEngine.Run(whole, new Random(11), new Random(7));
            var after = MonteCarloEngine.Run(inTwo, new Random(11), new Random(7));
            for (int r = 0; r < before.Result.Runs.Count; r++)
            {
                Assert.Equal(before.Result.Runs[r].Years, after.Result.Runs[r].Years);
                Assert.Equal(before.Result.Runs[r].LaterYears, after.Result.Runs[r].LaterYears);
            }
            Assert.Contains(after.Result.Runs[0].Years, y => y.CalendarYear == 2032 && y.WageIncome > 0);
        }

        [Fact]
        public void AStretch_IsPaidOnlyInsideThePlan_AndOnlyWithAJob()
        {
            var pastTheEnd = new WorkPeriod(new DateOnly(2060, 1, 1), new DateOnly(2090, 12, 31));
            var timeline = RetirementTimeline.Build(Plan(new Employment(9_000, Start, new DateOnly(2028, 12, 31)), pastTheEnd));
            Assert.Equal(12, timeline[^1].WageMonths);
            Assert.Equal(35, timeline.Count);

            var noJob = RetirementTimeline.Build(Plan(null, new WorkPeriod(new DateOnly(2031, 1, 1), new DateOnly(2033, 12, 31))));
            Assert.All(noJob, year => Assert.Equal(0, year.WageMonths));
        }
    }
}
