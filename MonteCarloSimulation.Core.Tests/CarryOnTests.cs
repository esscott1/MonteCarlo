using MonteCarloSimulation.Core;
using Xunit;

namespace MonteCarloSimulation.Core.Tests
{
    // The Scenario runner's runs carry on past their first short year to the end of the plan (issue #187). Whether and
    // when a run falls short, and every year before that, are exactly what they are without carrying on; the years after
    // go in RunSummary.LaterYears, so every figure summed from Years is calculated as before.
    public class CarryOnTests
    {
        private static SimulationParameters Household(int index)
        {
            var parameters = LeanRunTests.Households()[index];
            parameters.Iterations = 40;
            return parameters;
        }

        public static TheoryData<int> HouseholdIndexes()
        {
            var data = new TheoryData<int>();
            for (int i = 0; i < LeanRunTests.Households().Length; i++) data.Add(i);
            return data;
        }

        [Theory]
        [MemberData(nameof(HouseholdIndexes))]
        public void CarryingOn_ChangesNoRun_UpToItsFirstShortYear(int index)
        {
            var plain = MonteCarloEngine.Run(Household(index), new Random(2026 + index));
            var carried = MonteCarloEngine.Run(Household(index), new Random(2026 + index), new Random(7));

            Assert.Equal(plain.WithdrawalStrategy, carried.WithdrawalStrategy);
            Assert.Equal(plain.RothConversionTarget, carried.RothConversionTarget);
            Assert.Equal(plain.Result.Runs.Count, carried.Result.Runs.Count);
            for (int i = 0; i < plain.Result.Runs.Count; i++)
            {
                var before = plain.Result.Runs[i];
                var after = carried.Result.Runs[i];
                Assert.Equal(before.FailureYear, after.FailureYear);
                Assert.Equal(before.Years.Count, after.Years.Count);
                Assert.Empty(before.LaterYears);
                Assert.Empty(before.ShortYears);

                int same = before.Failed ? before.Years.Count - 1 : before.Years.Count;
                for (int y = 0; y < same; y++)
                    Assert.Equal(before.Years[y], after.Years[y]);

                if (!before.Failed)
                {
                    Assert.Empty(after.LaterYears);
                    Assert.Empty(after.ShortYears);
                    continue;
                }

                // The first short year is the same year of the same market. Its own figures are the same too unless it
                // used to convert or harvest (a short year no longer does), or ended below $0 (now floored)
                var was = before.Years[^1];
                var now = after.Years[^1];
                Assert.Equal(was.CalendarYear, now.CalendarYear);
                Assert.Equal(was.RateOfReturn, now.RateOfReturn);
                Assert.Equal(was.Withdrawal, now.Withdrawal);
                bool untouched = was.RothConversionAmount == 0 && was.HarvestedGains == 0
                    && was.TaxableBalance >= 0 && was.BrokerageBalance >= 0 && was.RothBalance >= 0;
                if (untouched) Assert.Equal(was, now);
            }
        }

        [Theory]
        [MemberData(nameof(HouseholdIndexes))]
        public void ARunThatFellShort_GoesOnToThePlansLastYear(int index)
        {
            var parameters = Household(index);
            int planYears = RetirementTimeline.Build(parameters).Count;
            var output = MonteCarloEngine.Run(parameters, new Random(2026 + index), new Random(7));

            foreach (var run in output.Result.Runs.Where(r => r.Failed))
            {
                Assert.Equal(planYears, run.Years.Count + run.LaterYears.Count);
                Assert.Equal(run.FailureYear, run.ShortYears[0].Year);
                Assert.Equal(run.ShortYears.Select(s => s.Year).OrderBy(y => y), run.ShortYears.Select(s => s.Year));
                Assert.Equal(run.ShortYears.Select(s => s.Year).Distinct().Count(), run.ShortYears.Count);
                for (int i = 0; i < run.LaterYears.Count; i++)
                    Assert.Equal(run.FailureYear!.Value + 1 + i, run.LaterYears[i].Year);
                Assert.All(run.ShortYears, s => Assert.InRange(s.Year, run.FailureYear!.Value, planYears - 1));
            }
        }

        // What the year used: its withdrawals and income less its taxes, less what went to the surcharge, savings and Roth
        private static double Spent(RunYearDetail y) =>
            y.WageIncome + y.SocialSecurityIncome + y.AnnuityIncome + y.TaxableWithdrawal + y.BrokerageWithdrawal
            + y.RothWithdrawal + y.RothConversionTaxWithheld
            - y.OrdinaryTaxAmount - y.CapitalGainsTaxAmount - y.PayrollTax
            - y.IrmaaSurcharge - y.IncomeSurplusToBrokerage - y.RmdSurplusToBrokerage - y.RothContribution;

        [Theory]
        [MemberData(nameof(HouseholdIndexes))]
        public void LaterYears_SpendNoMoreThanThePlan_AndLeaveNoBalanceBelowZero(int index)
        {
            var output = MonteCarloEngine.Run(Household(index), new Random(2026 + index), new Random(7));
            int later = 0, recovered = 0;

            foreach (var run in output.Result.Runs.Where(r => r.Failed))
            {
                var shortYears = run.ShortYears.ToDictionary(s => s.Year, s => s.Spent);
                foreach (var y in run.Years.TakeLast(1).Concat(run.LaterYears))
                {
                    later++;
                    Assert.True(y.TaxableBalance >= 0 && y.BrokerageBalance >= 0 && y.RothBalance >= 0, $"a balance below 0 in {y.CalendarYear}");
                    if (shortYears.TryGetValue(y.Year, out double spent))
                    {
                        // What the run says the year spent is what its row adds up to, and no more than the plan
                        Assert.InRange(spent, 0, y.Withdrawal + 0.01);
                        // (a year short only of an annuity purchase's tax spent its plan: that tax isn't a withdrawal)
                        if (y.AnnuityPurchaseTax == 0) Assert.Equal(Spent(y), spent, 2);
                        Assert.Equal(0, y.RothConversionAmount);
                        Assert.Equal(0, y.HarvestedGains);
                        Assert.Equal(0, y.RothContribution);
                    }
                    else
                    {
                        // A year that meets its plan again is a year like any other
                        recovered++;
                        Assert.Equal(y.Withdrawal, Spent(y), 2);
                    }
                }
            }
            if (output.Result.Runs.Any(r => r.Failed)) Assert.True(later > 0);
            _ = recovered;
        }

        [Theory]
        [InlineData(WithdrawalStrategy.TaxOptimized)]
        [InlineData(WithdrawalStrategy.ProRata)]
        public void AShortYear_ConvertsAndHarvestsNothing_AndSpendsAllItCanReach(WithdrawalStrategy order)
        {
            // No purchases, so a year is short only because its plan is
            foreach (int index in new[] { 0, 1, 2 })
            {
                var parameters = Household(index);
                parameters.WithdrawalStrategy = order;
                parameters.Withdrawal *= 1.5;
                var output = MonteCarloEngine.Run(parameters, new Random(11 + index), new Random(3));
                int shortYears = 0;

                foreach (var run in output.Result.Runs.Where(r => r.Failed))
                {
                    var all = run.Years.Concat(run.LaterYears).ToList();
                    foreach (var (year, _) in run.ShortYears)
                    {
                        var y = all[year];
                        shortYears++;
                        Assert.Equal(0, y.RothConversionAmount);
                        Assert.Equal(0, y.HarvestedGains);
                        Assert.Equal(0, y.RothContribution);
                        // Everything the year could reach is gone: Brokerage holds only what arrived at the year's end,
                        // and once the gate is open so do the other two
                        double brokerage = y.BrokerageBalance - y.MoneyArrivedAfterTax;
                        double taxable = y.TaxableBalance - y.MoneyArrivedTaxDeferred;
                        if (order == WithdrawalStrategy.TaxOptimized)
                        {
                            Assert.InRange(brokerage, -0.01, 1);
                            if (y.AgeEligible)
                            {
                                Assert.InRange(taxable, -0.01, 1);
                                Assert.InRange(y.RothBalance, -0.01, 1);
                            }
                        }
                        // (Pro-rata takes each account's share, so it can leave part of another account for the next year)
                    }
                }
                Assert.True(shortYears > 20, $"household {index}: only {shortYears} short years");
            }
        }

        private static SimulationParameters Steady(DateOnly birthdate, double withdrawal) => new()
        {
            Years = 30, Iterations = 1, Withdrawal = withdrawal,
            Birthdate = birthdate, RetirementDate = new DateOnly(2027, 1, 1),
            InitialTaxableBalance = 300_000, InitialRothBasis = 0, InitialRothUnrealizedGain = 0,
            InitialBrokerageBasis = 50_000, InitialBrokerageUnrealizedGain = 0,
            Mean = 0.03, StdDev = 0,
            SocialSecurityStartDate = birthdate.AddYears(67), SocialSecurityMonthlyAmount = 2_500,
            AnnualStandardDeduction = 16_000, EnableRothConversions = true,
            WithdrawalStrategy = WithdrawalStrategy.TaxOptimized, RothConversionTarget = RothConversionTarget.Bracket12,
            ScenarioDescription = "carry on"
        };

        private static RunSummary OneRun(SimulationParameters parameters) =>
            MonteCarloEngine.Run(parameters, new Random(1), new Random(2)).Result.Runs[0];

        [Fact]
        public void ThePortfolioEmpty_SocialSecurityCarriesOn()
        {
            // 67 at the start, spending far more than the money allows
            var run = OneRun(Steady(new DateOnly(1960, 1, 1), 90_000));

            Assert.True(run.Failed);
            Assert.NotEmpty(run.LaterYears);
            Assert.Equal(30, run.Years.Count + run.LaterYears.Count);
            // Every year from the first short one is short, lives on the benefit alone and holds nothing
            Assert.Equal(Enumerable.Range(run.FailureYear!.Value, 30 - run.FailureYear.Value), run.ShortYears.Select(s => s.Year));
            foreach (var y in run.LaterYears)
            {
                Assert.True(y.SocialSecurityIncome > 0);
                Assert.Equal(0, y.Balance, 2);
                Assert.Equal(0, y.TaxableWithdrawal + y.BrokerageWithdrawal + y.RothWithdrawal, 2);
                Assert.Equal(y.SocialSecurityIncome - y.OrdinaryTaxAmount, Spent(y), 2);
                Assert.True(Spent(y) < y.Withdrawal);
            }
        }

        [Fact]
        public void MoneyLockedBefore59AndAHalf_FallsShort_ThenRecovers()
        {
            // 55 at the start with little outside Tax Deferred
            var parameters = Steady(new DateOnly(1972, 1, 1), 60_000);
            parameters.InitialTaxableBalance = 2_500_000;
            var run = OneRun(parameters);
            var all = run.Years.Concat(run.LaterYears).ToList();

            Assert.True(run.Failed);
            Assert.NotEmpty(run.ShortYears);
            // Short only while the gate is closed, and the locked money is still there, unconverted
            foreach (var (year, _) in run.ShortYears)
            {
                Assert.False(all[year].AgeEligible);
                Assert.Equal(0, all[year].RothConversionAmount);
                Assert.True(all[year].TaxableBalance > 2_500_000);
            }
            var open = all.Where(y => y.AgeEligible).ToList();
            Assert.NotEmpty(open);
            Assert.All(open, y => Assert.Equal(y.Withdrawal, Spent(y), 2));
            // A year that meets its plan converts again
            Assert.Contains(open, y => y.RothConversionAmount > 0);
            Assert.Equal(30, all.Count);
        }

        [Fact]
        public void MoneyArrivingAfterThePortfolioIsEmpty_IsSpentInTheYearsAfterIt()
        {
            var parameters = Steady(new DateOnly(1960, 1, 1), 90_000);
            parameters.MoneyArrivals = [new MoneyArrival(400_000, 12)];
            var run = OneRun(parameters);
            var all = run.Years.Concat(run.LaterYears).ToList();

            Assert.True(run.FailureYear < 12);
            Assert.Contains(12, run.ShortYears.Select(s => s.Year));
            Assert.Equal(400_000, all[12].MoneyArrivedAfterTax);
            Assert.DoesNotContain(13, run.ShortYears.Select(s => s.Year));
            Assert.Equal(all[13].Withdrawal, Spent(all[13]), 2);
            Assert.True(all[13].BrokerageWithdrawal > 0);
        }

        [Fact]
        public void AJobStillPaying_IsSpentInAShortYear()
        {
            var parameters = Steady(new DateOnly(1972, 1, 1), 150_000);
            parameters.InitialTaxableBalance = 1_000_000;
            parameters.Employment = new Employment(4_000, new DateOnly(2027, 1, 1), new DateOnly(2031, 12, 31));
            var run = OneRun(parameters);
            var all = run.Years.Concat(run.LaterYears).ToList();

            Assert.True(run.FailureYear <= 3);
            var shortWorking = all.Where(y => run.ShortYears.Any(s => s.Year == y.Year) && y.WageIncome > 0).ToList();
            Assert.NotEmpty(shortWorking);
            Assert.All(shortWorking, y =>
            {
                Assert.True(Spent(y) > 0 && Spent(y) < y.Withdrawal);
                Assert.Equal(0, y.RothContribution);
                Assert.Equal(0, y.IncomeSurplusToBrokerage);
            });
        }

        [Fact]
        public void LaterYears_TakeRequiredDistributions_AndPayMedicareSurcharges()
        {
            // Born 1955: RMDs from 73 (2028). Locked money isn't the cause here: a big rollover arrives after the shortfall
            var parameters = Steady(new DateOnly(1955, 1, 1), 250_000);
            parameters.MoneyArrivals = [new MoneyArrival(6_000_000, 6, MoneyKind.TaxDeferred)];
            var run = OneRun(parameters);

            Assert.True(run.FailureYear < 6);
            var after = run.LaterYears.Where(y => y.Year > 6).ToList();
            Assert.Contains(after, y => y.RequiredMinimumDistribution > 0);
            Assert.Contains(after, y => y.IrmaaSurcharge > 0);
        }

        [Fact]
        public void TheLaterYearsReturns_AreDrawnApart_FromTheRunsOwn()
        {
            var parameters = Household(2);
            var one = MonteCarloEngine.Run(parameters, new Random(5), new Random(100));
            var other = MonteCarloEngine.Run(Household(2), new Random(5), new Random(200));

            bool laterDiffer = false;
            for (int i = 0; i < one.Result.Runs.Count; i++)
            {
                var a = one.Result.Runs[i];
                var b = other.Result.Runs[i];
                Assert.Equal(a.FailureYear, b.FailureYear);
                Assert.Equal(a.Years, b.Years);
                if (a.LaterYears.Count > 0 && a.LaterYears[0].RateOfReturn != b.LaterYears[0].RateOfReturn) laterDiffer = true;
                // The later years carry their class returns too
                Assert.All(a.LaterYears, y => Assert.NotNull(y.StockReturn));
            }
            Assert.True(laterDiffer);
            Assert.Equal(one.BalanceBands, other.BalanceBands);
            Assert.Equal(one.AllRates, other.AllRates);
        }

        [Fact]
        public void TheSummaryFigures_ReadTheYearsUpToTheFirstShortYear()
        {
            var run = OneRun(Steady(new DateOnly(1960, 1, 1), 90_000));

            Assert.Equal(run.Years[^1].Balance, run.EndingBalance);
            Assert.Equal(run.Years.Sum(y => y.OrdinaryTaxAmount) + run.Years.Sum(y => y.CapitalGainsTaxAmount) + run.Years.Sum(y => y.PayrollTax), run.LifetimeTaxesPaid);
            Assert.Equal(run.Years.Average(y => y.RateOfReturn), run.AverageAnnualReturn);
            Assert.Equal(run.FailureYear, run.Years[^1].Year);
        }

        [Fact]
        public void WithoutBeingAsked_TheEngineStopsAtTheFirstShortYear()
        {
            var parameters = Steady(new DateOnly(1960, 1, 1), 90_000);
            var run = MonteCarloEngine.Run(parameters, carryOn: false).Result.Runs[0];
            Assert.True(run.Failed);
            Assert.Empty(run.LaterYears);
            Assert.Empty(run.ShortYears);

            var carried = MonteCarloEngine.Run(parameters, carryOn: true).Result.Runs[0];
            Assert.Equal(run.FailureYear, carried.FailureYear);
            Assert.NotEmpty(carried.LaterYears);
        }

        [Fact]
        public void EachAnnuitysPayments_AreCounted()
        {
            var parameters = Steady(new DateOnly(1960, 1, 1), 40_000);
            parameters.Annuities =
            [
                new Annuity
                {
                    MonthlyPayment = 1_000, FirstPayment = new DateOnly(2027, 1, 1), Basis = 0,
                    Purchase = new PlannedPurchase(new DateOnly(2027, 1, 1), PurchaseSource.TaxDeferred, 100_000)
                },
                new Annuity
                {
                    MonthlyPayment = 500, FirstPayment = new DateOnly(2028, 10, 1), Basis = 0,
                    Purchase = new PlannedPurchase(new DateOnly(2028, 1, 1), PurchaseSource.TaxDeferred, 60_000)
                }
            ];
            var run = OneRun(parameters);

            Assert.Equal([12, 0], run.Years[0].AnnuityPaymentsEach);
            Assert.Equal([12, 3], run.Years[1].AnnuityPaymentsEach);
            Assert.Equal([12, 12], run.Years[2].AnnuityPaymentsEach);
            Assert.Equal(1_000, run.Years[1].AnnuityIncomeEach[0] / run.Years[1].AnnuityPaymentsEach[0], 6);
            Assert.Equal(500, run.Years[1].AnnuityIncomeEach[1] / run.Years[1].AnnuityPaymentsEach[1], 6);

            // Without annuities the list is empty
            Assert.Empty(OneRun(Steady(new DateOnly(1960, 1, 1), 40_000)).Years[0].AnnuityPaymentsEach);
        }
    }
}
