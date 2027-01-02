using MonteCarloSimulation.Core;
using Xunit;

namespace MonteCarloSimulation.Core.Tests
{
    // MonteCarloEngine.Replay (Play the game, #190) runs one market that was already drawn. Replaying a run's own market
    // for its own plan must give that run again, every figure of every year (FR-030). And with the plan changed only from
    // a later January 1 - what a decision made on the road does - every year before that date must stay as it was
    // (FR-029): the engine looks ahead nowhere.
    public class ReplayTests
    {
        public static TheoryData<int, WithdrawalStrategy, RothConversionTarget> Cases()
        {
            var data = new TheoryData<int, WithdrawalStrategy, RothConversionTarget>();
            for (int i = 0; i < LeanRunTests.Households().Length; i++)
                foreach (var order in new[] { WithdrawalStrategy.TaxOptimized, WithdrawalStrategy.ProRata })
                    foreach (var target in new[] { RothConversionTarget.None, RothConversionTarget.Bracket12, RothConversionTarget.Bracket22, RothConversionTarget.Bracket24 })
                        data.Add(i, order, target);
            return data;
        }

        private static SimulationParameters Household(int index, WithdrawalStrategy order, RothConversionTarget target)
        {
            var parameters = LeanRunTests.Households()[index];
            parameters.Iterations = 10;
            parameters.WithdrawalStrategy = order;
            parameters.RothConversionTarget = target;
            return parameters;
        }

        // The market a run saw: its years' returns, then its later years'
        internal static MarketPath PathOf(RunSummary run, WithdrawalStrategy order, RothConversionTarget target) =>
            new(order, target, run.Years.Concat(run.LaterYears)
                .Select(year => new MarketYear(year.RateOfReturn, year.StockReturn, year.BondReturn, year.CashReturn)).ToList());

        private static int lasting, failing;

        [Theory]
        [MemberData(nameof(Cases))]
        public void ReplayingARunsOwnMarket_GivesThatRunAgain(int index, WithdrawalStrategy order, RothConversionTarget target)
        {
            var parameters = Household(index, order, target);
            var output = MonteCarloEngine.Run(parameters, new Random(2026 + index), new Random(7));
            Assert.Equal(order, output.WithdrawalStrategy);
            Assert.Equal(target, output.RothConversionTarget);

            foreach (var run in output.Result.Runs)
            {
                var again = MonteCarloEngine.Replay(parameters, PathOf(run, order, target));
                Assert.Equal(run.FailureYear, again.FailureYear);
                Assert.Equal(run.Years, again.Years);
                Assert.Equal(run.LaterYears, again.LaterYears);
                Assert.Equal(run.ShortYears, again.ShortYears);
                Assert.Equal(run.EndingBalance, again.EndingBalance);
                if (run.Failed) Interlocked.Increment(ref failing); else Interlocked.Increment(ref lasting);
            }
        }

        [Fact]
        public void TheHouseholds_GiveRunsThatLastAndRunsThatFallShort()
        {
            int last = 0, fail = 0;
            for (int i = 0; i < LeanRunTests.Households().Length; i++)
            {
                var parameters = Household(i, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);
                foreach (var run in MonteCarloEngine.Run(parameters, new Random(2026 + i), new Random(7)).Result.Runs)
                    if (run.Failed) fail++; else last++;
            }
            Assert.True(last > 0 && fail > 0, $"{last} lasted, {fail} fell short");
        }

        [Fact]
        public void AReplay_RefusesAMarketOfAnotherLength_OrAnUnpickedPair()
        {
            var parameters = Household(0, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);
            var run = MonteCarloEngine.Run(parameters, new Random(1), new Random(7)).Result.Runs[0];
            var path = PathOf(run, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

            Assert.Throws<ArgumentException>(() => MonteCarloEngine.Replay(parameters, path with { Years = path.Years.Take(5).ToList() }));
            Assert.Throws<ArgumentException>(() => MonteCarloEngine.Replay(parameters, path with { WithdrawalStrategy = WithdrawalStrategy.Automatic }));
            Assert.Throws<ArgumentException>(() => MonteCarloEngine.Replay(parameters, path with { RothConversionTarget = RothConversionTarget.Automatic }));
        }

        // --- A plan changed from a later January 1 ---

        // Each kind of decision the game makes, as the change it is to the plan from January 1 of `year`. Null when the
        // household can't take it (no job to stop, a claim that has already started).
        public static readonly string[] Changes = ["spendLess", "spendMore", "stopWork", "backToWork", "claim", "annuityTaxDeferred", "annuityAfterTax"];

        private static SimulationParameters? Changed(SimulationParameters plan, string change, int year)
        {
            var from = new DateOnly(year, 1, 1);
            var planEnd = plan.RetirementDate.AddYears(plan.Years).AddDays(-1);
            switch (change)
            {
                case "spendLess":
                    plan.SpendingEvents = [.. plan.SpendingEvents, new SpendingEvent(from, -18_000, false)];
                    return plan;
                case "spendMore":
                    plan.SpendingEvents = [.. plan.SpendingEvents, new SpendingEvent(from, 12_000, false)];
                    return plan;
                case "stopWork":
                    if (plan.Employment is not { } job || job.End < from || job.Start >= from) return null;
                    plan.Employment = job with { End = from.AddDays(-1) };
                    return plan;
                case "backToWork":
                    if (plan.Employment is not { } old || old.End >= from) return null;
                    plan.ReturnToWork = [new WorkPeriod(from, planEnd)];
                    return plan;
                case "claim":
                    var birthday = plan.Birthdate.AddYears(year - plan.Birthdate.Year);
                    int age = year - plan.Birthdate.Year;
                    if (age < 62 || age > 70 || plan.SocialSecurityStartDate <= birthday) return null;
                    plan.SocialSecurityStartDate = birthday;
                    plan.SocialSecurityMonthlyAmount *= 0.8;
                    return plan;
                default:
                    bool taxDeferred = change == "annuityTaxDeferred";
                    plan.Annuities = [.. plan.Annuities, new Annuity
                    {
                        MonthlyPayment = 1_300,
                        FirstPayment = from,
                        Basis = taxDeferred ? 0 : 200_000,
                        Purchase = new PlannedPurchase(from, taxDeferred ? PurchaseSource.TaxDeferred : PurchaseSource.AfterTax, 200_000)
                    }];
                    return plan;
            }
        }

        public static TheoryData<int, string, int> ChangeCases()
        {
            var data = new TheoryData<int, string, int>();
            for (int i = 0; i < LeanRunTests.Households().Length; i++)
                foreach (var change in Changes)
                    foreach (int yearsIn in new[] { 2, 9, 12, 16 })
                        data.Add(i, change, yearsIn);
            return data;
        }

        // A year of the changed plan as the plan before it reports one: an annuity bought later adds a 0 to the lists
        // that hold a figure per annuity, and nothing else
        private static RunYearDetail WithAnnuities(RunYearDetail year, int count, bool before)
        {
            if (before)
                foreach (var each in new[] { year.AnnuityIncomeEach, year.AnnuityPaymentsEach, year.AnnuityPurchasedEach, year.AnnuityPurchaseShareEach })
                    Assert.All(each.Skip(count), amount => Assert.Equal(0, amount));
            return year with
            {
                AnnuityIncomeEach = First(year.AnnuityIncomeEach, count),
                AnnuityPaymentsEach = First(year.AnnuityPaymentsEach, count),
                AnnuityPurchasedEach = First(year.AnnuityPurchasedEach, count),
                AnnuityPurchaseShareEach = First(year.AnnuityPurchaseShareEach, count)
            };
        }

        private static AmountList First(IReadOnlyList<double> amounts, int count) => new(amounts.Take(count).ToArray());

        private static int changedLater;

        [Theory]
        [MemberData(nameof(ChangeCases))]
        public void APlanChangedFromALaterJanuary_LeavesEveryYearBeforeItAsItWas(int index, string change, int yearsIn)
        {
            var order = WithdrawalStrategy.TaxOptimized;
            var target = index % 2 == 0 ? RothConversionTarget.Bracket12 : RothConversionTarget.Bracket22;
            var plan = Household(index, order, target);
            int year = plan.RetirementDate.Year + yearsIn;
            if (Changed(Household(index, order, target), change, year) is not { } changed) return;
            int annuities = plan.Annuities.Count;

            var output = MonteCarloEngine.Run(plan, new Random(2026 + index), new Random(7));
            foreach (var run in output.Result.Runs)
            {
                var before = run.Years.Concat(run.LaterYears).ToList();
                var replay = MonteCarloEngine.Replay(changed, PathOf(run, order, target));
                var after = replay.Years.Concat(replay.LaterYears).ToList();

                Assert.Equal(before.Count, after.Count);
                bool differs = false;
                for (int y = 0; y < before.Count; y++)
                {
                    if (before[y].CalendarYear < year) Assert.Equal(before[y], WithAnnuities(after[y], annuities, before: true));
                    else differs |= before[y] != WithAnnuities(after[y], annuities, before: false);
                }
                // What came before a short year decides whether it is one
                Assert.Equal(
                    run.ShortYears.Where(s => before[s.Year].CalendarYear < year),
                    replay.ShortYears.Where(s => after[s.Year].CalendarYear < year));
                if (differs) Interlocked.Increment(ref changedLater);
            }
        }

        [Fact]
        public void TheChanges_DoChangeTheYearsAfter()
        {
            // Guards the test above against changes that change nothing: every kind alters some run from its year on
            foreach (var change in Changes)
            {
                bool any = false;
                foreach (int yearsIn in new[] { 2, 9, 12, 16 })
                for (int index = 0; index < LeanRunTests.Households().Length && !any; index++)
                {
                    var plan = Household(index, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);
                    int year = plan.RetirementDate.Year + yearsIn;
                    if (Changed(Household(index, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12), change, year) is not { } changed) continue;
                    var run = MonteCarloEngine.Run(plan, new Random(2026 + index), new Random(7)).Result.Runs[0];
                    var replay = MonteCarloEngine.Replay(changed, PathOf(run, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12));
                    any = run.Years.Concat(run.LaterYears).Last().Balance != replay.Years.Concat(replay.LaterYears).Last().Balance
                        || run.Years.Concat(run.LaterYears).Sum(y => y.WageIncome + y.SocialSecurityIncome + y.AnnuityIncome + y.Withdrawal)
                            != replay.Years.Concat(replay.LaterYears).Sum(y => y.WageIncome + y.SocialSecurityIncome + y.AnnuityIncome + y.Withdrawal);
                }
                Assert.True(any, $"{change} changed no run");
            }
        }
    }
}
