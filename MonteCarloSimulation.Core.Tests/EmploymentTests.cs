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

        // --- The engine's wage step ---

        private static IReadOnlyList<RunYearDetail> Run(SimulationParameters parameters) =>
            RunSimulator.Simulate(parameters, RetirementTimeline.Build(parameters), WithdrawalStrategies.For(parameters.WithdrawalStrategy),
                new Random(0)).Years;

        [Fact]
        public void AWorkingYearPaidMoreThanItSpends_DrawsNothing_AndSavesTheExactSurplusAsBasis()
        {
            var parameters = Household(new Employment(15_000, new DateOnly(2027, 1, 1), new DateOnly(2030, 12, 31)));
            parameters.WithdrawalStrategy = WithdrawalStrategy.ProRata;
            var first = Run(parameters)[0];
            // 2027 is 2.5% above today's dollars
            double wages = 15_000 * 1.025 * 12;

            Assert.Equal(wages, first.WageIncome, 6);
            Assert.Equal(12, first.WageMonths);
            var taxYear = RetirementTimeline.Build(parameters)[0].TaxYear;
            Assert.Equal(taxYear.OrdinaryTax(wages), first.WageTax, 6);
            Assert.Equal(PayrollTax.For(wages, 1.025, FilingStatus.Single), first.PayrollTax, 6);
            Assert.Equal(0, first.TaxableWithdrawal);
            Assert.Equal(0, first.BrokerageWithdrawal);
            Assert.Equal(0, first.RothWithdrawal);
            double surplus = wages - first.WageTax - first.PayrollTax - first.Withdrawal;
            Assert.Equal(surplus, first.IncomeSurplusToBrokerage, 6);
            // Brokerage grew 5% and took the surplus at basis
            Assert.Equal(400_000 * 1.05 + surplus, first.BrokerageBalance, 6);
            // MAGI counts the wages
            Assert.Equal(wages, first.Magi, 6);
        }

        [Fact]
        public void WorkingYears_ConvertLess_ThanTheSameYearsWithoutTheJob()
        {
            var withJob = Household(new Employment(6_000, new DateOnly(2027, 1, 1), new DateOnly(2030, 12, 31)));
            var without = Household(null);
            foreach (var p in new[] { withJob, without })
            {
                p.EnableRothConversions = true;
                p.RothConversionTarget = RothConversionTarget.Bracket12;
                p.WithdrawalStrategy = WithdrawalStrategy.TaxOptimized;
            }

            var a = Run(withJob);
            var b = Run(without);
            for (int i = 0; i < 4; i++)
                Assert.True(a[i].RothConversionAmount < b[i].RothConversionAmount,
                    $"{a[i].CalendarYear}: {a[i].RothConversionAmount} with the job, {b[i].RothConversionAmount} without");
        }

        [Fact]
        public void LifetimeTaxes_IncludePayrollTax()
        {
            var parameters = Household(new Employment(8_000, new DateOnly(2027, 1, 1), new DateOnly(2029, 6, 30)));
            var run = RunSimulator.Simulate(parameters, RetirementTimeline.Build(parameters), WithdrawalStrategies.For(WithdrawalStrategy.ProRata), new Random(0));

            Assert.True(run.Years.Sum(y => y.PayrollTax) > 0);
            Assert.Equal(run.Years.Sum(y => y.OrdinaryTaxAmount) + run.Years.Sum(y => y.CapitalGainsTaxAmount) + run.Years.Sum(y => y.PayrollTax),
                run.LifetimeTaxesPaid, 6);
        }

        [Fact]
        public void SocialSecurityWhileWorking_IsTaxedOnTopOfTheWages()
        {
            var parameters = Household(new Employment(10_000, new DateOnly(2027, 1, 1), new DateOnly(2040, 12, 31)));
            parameters.WithdrawalStrategy = WithdrawalStrategy.ProRata;
            var year = Run(parameters).Single(y => y.CalendarYear == 2038);
            var taxYear = RetirementTimeline.Build(parameters).Single(y => y.CalendarYear == 2038).TaxYear;

            double ssTaxable = TaxAssumptions.SsTaxableFraction * year.SocialSecurityIncome;
            Assert.Equal(taxYear.OrdinaryTax(year.WageIncome), year.WageTax, 6);
            Assert.Equal(taxYear.IncrementalOrdinaryTax(year.WageIncome, ssTaxable), year.SocialSecurityTax, 6);
        }
    }
}
