using System.Collections.Concurrent;
using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer.Tests
{
    // The stop-work solver (StopWorkSolver) against the thing it must never disagree with: Optimize, run here for every number
    // of years of work by hand.
    //
    // Two sets. The full comparisons use 167 markets, the count the site always uses, and take minutes, so they are marked
    // slow and run every night. Each names the fast test, on FastPaths markets, that checks the same behaviour on every pull
    // request and deploy.
    public class StopWorkSolverTests
    {
        private static readonly AssetMix Mix = new()
        {
            StockWeight = 0.6, BondWeight = 0.3, CashWeight = 0.1,
            StockMean = 0.08, StockStdDev = 0.19,
            BondMean = 0.045, BondStdDev = 0.04,
            CashMean = 0.035, CashStdDev = 0.01,
            StockBondCorrelation = 0.1
        };

        // The Scenario runner's default household with a job from the plan start, on a horizon short enough to run every
        // number of years through Optimize
        private static SimulationParameters Household(int years = 12, double monthlyGross = 10_000) => new()
        {
            Years = years,
            Withdrawal = 96_000,
            Birthdate = new DateOnly(1969, 7, 7),
            RetirementDate = new DateOnly(2027, 1, 1),
            InitialTaxableBalance = 1_000_000,
            InitialRothBasis = 15_000,
            InitialRothUnrealizedGain = 5_000,
            InitialBrokerageBasis = 100_000,
            InitialBrokerageUnrealizedGain = 300_000,
            MoneyArrivals = [new MoneyArrival(1_000_000, 10)],
            AnnualStandardDeduction = 16_000,
            EnableRothConversions = true,
            Mean = Mix.ExpectedReturn,
            StdDev = Mix.StdDev,
            AssetMix = Mix,
            Employment = monthlyGross > 0 ? new Employment(monthlyGross, new DateOnly(2027, 1, 1), new DateOnly(2030, 12, 31)) : null,
            ScenarioDescription = "stop-work test"
        };

        private static readonly AnnuityPurchaseOptions Purchases =
            new(612, "2026-10-01", ConsiderCola: true, ConsiderAfterTax: true, ArrivalRates: [735]);

        // The site's count, and the fast tests'
        private const int SitePaths = 167, FastPaths = 40;

        private static OptimizationInputs Inputs(SimulationParameters template, AnnuityPurchaseOptions? purchase, int paths = SitePaths) => new()
        {
            Template = template,
            SocialSecurity = SocialSecurityCurve.FromClaim(template.Birthdate, new DateOnly(2031, 7, 7), 2_750),
            Paths = paths,
            Purchase = purchase
        };

        private static OptimizationInputs With(OptimizationInputs inputs, SimulationParameters? template = null, SurvivalRange? survival = null, double? aimAt = null) => new()
        {
            Template = template ?? inputs.Template,
            SocialSecurity = inputs.SocialSecurity,
            Paths = inputs.Paths,
            Purchase = inputs.Purchase,
            Survival = survival ?? inputs.Survival,
            AimAt = aimAt
        };

        // --- The seams in Optimize ---

        // What Optimize found for the 40-year household before the solver was added
        private static readonly double[] SpendByAgeBefore =
        [
            126513.01957114885, 127200.42490790822, 127639.87336714882, 128417.27454464982, 128527.06440865432,
            125879.4414870244, 122757.86839778986, 120549.99536548117, 118911.19625247568
        ];

        [Fact]
        public void AimAt_TheDefaultMidpoint_IsTheSameAsLeavingItOut()
        {
            var inputs = Inputs(Household(years: 40), Purchases, FastPaths);

            Assert.Equal(Json(SpendingOptimizer.Optimize(inputs).Optimum), Json(SpendingOptimizer.Optimize(With(inputs, aimAt: 0.825)).Optimum));
        }

        // Fast: AimAt_TheDefaultMidpoint_IsTheSameAsLeavingItOut
        [Theory]
        [Trait("Category", "Slow")]
        [InlineData(null)]
        [InlineData(0.825)]
        public void AimAt_LeftOutOrAtTheDefaultMidpoint_ChangesNoResult(double? aimAt)
        {
            var optimum = SpendingOptimizer.Optimize(With(Inputs(Household(years: 40), Purchases), aimAt: aimAt)).Optimum;

            Assert.Equal(SpendByAgeBefore, optimum.ClaimingAges.Select(a => a.SpendAtMidpoint));
            Assert.Equal([(1_000_000, 0, null), (1_000_000, 0.02, 0)],
                optimum.Purchases.Select(p => (p.Amount, p.AnnualIncrease, p.ArrivalIndex)));
            Assert.Equal(66, optimum.Recommended.Age);
        }

        [Fact]
        public void AimAt_ReadsTheSpendARangeWithThatMidpointWould()
        {
            var inputs = Inputs(Household(), Purchases, FastPaths);

            var aimed = SpendingOptimizer.Optimize(With(inputs, aimAt: 0.90)).Optimum;
            var range = SpendingOptimizer.Optimize(With(inputs, survival: new SurvivalRange(85, 95))).Optimum;

            Assert.Equal(range.ClaimingAges.Select(a => a.SpendAtMidpoint), aimed.ClaimingAges.Select(a => a.SpendAtMidpoint));
        }

        [Fact]
        public void OptimizePlan_IsOptimizesPlan_WithTheTemplateHoldingItsPurchases()
        {
            var inputs = Inputs(Household(), Purchases, FastPaths);

            var plan = SpendingOptimizer.OptimizePlan(inputs, CancellationToken.None);

            Assert.Equal(Json(SpendingOptimizer.Optimize(inputs).Optimum), Json(plan.Optimum));
            Assert.NotEmpty(plan.Optimum.Purchases);
            Assert.Equal(plan.Optimum.Purchases.Select(p => p.Amount), plan.Template.Annuities.Select(a => a.Purchase.Price));
        }

        private static string Json<T>(T value) => System.Text.Json.JsonSerializer.Serialize(value);

        // --- The answer, against every number of years run through Optimize ---

        // The household with its job ending after n years of work, as the solver's answer describes it
        private static SimulationParameters WorkingFor(SimulationParameters household, int n)
        {
            var template = ParametersCopy.Of(household);
            var last = household.RetirementDate.AddYears(n).AddDays(-1);
            template.Employment = n > 0 && household.Employment is { } job && job.Start <= last ? job with { End = last } : null;
            return template;
        }

        // What Optimize allowed for each question asked of it, so tests that need the same figure run it once. The key is
        // everything the answer depends on (the Social Security curve is always Inputs' own), and Optimize is repeatable.
        private static readonly ConcurrentDictionary<string, Lazy<double>> AllowedSoFar = new();

        // The monthly spend Optimize allows with n years of work, as the runner's page rounds it
        private static double Allowed(OptimizationInputs inputs, int n, double target = 82.5)
        {
            var template = WorkingFor(inputs.Template, n);
            return AllowedSoFar.GetOrAdd(Json(new { template, inputs.Purchase, inputs.Paths, target }), _ => new(() =>
            {
                var optimum = SpendingOptimizer.Optimize(With(inputs, template, aimAt: target == 82.5 ? null : target / 100)).Optimum;
                return Math.Floor(optimum.Recommended.SpendAtMidpoint / 12 + 0.5);
            })).Value;
        }

        // The same for every number of years, or from 0 to the last one asked for
        private static double[] AllowedByYears(OptimizationInputs inputs, double target = 82.5, int? last = null) =>
            Enumerable.Range(0, (last ?? inputs.Template.Years) + 1).Select(n => Allowed(inputs, n, target)).ToArray();

        // Spends on both sides of the boundaries between years: what each of these numbers of years just allows, and a
        // dollar more
        private static IEnumerable<double> Boundaries(double[] allowed, params int[] years) =>
            (years.Length == 0 ? Enumerable.Range(0, allowed.Length) : years).SelectMany(n => new[] { allowed[n], allowed[n] + 1 }).Distinct().Order();

        private static void AssertAgrees(OptimizationInputs inputs, double[] allowed, IEnumerable<double> spends, double target = 82.5)
        {
            var wrong = new List<string>();
            foreach (double spend in spends)
            {
                int expected = Array.FindIndex(allowed, a => a >= spend);
                var answer = StopWorkSolver.Solve(new StopWorkQuestion(inputs, spend, target));
                if ((answer.WorkYears ?? -1) != expected) wrong.Add($"{spend}: {answer.WorkYears?.ToString() ?? "none"}, Optimize {expected}");
                Assert.Equal(expected switch { < 0 => StopWorkOutcome.NotReachable, 0 => StopWorkOutcome.StopNow, _ => StopWorkOutcome.Years }, answer.Outcome);
                if (expected >= 0) Assert.True(answer.Survival >= target / 100, $"{spend}: survival {answer.Survival}");
            }
            Assert.True(wrong.Count == 0, string.Join("; ", wrong) + " | allowed " + string.Join(",", allowed));
        }

        // The fast check: a spend only this many years of work allow needs exactly that many, so an answer a year off either way
        // fails. It asks at one boundary, because on this few markets the solver can call a spend out of reach that
        // Optimize just allows (Optimize reads the spend off each market's break-even, and a market can keep a higher spend yet
        // fail a lower one); at 167 markets the slow tests compare every boundary they name.
        private static void AssertAgreesAtOneBoundary(OptimizationInputs inputs, int years = 3, double target = 82.5)
        {
            var allowed = AllowedByYears(inputs, target, last: years);

            Assert.Equal(years, Array.FindIndex(allowed, a => a >= allowed[years]));
            AssertAgrees(inputs, allowed, [allowed[years]], target);
        }

        [Theory]
        [InlineData("main")]
        [MemberData(nameof(Variants))]
        public void Solve_IsTheFewestYearsOptimizeAllows_AtOneBoundary(string name) =>
            // The younger household's first three years of work allow no more than none
            AssertAgreesAtOneBoundary(Variant(name, FastPaths), years: name == "too young to buy" ? 4 : 3);

        [Theory]
        [InlineData(50)]
        [InlineData(90)]
        [InlineData(99)]
        public void Solve_AtAnotherTarget_IsTheFewestYearsOptimizeAllows_AtOneBoundary(double target) =>
            AssertAgreesAtOneBoundary(Variant("main", FastPaths), target: target);

        // Fast: Solve_IsTheFewestYearsOptimizeAllows_AtOneBoundary
        [Fact]
        [Trait("Category", "Slow")]
        public void Solve_IsTheFewestYearsOptimizeAllows_OnBothSidesOfEachBoundary()
        {
            var inputs = Inputs(Household(), Purchases);
            var allowed = AllowedByYears(inputs);

            AssertAgrees(inputs, allowed, Boundaries(allowed, 0, 2, 4, 6, 8, 10, 12));
        }

        private static Annuity Planned(PurchaseSource source, double price, int year, double monthly)
        {
            var date = new DateOnly(year, 1, 1);
            return new Annuity
            {
                MonthlyPayment = monthly, FirstPayment = date, Basis = source == PurchaseSource.TaxDeferred ? 0 : price,
                Purchase = new PlannedPurchase(date, source, price)
            };
        }

        public static TheoryData<string> Variants => new(
            "job starts later", "events", "married", "several arrivals", "one planned", "three planned", "one replaced", "too young to buy", "mid-year start");

        // A shorter plan than the main household's, with its money arriving sooner, so running every year stays quick
        private static SimulationParameters ShortHousehold()
        {
            var t = Household(years: 8);
            t.MoneyArrivals = [new MoneyArrival(1_000_000, 4)];
            return t;
        }

        // "main" is the short household unchanged
        private static OptimizationInputs Variant(string name, int paths = SitePaths)
        {
            var t = ShortHousehold();
            var options = Purchases;
            switch (name)
            {
                case "job starts later":
                    t.Employment = new Employment(10_000, new DateOnly(2029, 6, 1), new DateOnly(2035, 1, 1));
                    break;
                case "events":
                    t.SpendingEvents = [new SpendingEvent(new DateOnly(2030, 1, 1), -6_000, true), new SpendingEvent(new DateOnly(2033, 5, 1), 9_000, false)];
                    break;
                case "married":
                    t.FilingStatus = FilingStatus.MarriedJoint;
                    t.AnnualStandardDeduction = 32_000;
                    break;
                case "several arrivals":
                    t.MoneyArrivals = [new MoneyArrival(300_000, 2), new MoneyArrival(400_000, 4, MoneyKind.TaxDeferred), new MoneyArrival(200_000, 5)];
                    options = options with { ArrivalRates = [640, 690, 720] };
                    break;
                case "one planned":
                    t.Annuities = [Planned(PurchaseSource.TaxDeferred, 300_000, 2027, 2_600)];
                    break;
                case "three planned":
                    t.Annuities =
                    [
                        Planned(PurchaseSource.TaxDeferred, 200_000, 2027, 1_500), Planned(PurchaseSource.AfterTax, 100_000, 2028, 700),
                        Planned(PurchaseSource.TaxDeferred, 200_000, 2030, 1_000)
                    ];
                    break;
                case "one replaced":
                    t.Annuities = [Planned(PurchaseSource.TaxDeferred, 400_000, 2030, 200)];
                    break;
                case "too young to buy":
                    t.Birthdate = new DateOnly(1982, 3, 1);
                    t.InitialBrokerageBasis = 500_000;
                    options = null!;
                    break;
                case "mid-year start":
                    t.RetirementDate = new DateOnly(2027, 5, 17);
                    t.Employment = new Employment(10_000, new DateOnly(2020, 1, 15), new DateOnly(2027, 6, 1));
                    break;
            }
            return Inputs(t, options, paths);
        }

        // Fast: Solve_IsTheFewestYearsOptimizeAllows_AtOneBoundary
        [Theory]
        [Trait("Category", "Slow")]
        [MemberData(nameof(Variants))]
        public void Solve_IsTheFewestYearsOptimizeAllows_ForOtherHouseholds(string name)
        {
            var inputs = Variant(name);
            var allowed = AllowedByYears(inputs);

            AssertAgrees(inputs, allowed, Boundaries(allowed, 0, 4));
        }

        [Fact]
        public void Solve_DescribesTheAnsweringPlan_AsOptimizeFindsIt()
        {
            var inputs = Inputs(Household(), Purchases, FastPaths);
            var optimum = SpendingOptimizer.Optimize(With(inputs, WorkingFor(inputs.Template, 3))).Optimum;
            double spend = Math.Floor(optimum.Recommended.SpendAtMidpoint / 12 + 0.5);

            var answer = StopWorkSolver.Solve(new StopWorkQuestion(inputs, spend));

            Assert.Equal(StopWorkOutcome.Years, answer.Outcome);
            Assert.Equal(3, answer.WorkYears);
            Assert.Equal(new DateOnly(2029, 12, 31), answer.LastDayWorked);
            Assert.Equal(60, answer.AgeThen);
            Assert.Equal((spend, 82.5), (answer.MonthlySpend, answer.SurvivalTarget));
            Assert.Equal(new StopWorkPlanEnd(new DateOnly(2039, 1, 1), 69), answer.PlanEnd);
            var r = optimum.Recommended;
            Assert.Equal(new StopWorkSocialSecurity(r.Age, r.StartDate, r.MonthlyBenefit), answer.SocialSecurity);
            Assert.NotEmpty(answer.Annuities);
            Assert.Equal(
                optimum.Purchases.Select(p => new StopWorkAnnuity(p.PurchaseDate!.Value, p.Amount, p.MonthlyPayment, p.AnnualIncrease > 0, p.Funding!.Value, "2026-10-01")),
                answer.Annuities);
            Assert.Empty(answer.ReplacedPlannedAnnuities);
            Assert.Null(answer.Best);
            Assert.Equal(["401k", "stateTax", "preMedicareHealthcare"], answer.NotModeled);
        }

        // Optimize's spend for this household working 1 year is kept by 31 of the 40 markets, two short of 82.5%
        [Fact]
        public void Solve_ReportsTheSurvivalOptimizeVerified_EvenUnderTheTarget()
        {
            var inputs = Variant("mid-year start", FastPaths);
            var optimum = SpendingOptimizer.Optimize(With(inputs, WorkingFor(inputs.Template, 1))).Optimum;
            Assert.Equal(31.0 / FastPaths, optimum.VerifiedSurvivalRate);

            var answer = StopWorkSolver.Solve(new StopWorkQuestion(inputs, Math.Floor(optimum.Recommended.SpendAtMidpoint / 12 + 0.5)));

            Assert.Equal(1, answer.WorkYears);
            Assert.Equal(optimum.VerifiedSurvivalRate, answer.Survival);
        }

        // Fast: Solve_ReportsTheSurvivalOptimizeVerified_EvenUnderTheTarget
        // Optimize's spend for this household working 4 years is kept by 137 of the 167 markets, one short of 82.5%: the
        // answer still agrees with Optimize, and says what was counted
        [Fact]
        [Trait("Category", "Slow")]
        public void Solve_ReportsTheSurvivalCounted_EvenJustUnderTheTarget()
        {
            var inputs = Inputs(Household(years: 40), Purchases);
            var optimum = SpendingOptimizer.Optimize(With(inputs, WorkingFor(inputs.Template, 4))).Optimum;
            Assert.Equal(137.0 / 167, optimum.VerifiedSurvivalRate);

            var answer = StopWorkSolver.Solve(new StopWorkQuestion(inputs, Math.Floor(optimum.Recommended.SpendAtMidpoint / 12 + 0.5)));

            Assert.Equal(4, answer.WorkYears);
            Assert.Equal(optimum.VerifiedSurvivalRate, answer.Survival);
        }

        [Fact]
        public void Solve_NamesThePlannedAnnuityItReplaces()
        {
            var inputs = Variant("one replaced", FastPaths);
            Assert.NotNull(SpendingOptimizer.Optimize(With(inputs, WorkingFor(inputs.Template, 0))).Optimum.ReplacedPurchases);

            Assert.Equal([0], StopWorkSolver.Solve(new StopWorkQuestion(inputs, 1_000)).ReplacedPlannedAnnuities);
        }

        [Fact]
        public void Solve_GivesTheSameAnswerAgain_WhateverTheJobsEnteredEnd()
        {
            var inputs = Inputs(Household(), Purchases, FastPaths);
            var template = Household();
            template.Employment = template.Employment! with { End = DateOnly.MaxValue };

            string first = Json(StopWorkSolver.Solve(new StopWorkQuestion(inputs, 19_000)));

            Assert.Equal(first, Json(StopWorkSolver.Solve(new StopWorkQuestion(inputs, 19_000))));
            Assert.Equal(first, Json(StopWorkSolver.Solve(new StopWorkQuestion(With(inputs, template), 19_000))));
        }

        [Fact]
        public void Solve_StopsWhenCancelled()
        {
            using var source = new CancellationTokenSource(TimeSpan.FromMilliseconds(100));

            Assert.ThrowsAny<OperationCanceledException>(
                () => StopWorkSolver.Solve(new StopWorkQuestion(Inputs(Household(years: 40), Purchases), 100_000), source.Token));
        }

        [Fact]
        public void Solve_RefusesWhatItCannotAnswer()
        {
            var inputs = Inputs(Household(), null);
            var mix = new OptimizationInputs { Template = inputs.Template, SocialSecurity = inputs.SocialSecurity, Paths = 167, OptimizeMix = true };

            Assert.Throws<ArgumentException>(() => StopWorkSolver.Solve(new StopWorkQuestion(mix, 9_000)));
            Assert.Throws<ArgumentOutOfRangeException>(() => StopWorkSolver.Solve(new StopWorkQuestion(inputs, 0)));
            Assert.Throws<ArgumentOutOfRangeException>(() => StopWorkSolver.Solve(new StopWorkQuestion(inputs, 9_000, 49)));
            Assert.Throws<ArgumentOutOfRangeException>(() => StopWorkSolver.Solve(new StopWorkQuestion(inputs, 9_000, 100)));
            Assert.Throws<ArgumentOutOfRangeException>(() => StopWorkSolver.CompareOneMoreYear(inputs, 13));
        }

        // --- Stop now, not reachable, no job ---

        [Theory]
        [InlineData(10_000)]
        [InlineData(0)] // no job, but the spend is affordable anyway
        public void Solve_AnAffordableSpend_CanStopNow(double monthlyGross)
        {
            var answer = StopWorkSolver.Solve(new StopWorkQuestion(Inputs(Household(monthlyGross: monthlyGross), Purchases, FastPaths), 5_000));

            Assert.Equal(StopWorkOutcome.StopNow, answer.Outcome);
            Assert.Equal(0, answer.WorkYears);
            Assert.Null(answer.LastDayWorked);
            Assert.Equal(57, answer.AgeThen);
            Assert.True(answer.Survival >= 0.825);
            Assert.NotNull(answer.SocialSecurity);
        }

        [Fact]
        public void Solve_WithoutAJob_SaysSo_WhenTheSpendIsNotAffordable()
        {
            var answer = StopWorkSolver.Solve(new StopWorkQuestion(Inputs(Household(monthlyGross: 0), Purchases, FastPaths), 50_000));

            Assert.Equal(StopWorkOutcome.NoJob, answer.Outcome);
            AssertNoPlan(answer);
            Assert.Null(answer.Best);
        }

        private static void AssertNoPlan(StopWorkAnswer answer)
        {
            Assert.Null(answer.WorkYears);
            Assert.Null(answer.LastDayWorked);
            Assert.Null(answer.AgeThen);
            Assert.Null(answer.Survival);
            Assert.Null(answer.SocialSecurity);
            Assert.Empty(answer.Annuities);
            Assert.Empty(answer.ReplacedPlannedAnnuities);
            Assert.Equal(69, answer.PlanEnd.Age);
        }

        // Every number of years, claiming age, order, conversion line and annuity plan run directly at the spend: no
        // purchase, the largest of each kind on the plan start, and what Optimize buys when working to the end
        [Theory]
        [InlineData(false, 23_000)]
        [InlineData(true, 23_000)]
        [InlineData(false, 500_000)] // no market keeps it: 0, and the fewest years
        public void Solve_AnUnreachableSpend_ReportsTheBestSurvivalFound(bool purchases, double spend)
        {
            var household = Household();
            household.MoneyArrivals = [];
            var options = purchases ? Purchases with { ArrivalRates = null } : null;
            var inputs = Inputs(household, options, FastPaths);
            var plans = new List<Func<SimulationParameters, SimulationParameters>> { t => t };
            if (options is not null)
            {
                foreach (var kind in AnnuityPurchase.Candidates(household, options).GroupBy(c => (c.Funding, c.Cola)))
                    plans.Add(t => AnnuityPurchase.Apply(t, options, kind.Max(c => c.Amount), kind.Key.Cola, kind.Key.Funding));
                foreach (var p in SpendingOptimizer.Optimize(With(inputs, WorkingFor(household, household.Years))).Optimum.Purchases)
                    plans.Add(t => AnnuityPurchase.Apply(t, options, p.Amount, p.AnnualIncrease > 0, p.Funding!.Value));
            }
            var paths = PathSimulator.SeededPaths(household, inputs.Paths);
            var runs =
                from n in Enumerable.Range(0, household.Years + 1)
                from plan in plans
                let template = plan(WorkingFor(household, n))
                from age in SpendingOptimizer.AgesWeighed(template)
                from order in new[] { WithdrawalStrategy.TaxOptimized, WithdrawalStrategy.ProRata }
                from target in new[] { RothConversionTarget.None, RothConversionTarget.Bracket12, RothConversionTarget.Bracket22, RothConversionTarget.Bracket24 }
                let simulator = new PathSimulator(template, template.Birthdate.AddYears(age), inputs.SocialSecurity.MonthlyBenefitAtAge(age), order, target, paths)
                select (Years: n, Survived: Enumerable.Range(0, inputs.Paths).Count(path => simulator.Survives(spend * 12, path)));
            var best = runs.OrderByDescending(r => r.Survived).ThenBy(r => r.Years).First();

            var answer = StopWorkSolver.Solve(new StopWorkQuestion(inputs, spend));

            Assert.Equal(StopWorkOutcome.NotReachable, answer.Outcome);
            AssertNoPlan(answer);
            Assert.Equal(new StopWorkBest((double)best.Survived / inputs.Paths, best.Years), answer.Best);
        }

        // --- Another target or spend ---

        // Fast: Solve_AtAnotherTarget_IsTheFewestYearsOptimizeAllows_AtOneBoundary
        [Theory]
        [Trait("Category", "Slow")]
        [InlineData(50)]
        [InlineData(90)]
        [InlineData(99)]
        public void Solve_AtAnotherTarget_IsTheFewestYearsOptimizeAllowsAimedThere(double target)
        {
            var inputs = Inputs(ShortHousehold(), Purchases);
            var allowed = AllowedByYears(inputs, target);

            AssertAgrees(inputs, allowed, Boundaries(allowed, 1, 5), target);
        }

        [Fact]
        public void Solve_MoreCertaintyOrMoreSpending_NeverNeedsFewerYears_OnFewerMarkets()
        {
            var inputs = Variant("main", FastPaths);

            AssertNeverNeedsFewerYears(inputs, [Allowed(inputs, 0), Allowed(inputs, 3)], [50, 82.5, 99]);
        }

        // Fast: Solve_MoreCertaintyOrMoreSpending_NeverNeedsFewerYears_OnFewerMarkets
        [Fact]
        [Trait("Category", "Slow")]
        public void Solve_MoreCertaintyOrMoreSpending_NeverNeedsFewerYears()
        {
            var inputs = Inputs(ShortHousehold(), Purchases);
            var allowed = AllowedByYears(inputs);

            AssertNeverNeedsFewerYears(inputs, [allowed[0], allowed[3], allowed[6] + 1], [50, 82.5, 90, 99]);
        }

        private static void AssertNeverNeedsFewerYears(OptimizationInputs inputs, double[] spends, double[] targets)
        {
            // Not reachable counts as more than the whole plan
            int[][] years = spends.Select(spend => targets.Select(target =>
                StopWorkSolver.Solve(new StopWorkQuestion(inputs, spend, target)).WorkYears ?? int.MaxValue).ToArray()).ToArray();

            foreach (var byTarget in years) Assert.Equal(byTarget.Order(), byTarget);
            for (int t = 0; t < targets.Length; t++) Assert.Equal(years.Select(y => y[t]).Order(), years.Select(y => y[t]));
        }

        // --- One more year ---

        // On the years the fast boundary checks run anyway
        [Theory]
        [InlineData(0, 82.5)]
        [InlineData(2, 90)]
        public void OneMoreYear_IsOptimizesSpendForBoth_OnFewerMarkets(int workYears, double target) =>
            AssertOneMoreYear(Variant("main", FastPaths), workYears, target);

        // Fast: OneMoreYear_IsOptimizesSpendForBoth_OnFewerMarkets
        [Theory]
        [Trait("Category", "Slow")]
        [InlineData(0, 82.5)]
        [InlineData(4, 82.5)]
        [InlineData(4, 90)]
        public void OneMoreYear_IsOptimizesSpendForBoth(int workYears, double target) =>
            AssertOneMoreYear(Inputs(Household(), Purchases), workYears, target);

        private static void AssertOneMoreYear(OptimizationInputs inputs, int workYears, double target)
        {
            double now = Allowed(inputs, workYears, target), later = Allowed(inputs, workYears + 1, target);

            var answer = StopWorkSolver.CompareOneMoreYear(inputs, workYears, target);

            Assert.Equal((OneMoreYearOutcome.Compared, target, workYears), (answer.Outcome, answer.SurvivalTarget, answer.WorkYears));
            Assert.Equal(now, answer.MonthlySpend);
            Assert.Equal(later, answer.MonthlySpendOneMoreYear);
            Assert.Equal(later - now, answer.Difference);
        }

        [Fact]
        public void OneMoreYear_AtTheHorizon_NoLongerFits()
        {
            var answer = StopWorkSolver.CompareOneMoreYear(Inputs(Household(), Purchases, FastPaths), 12);

            Assert.Equal(OneMoreYearOutcome.NoLongerFits, answer.Outcome);
            Assert.True(answer.MonthlySpend > 0);
            Assert.Null(answer.MonthlySpendOneMoreYear);
            Assert.Null(answer.Difference);
        }

        [Theory]
        [InlineData(4)]
        [InlineData(12)]
        public void OneMoreYear_WithoutAJob_SaysSo(int workYears)
        {
            var answer = StopWorkSolver.CompareOneMoreYear(Inputs(Household(monthlyGross: 0), Purchases, FastPaths), workYears);

            Assert.Equal(OneMoreYearOutcome.NoJob, answer.Outcome);
            Assert.Null(answer.MonthlySpend);
            Assert.Null(answer.Difference);
        }
    }
}
