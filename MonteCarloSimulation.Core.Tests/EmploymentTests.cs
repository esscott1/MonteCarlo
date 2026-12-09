namespace MonteCarloSimulation.Core.Tests
{
    // A W-2 job (Employment): the timeline's paychecks and pay, and the engine's wage step. Markets here grow exactly 5% a
    // year (StdDev 0), so the figures can be worked out by hand.
    public class EmploymentTests
    {
        private static SimulationParameters Household(Employment? job, DateOnly? retirement = null, int years = 20) => new()
        {
            Years = years, Iterations = 1, Withdrawal = 60_000,
            Birthdate = new DateOnly(1970, 5, 10), RetirementDate = retirement ?? new DateOnly(2027, 1, 1),
            Mean = 0.05, StdDev = 0,
            InitialTaxableBalance = 600_000, InitialBrokerageBasis = 300_000, InitialBrokerageUnrealizedGain = 100_000,
            InitialRothBasis = 100_000, InitialRothUnrealizedGain = 50_000,
            SocialSecurityStartDate = new DateOnly(2037, 5, 10), SocialSecurityMonthlyAmount = 2_800,
            AnnualStandardDeduction = 16_000,
            Employment = job,
            ScenarioDescription = "employment"
        };

        private static RetirementYear Year(IReadOnlyList<RetirementYear> years, int calendarYear) => years.Single(y => y.CalendarYear == calendarYear);

        [Fact]
        public void FourYearsFromThePlanStart_TwelvePaychecksAYear_ThenNone()
        {
            var years = RetirementTimeline.Build(Household(new Employment(10_000, new DateOnly(2027, 1, 1), new DateOnly(2030, 12, 31))));

            for (int y = 2027; y <= 2030; y++) Assert.Equal(12, Year(years, y).WageMonths);
            Assert.All(years.Where(y => y.CalendarYear > 2030), y =>
            {
                Assert.Equal(0, y.WageMonths);
                Assert.Equal(0, y.WageIncome);
                Assert.Equal(0, y.PayrollTax);
            });
        }

        [Fact]
        public void AStartBeforeThePlan_CountsOnlyPaychecksInsideIt()
        {
            var years = RetirementTimeline.Build(Household(new Employment(10_000, new DateOnly(2015, 3, 15), new DateOnly(2028, 6, 30))));

            Assert.Equal(12, Year(years, 2027).WageMonths);
            // Jan 15 .. Jun 15
            Assert.Equal(6, Year(years, 2028).WageMonths);
            Assert.Equal(0, Year(years, 2029).WageMonths);
        }

        [Fact]
        public void APaycheckOnTheLastDayWorked_Counts()
        {
            var onPayday = RetirementTimeline.Build(Household(new Employment(10_000, new DateOnly(2027, 1, 15), new DateOnly(2027, 7, 15))));
            var dayBefore = RetirementTimeline.Build(Household(new Employment(10_000, new DateOnly(2027, 1, 15), new DateOnly(2027, 7, 14))));

            Assert.Equal(7, Year(onPayday, 2027).WageMonths);
            Assert.Equal(6, Year(dayBefore, 2027).WageMonths);
        }

        [Fact]
        public void APlanStartingMidYear_PaysOnlyFromItsStart()
        {
            var years = RetirementTimeline.Build(Household(
                new Employment(10_000, new DateOnly(2020, 1, 1), new DateOnly(2040, 1, 1)), retirement: new DateOnly(2027, 7, 1)));

            Assert.Equal(6, Year(years, 2027).WageMonths);
        }

        [Fact]
        public void AJobEndingAfterThePlan_PaysToThePlansEnd()
        {
            var years = RetirementTimeline.Build(Household(
                new Employment(10_000, new DateOnly(2027, 1, 1), new DateOnly(2060, 1, 1)), years: 5));

            Assert.Equal(60, years.Sum(y => y.WageMonths));
        }

        [Fact]
        public void AStartOnThe31st_PaysOnTheLastDayOfShorterMonths()
        {
            var years = RetirementTimeline.Build(Household(new Employment(10_000, new DateOnly(2027, 1, 31), new DateOnly(2027, 12, 31))));

            Assert.Equal(12, Year(years, 2027).WageMonths);
        }

        [Fact]
        public void WageIncome_IsTodaysPayInflated_AndPayrollTaxFollows()
        {
            var parameters = Household(new Employment(10_000, new DateOnly(2027, 1, 1), new DateOnly(2032, 12, 31)));
            parameters.FilingStatus = FilingStatus.MarriedJoint;

            foreach (var year in RetirementTimeline.Build(parameters).Where(y => y.CalendarYear <= 2032))
            {
                Assert.Equal(10_000 * year.InflationFactor * 12, year.WageIncome, 6);
                Assert.Equal(PayrollTax.For(year.WageIncome, year.InflationFactor, FilingStatus.MarriedJoint), year.PayrollTax, 9);
            }
        }
    }
}
