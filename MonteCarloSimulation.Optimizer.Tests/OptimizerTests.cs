using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer.Tests
{
    public class OptimizerTests
    {
        // The markets these tests optimize for: the template's own. Volatile is a single-return market like 95 years
        // of the S&P; Flat is 4% a year with no volatility; DefaultMix is the Optimal page's default asset mix.
        private const double VolatileMean = 0.0807, VolatileStdDev = 0.1915;

        private static readonly AssetMix DefaultMix = new()
        {
            StockWeight = 0.6, BondWeight = 0.3, CashWeight = 0.1,
            StockMean = 0.08, StockStdDev = 0.19,
            BondMean = 0.045, BondStdDev = 0.04,
            CashMean = 0.035, CashStdDev = 0.01,
            StockBondCorrelation = 0.1
        };

        private static SimulationParameters Template(double mean, double stdDev, AssetMix? mix = null, int years = 30) => new()
        {
            Years = years,
            Birthdate = new DateOnly(1966, 1, 1),
            RetirementDate = new DateOnly(2026, 1, 1),
            InitialTaxableBalance = 900_000,
            InitialRothBasis = 50_000,
            InitialRothUnrealizedGain = 50_000,
            InitialBrokerageBasis = 200_000,
            InitialBrokerageUnrealizedGain = 200_000,
            AnnualStandardDeduction = 16_000,
            EnableRothConversions = true,
            WithdrawalStrategy = WithdrawalStrategy.TaxOptimized,
            Mean = mean,
            StdDev = stdDev,
            AssetMix = mix,
            ScenarioDescription = "optimizer test"
        };

        private static SimulationParameters Volatile() => Template(VolatileMean, VolatileStdDev);
        private static SimulationParameters Flat() => Template(0.04, 0);
        private static SimulationParameters Mixed() => Template(DefaultMix.ExpectedReturn, DefaultMix.StdDev, DefaultMix);

        private static readonly SocialSecurityCurve Defaults = new(2_750, 3_900, 4_800);

        // --- Social Security curve ---

        [Fact]
        public void Curve_PassesThroughTheThreeEnteredAmounts()
        {
            Assert.Equal(2_750, Defaults.MonthlyBenefitAtAge(62), 9);
            Assert.Equal(3_900, Defaults.MonthlyBenefitAtAge(67), 9);
            Assert.Equal(4_800, Defaults.MonthlyBenefitAtAge(70), 9);
        }

        [Fact]
        public void Curve_FollowsSsaShapeBetweenTheAnchors()
        {
            // 64 is 36 months early: 20 of the 30 reduction points.
            Assert.Equal(3_900 - 1_150 * 20.0 / 30, Defaults.MonthlyBenefitAtAge(64), 9);
            // 68 is a third of the way through the linear delayed credits.
            Assert.Equal(3_900 + 900.0 / 3, Defaults.MonthlyBenefitAtAge(68), 9);

            var byAge = Enumerable.Range(62, 9).Select(Defaults.MonthlyBenefitAtAge).ToList();
            Assert.Equal(byAge.OrderBy(b => b), byAge); // monotone when the anchors are
        }

        [Fact]
        public void FromFullRetirementAmount_FollowsSsaRules_70PercentAt62And124PercentAt70()
        {
            var curve = SocialSecurityCurve.FromFullRetirementAmount(3_900);

            Assert.Equal(2_730, curve.MonthlyBenefitAtAge(62), 9);
            Assert.Equal(3_900, curve.MonthlyBenefitAtAge(67), 9);
            Assert.Equal(4_836, curve.MonthlyBenefitAtAge(70), 9);
            // 64 is 36 months early: 20% less
            Assert.Equal(3_900 * 0.8, curve.MonthlyBenefitAtAge(64), 9);
        }

        [Theory]
        [InlineData(62, 0)]
        [InlineData(64, 3)]
        [InlineData(67, 0)]
        [InlineData(69, 6)]
        [InlineData(70, 0)]
        public void FromClaim_PaysTheClaimsOwnAmountAtItsOwnAge_AndFollowsSsaRulesElsewhere(int years, int months)
        {
            var birthdate = new DateOnly(1969, 7, 7);
            var start = birthdate.AddYears(years).AddMonths(months);

            var curve = SocialSecurityCurve.FromClaim(birthdate, start, 2_750);

            Assert.Equal(2_750, curve.MonthlyBenefitAtMonths(years * 12 + months), 9);
            Assert.Equal(curve.At67 * SocialSecurityCurve.SsaShareAt62, curve.At62, 9);
            Assert.Equal(curve.At67 * SocialSecurityCurve.SsaShareAt70, curve.At70, 9);
            // A day short of the month counts the month before (and never earlier than 62)
            var dayShort = SocialSecurityCurve.FromClaim(birthdate, start.AddDays(-1), 2_750);
            Assert.Equal(2_750, dayShort.MonthlyBenefitAtMonths(Math.Max(62 * 12, years * 12 + months - 1)), 9);
        }

        // --- Reading survival levels off break-evens ---

        [Fact]
        public void SpendAtSurvival_ReadsThePercentileOfBreakEvens()
        {
            double[] breakEvens = Enumerable.Range(1, 100).Select(i => (double)i).ToArray();

            Assert.Equal(16, SpendingOptimizer.SpendAtSurvival(breakEvens, 0.85));   // 85 of 100 paths have >= 16
            Assert.Equal(18, SpendingOptimizer.SpendAtSurvival(breakEvens, 0.825));  // 83 paths have >= 18
            Assert.Equal(21, SpendingOptimizer.SpendAtSurvival(breakEvens, 0.80));   // 80 paths have >= 21
        }

        // --- The survival range ---

        // 80-85 gives exactly the fractions the Optimizer always read at, so its results stay bit-identical
        [Fact]
        public void SurvivalRange_DefaultIsExactlyTheOldFractions_AndOtherRangesAreTheirPercents()
        {
            var range = SurvivalRange.Default;
            Assert.Equal((80, 85), (range.MinPercent, range.MaxPercent));
            Assert.True(range.High == 0.85);
            Assert.True(range.Midpoint == 0.825);
            Assert.True(range.Low == 0.80);

            var certain = new SurvivalRange(90, 95);
            Assert.True(certain.High == 0.95);
            Assert.True(certain.Midpoint == 0.925);
            Assert.True(certain.Low == 0.90);
            Assert.Equal(0.505, new SurvivalRange(50, 51).Midpoint, 12);
        }

        [Theory]
        [InlineData(49, 85)]
        [InlineData(80, 100)]
        [InlineData(85, 85)]
        [InlineData(90, 80)]
        public void SurvivalRange_RefusesPercentsOutside50To99_OrAMinimumNotBelowTheMaximum(int min, int max)
        {
            Assert.False(SurvivalRange.IsValid(min, max));
            Assert.Throws<ArgumentOutOfRangeException>(() => new SurvivalRange(min, max));
        }

        [Theory]
        [InlineData(50, 51)]
        [InlineData(80, 85)]
        [InlineData(98, 99)]
        public void SurvivalRange_AcceptsWholePercentsFrom50To99_TheMinimumBelow(int min, int max) =>
            Assert.True(SurvivalRange.IsValid(min, max));

        private static string Json(OptimizationResult result) => System.Text.Json.JsonSerializer.Serialize(result);

        // Leaving the range out and asking for 80-85 are the same search, purchases included
        [Fact]
        public void TheDefaultRange_IsExactlyTheSearchWithoutOne()
        {
            var inputs = WithPurchase(700, paths: 40);
            var explicitDefault = new OptimizationInputs
            {
                Template = inputs.Template, SocialSecurity = inputs.SocialSecurity, Paths = inputs.Paths, Purchase = inputs.Purchase,
                Survival = new SurvivalRange(80, 85)
            };

            Assert.Equal(Json(SpendingOptimizer.Optimize(inputs)), Json(SpendingOptimizer.Optimize(explicitDefault)));
        }

        // With one candidate (Tax-optimized, no conversions), each claiming age's three spends are read off that age's own
        // break-evens at the range's maximum, midpoint and minimum, whatever the range
        [Fact]
        public void TheRangesSpends_AreReadOffEachAgesOwnBreakEvens()
        {
            var template = Mixed();
            template.EnableRothConversions = false;
            const int n = 60;
            var paths = PathSimulator.SeededPaths(template, n);

            foreach (var range in new[] { SurvivalRange.Default, new SurvivalRange(90, 95) })
            {
                var optimum = SpendingOptimizer.Optimize(new OptimizationInputs { Template = template, SocialSecurity = Defaults, Paths = n, Survival = range }).Optimum;
                Assert.Equal(9, optimum.ClaimingAges.Count);
                foreach (var age in optimum.ClaimingAges)
                {
                    var simulator = new PathSimulator(template, age.StartDate, age.MonthlyBenefit, WithdrawalStrategy.TaxOptimized, RothConversionTarget.None, paths);
                    var sorted = Enumerable.Range(0, n).Select(path => simulator.BreakEven(path)).Order().ToArray();
                    Assert.Equal(SpendingOptimizer.SpendAtSurvival(sorted, range.High), age.SpendAt85);
                    Assert.Equal(SpendingOptimizer.SpendAtSurvival(sorted, range.Midpoint), age.SpendAtMidpoint);
                    Assert.Equal(SpendingOptimizer.SpendAtSurvival(sorted, range.Low), age.SpendAt80);
                }
            }
        }

        // More certainty costs spending: 90-95 recommends less than 80-85, and its spend really survives 90-95% of the paths
        [Fact]
        public void A90To95Range_RecommendsLess_AndItsSpendSurvivesBetween90And95Percent()
        {
            var usual = SpendingOptimizer.Optimize(new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 200 }).Optimum;
            var certain = SpendingOptimizer.Optimize(new OptimizationInputs
            {
                Template = Mixed(), SocialSecurity = Defaults, Paths = 200, Survival = new SurvivalRange(90, 95)
            }).Optimum;

            Assert.InRange(certain.VerifiedSurvivalRate, 0.90, 0.95);
            Assert.True(certain.Recommended.SpendAtMidpoint < usual.Recommended.SpendAtMidpoint);
            Assert.True(certain.Recommended.SpendAt85 <= certain.Recommended.SpendAtMidpoint);
            Assert.True(certain.Recommended.SpendAtMidpoint <= certain.Recommended.SpendAt80);
        }

        // The range moves where the spends are read, never how many steps the search takes
        [Fact]
        public void TheRange_DoesntChangeTheSteps()
        {
            var usual = WithPurchase(700, paths: 40);
            var certain = new OptimizationInputs
            {
                Template = usual.Template, SocialSecurity = usual.SocialSecurity, Paths = usual.Paths, Purchase = usual.Purchase,
                Survival = new SurvivalRange(90, 95)
            };
            int StepsHeard(OptimizationInputs inputs)
            {
                int heard = 0;
                SpendingOptimizer.Optimize(inputs, new OptimizationListener { StepDone = (_, _) => Interlocked.Increment(ref heard) }, CancellationToken.None);
                return heard;
            }

            Assert.Equal(SpendingOptimizer.TotalSteps(usual), SpendingOptimizer.TotalSteps(certain));
            Assert.Equal(SpendingOptimizer.TotalSteps(usual), StepsHeard(certain));
            Assert.Equal(StepsHeard(usual), StepsHeard(certain));
        }

        // --- Break-even search ---

        [Fact]
        public void BreakEven_SurvivesAtTheAnswer_AndFailsOneStepAbove()
        {
            var simulator = new PathSimulator(Flat(), new DateOnly(2033, 1, 1), 3_900, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

            double breakEven = simulator.BreakEven(0);

            Assert.True(breakEven > 0);
            Assert.True(simulator.Survives(breakEven, 0));
            Assert.False(simulator.Survives(breakEven + PathSimulator.Precision, 0));
        }

        // The simulator draws its own path when none were precomputed: the same draw Core's engine makes for that seed,
        // in a single-return market and in an asset mix.
        [Theory]
        [InlineData(40_000, 0, false)]
        [InlineData(80_000, 1, false)]
        [InlineData(120_000, 2, false)]
        [InlineData(95_000, 7, false)]
        [InlineData(60_000, 0, true)]
        [InlineData(85_000, 3, true)]
        [InlineData(110_000, 5, true)]
        public void Survives_MatchesCoresEngineForTheSameSeededPath(double withdrawal, int path, bool mix)
        {
            var simulator = new PathSimulator(mix ? Mixed() : Volatile(), new DateOnly(2033, 1, 1), 3_900, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

            Assert.Equal(simulator.SurvivesViaEngine(withdrawal, path), simulator.Survives(withdrawal, path));
        }

        [Fact]
        public void SeededPaths_AreThePathsTheSimulatorWouldDrawItself()
        {
            var template = Mixed();
            var paths = PathSimulator.SeededPaths(template, 12);
            var shared = new PathSimulator(template, new DateOnly(2033, 1, 1), 3_900, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12, paths);
            var own = new PathSimulator(template, new DateOnly(2033, 1, 1), 3_900, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

            for (int path = 0; path < 12; path++)
                Assert.Equal(own.BreakEven(path), shared.BreakEven(path));
        }

        // --- End to end ---

        [Fact]
        public void Optimize_RecommendedSpend_SurvivesBetween80And85Percent_AndIsRepeatable()
        {
            var inputs = new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 200 };

            var first = SpendingOptimizer.Optimize(inputs).Optimum;
            var second = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.InRange(first.VerifiedSurvivalRate, 0.80, 0.85);
            Assert.True(first.Recommended.SpendAt85 <= first.Recommended.SpendAtMidpoint);
            Assert.True(first.Recommended.SpendAtMidpoint <= first.Recommended.SpendAt80);
            Assert.Equal(9, first.ClaimingAges.Count);
            Assert.Equal(first.Recommended, second.Recommended);
            Assert.Equal(first.ClaimingAges, second.ClaimingAges);
        }

        [Fact]
        public void Optimize_RunsTheTemplatesAssetMix()
        {
            // An all-stock mix at 4% with no volatility is the Flat market, return for return: same answer
            var flatMix = new AssetMix { StockWeight = 1, StockMean = 0.04 };
            var viaMix = SpendingOptimizer.Optimize(new OptimizationInputs { Template = Template(0, 0, flatMix), SocialSecurity = Defaults, Paths = 5 }).Optimum;
            var viaFlat = SpendingOptimizer.Optimize(new OptimizationInputs { Template = Flat(), SocialSecurity = Defaults, Paths = 5 }).Optimum;
            Assert.Equal(viaFlat.ClaimingAges, viaMix.ClaimingAges);

            // ...and a riskier mix changes it: the mix, not Mean/StdDev, decides the market
            var stocks = new AssetMix { StockWeight = 1, StockMean = 0.04, StockStdDev = 0.25 };
            var viaStocks = SpendingOptimizer.Optimize(new OptimizationInputs { Template = Template(0.04, 0, stocks), SocialSecurity = Defaults, Paths = 40 }).Optimum;
            Assert.NotEqual(viaFlat.Recommended.SpendAtMidpoint, viaStocks.Recommended.SpendAtMidpoint);
        }

        [Fact]
        public void Optimize_WithNoSocialSecurity_AllAgesTie_AndTheEarliestIsRecommended()
        {
            var inputs = new OptimizationInputs { Template = Flat(), SocialSecurity = new(0, 0, 0), Paths = 5 };

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Single(optimum.ClaimingAges.Select(a => a.SpendAtMidpoint).Distinct());
            Assert.Equal(62, optimum.Recommended.Age);
            Assert.All(optimum.ClaimingAges, a => Assert.Equal(0, a.TotalSocialSecurity));
        }

        // --- Total Social Security collected ---

        [Fact]
        public void TotalSocialSecurity_SumsEveryInflatedPayment_FromTheStartDateToTheEndOfTheWindow()
        {
            // Retire 2026-01-01 for 30 years (window ends 2056-01-01); born 1966, so claiming at 70 starts
            // 2036-01-01: 20 full years of 12 payments. Inflation from 2026 is 2.5% a year through the first 20
            // retirement years (to 2046), then 1%.
            var simulator = new PathSimulator(Flat(), new DateOnly(2036, 1, 1), 4_800, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

            double expected = Enumerable.Range(2036, 20)
                .Sum(year => 4_800 * 12 * Math.Pow(1.025, Math.Min(year - 2026, 20)) * Math.Pow(1.01, Math.Max(0, year - 2046)));

            Assert.Equal(expected, simulator.TotalSocialSecurity, 6);
        }

        [Fact]
        public void TotalSocialSecurity_MatchesTheSocialSecurityCoresRunPaysEachYear()
        {
            // Social Security doesn't depend on the market path, so Core's public (unseeded) Run pays the same
            // amounts; with no spending the run survives all 30 years.
            var parameters = Volatile();
            parameters.Iterations = 1;
            parameters.Withdrawal = 0;
            parameters.SocialSecurityStartDate = new DateOnly(2031, 7, 15); // mid-year start: a partial first year
            parameters.SocialSecurityMonthlyAmount = 3_133;

            var coreYears = MonteCarloEngine.Run(parameters).Result.Runs[0].Years;
            var simulator = new PathSimulator(Volatile(), new DateOnly(2031, 7, 15), 3_133, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

            Assert.Equal(30, coreYears.Count);
            Assert.Equal(coreYears.Sum(y => y.SocialSecurityIncome), simulator.TotalSocialSecurity, 6);
        }

        [Fact]
        public void Optimize_WhenOnlyDelayingPays_Recommends70()
        {
            // Nothing before 67 and a steep climb to 70: over a 30-year horizon waiting wins, and the savings easily
            // bridge the gap. (With an enormous age-70 benefit the bridge itself would bind, favoring a slightly
            // earlier start - so this uses a realistic size.)
            var inputs = new OptimizationInputs { Template = Flat(), SocialSecurity = new(0, 0, 5_000), Paths = 5 };

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Equal(70, optimum.Recommended.Age);
            Assert.Equal(new DateOnly(2036, 1, 1), optimum.Recommended.StartDate);
        }

        [Fact]
        public void Optimize_RecommendsTheAgeWithTheHighestMidpointSpend()
        {
            var inputs = new OptimizationInputs { Template = Flat(), SocialSecurity = Defaults, Paths = 5 };

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Equal(optimum.ClaimingAges.Max(a => a.SpendAtMidpoint), optimum.Recommended.SpendAtMidpoint);
        }

        // --- Isolation guard ---

        private static SpendOptimum RunOptimal(WithdrawalStrategy order, RothConversionTarget target)
        {
            var template = Volatile();
            template.WithdrawalStrategy = order;
            template.RothConversionTarget = target;
            return SpendingOptimizer.Optimize(new OptimizationInputs
            {
                Template = template,
                SocialSecurity = new SocialSecurityCurve(2_750, 3_900, 4_800),
                Paths = 60
            }).Optimum;
        }

        [Fact]
        public void AutomaticOrder_KeepsTheBetterOrderForEachClaimingAge()
        {
            // With two candidates both get a full search, so every claiming age reports the order with the higher
            // 82.5% spend (the second is warm-started, so it's exact to within the search precision).
            var automatic = RunOptimal(WithdrawalStrategy.Automatic, RothConversionTarget.Bracket12);
            var taxOptimized = RunOptimal(WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);
            var proRata = RunOptimal(WithdrawalStrategy.ProRata, RothConversionTarget.Bracket12);

            for (int i = 0; i < automatic.ClaimingAges.Count; i++)
            {
                var a = automatic.ClaimingAges[i];
                double best = Math.Max(taxOptimized.ClaimingAges[i].SpendAtMidpoint, proRata.ClaimingAges[i].SpendAtMidpoint);
                Assert.InRange(a.SpendAtMidpoint, best - PathSimulator.Precision, best + PathSimulator.Precision);
                Assert.Contains(a.WithdrawalStrategy, new[] { WithdrawalStrategy.TaxOptimized, WithdrawalStrategy.ProRata });
            }
        }

        [Fact]
        public void TwoStagePick_NeverDoesWorseThanTheDefaultCandidate_AndRecordsWhatItChose()
        {
            // With all 8 (order, target) pairs, the first candidate (Tax-optimized, 12% line) is searched in full and
            // only beaten by a finalist that sustains more.
            var automatic = RunOptimal(WithdrawalStrategy.Automatic, RothConversionTarget.Automatic);
            var baseline = RunOptimal(WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);

            for (int i = 0; i < automatic.ClaimingAges.Count; i++)
            {
                var a = automatic.ClaimingAges[i];
                Assert.True(a.SpendAtMidpoint >= baseline.ClaimingAges[i].SpendAtMidpoint);
                Assert.NotEqual(WithdrawalStrategy.Automatic, a.WithdrawalStrategy);
                Assert.NotEqual(RothConversionTarget.Automatic, a.RothConversionTarget);
            }
        }

        // --- The Optimizer and the engine agree (#159, SC-003) ---

        // The Optimal page's default household (optimal.html; the money arriving left out, so only the purchase on the plan
        // start date is weighed), with balances to choose between
        private static SimulationParameters PageDefaults(double taxDeferred = 1_000_000, double brokerageBasis = 100_000, double brokerageGain = 300_000) => new()
        {
            Years = 40,
            Birthdate = new DateOnly(1969, 7, 7),
            RetirementDate = new DateOnly(2027, 1, 1),
            InitialTaxableBalance = taxDeferred,
            InitialRothBasis = 15_000,
            InitialRothUnrealizedGain = 5_000,
            InitialBrokerageBasis = brokerageBasis,
            InitialBrokerageUnrealizedGain = brokerageGain,
            AnnualStandardDeduction = 16_000,
            EnableRothConversions = true,
            Mean = DefaultMix.ExpectedReturn,
            StdDev = DefaultMix.StdDev,
            AssetMix = DefaultMix,
            ScenarioDescription = "optimizer test"
        };

        // The annuity bought on the plan start date is a planned purchase the engine makes in each market (#159), so the
        // chosen plan, run through the engine (MonteCarloEngine.Run with each path's seed), survives on exactly the paths
        // the Optimizer counted: with Tax Deferred money for the page's defaults, and with after-tax money for a household
        // whose money is mostly in Brokerage.
        [Theory]
        [InlineData(1_000_000, 100_000, 300_000, AnnuityFunding.TaxDeferred)]
        [InlineData(200_000, 500_000, 500_000, AnnuityFunding.AfterTax)]
        public void PlanStartPurchase_EngineRunOfChosenPlan_MatchesOptimizerSurvivors(
            double taxDeferred, double brokerageBasis, double brokerageGain, AnnuityFunding funding)
        {
            var template = PageDefaults(taxDeferred, brokerageBasis, brokerageGain);
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderCola: true, ConsiderAfterTax: true);
            var inputs = new OptimizationInputs { Template = template, SocialSecurity = Defaults, Paths = 167, Purchase = options };

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            var purchase = Assert.IsType<AnnuityPurchaseDecision>(optimum.Purchase);
            Assert.True(purchase.Amount > 0, "it buys an annuity on the plan start date");
            Assert.Equal(funding, purchase.Funding);
            var plan = AnnuityPurchase.Apply(template, options, purchase.Amount, purchase.AnnualIncrease > 0, funding);
            var r = optimum.Recommended;
            var simulator = new PathSimulator(plan, r.StartDate, r.MonthlyBenefit, r.WithdrawalStrategy, r.RothConversionTarget);
            int survivors = Enumerable.Range(0, inputs.Paths).Count(path => simulator.SurvivesViaEngine(r.SpendAtMidpoint, path));

            Assert.Equal((int)Math.Round(optimum.VerifiedSurvivalRate * inputs.Paths), survivors);
            // And every market buys it in full on the plan start date, so the plan runs as the Optimizer priced it
            for (int path = 0; path < inputs.Paths; path++)
                Assert.Equal(1, simulator.RunViaEngine(r.SpendAtMidpoint, path).Result.Runs[0].Years[0].AnnuityPurchaseShareEach[0], 9);
        }

        // --- Annuity purchases ---

        // A household the purchase search has room to work with: $900,000 in Tax Deferred, retiring at 60
        private static OptimizationInputs WithPurchase(double monthlyPer100k, int paths = 60) => new()
        {
            Template = Mixed(),
            SocialSecurity = Defaults,
            Paths = paths,
            Purchase = new AnnuityPurchaseOptions(monthlyPer100k, "2026-10-01")
        };

        [Fact]
        public void APurchase_IsAPlannedTaxDeferredPurchaseOnTheRetireOnDate_AndPaysTheRateForItsSize()
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01");
            var template = Mixed();

            var bought = AnnuityPurchase.Apply(template, options, 400_000);

            // Nothing is taken in advance: the engine buys it in each market (#159)
            Assert.Equal(900_000, bought.InitialTaxableBalance);
            Assert.Equal(900_000, template.InitialTaxableBalance);
            var annuity = Assert.Single(bought.Annuities);
            Assert.Equal(new PlannedPurchase(template.RetirementDate, PurchaseSource.TaxDeferred, 400_000), annuity.Purchase);
            Assert.Equal(2_448, annuity.MonthlyPayment);
            Assert.Equal(template.RetirementDate, annuity.FirstPayment); // from the Retire On date, like the runner's SPIA
            Assert.Equal(0, annuity.Basis); // qualified: every payment is ordinary income
            Assert.Equal(0, annuity.AnnualIncrease);
            Assert.Equal(template.InitialBrokerageBasis, bought.InitialBrokerageBasis);
            Assert.Equal(Enumerable.Range(1, 9).Select(k => k * 100_000.0), AnnuityPurchase.Amounts(template, options));
        }

        [Fact]
        public void NoSizesToTry_WithARateOfZero_OrNoTaxDeferred()
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01");
            var empty = Mixed();
            empty.InitialTaxableBalance = 99_000;

            Assert.Empty(AnnuityPurchase.Amounts(Mixed(), options with { MonthlyPer100k = 0 }));
            Assert.Empty(AnnuityPurchase.Amounts(empty, options));
        }

        [Fact]
        public void AnAfterTaxPurchaseOfTheScenarios_DoesntStopATaxDeferredOne_WhichIsAddedBesideIt()
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01");
            var planned = Mixed();
            var annuity = Planned(PurchaseSource.AfterTax, 50_000, planned.RetirementDate);
            planned.Annuities = [annuity];

            Assert.Equal(AnnuityPurchase.Amounts(Mixed(), options), AnnuityPurchase.Amounts(planned, options));
            var bought = AnnuityPurchase.Apply(planned, options, 400_000);
            Assert.Equal(2, bought.Annuities.Count);
            Assert.Same(annuity, bought.Annuities[0]);
            Assert.Equal(2_448, bought.Annuities[1].MonthlyPayment);
            Assert.Single(planned.Annuities); // the template itself is untouched
        }

        [Fact]
        public void ThreeAnnuities_LeaveNoPurchaseToWeigh()
        {
            var full = Mixed();
            full.MoneyArrivals = [new MoneyArrival(1_000_000, 5, MoneyKind.AfterTax)];
            full.Annuities = Enumerable.Range(0, AnnuityPurchase.MaxAnnuities)
                .Select(_ => Planned(PurchaseSource.TaxDeferred, 50_000, full.RetirementDate) with { MonthlyPayment = 500 }).ToList();
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderCola: true, ConsiderAfterTax: true, ArrivalRates: [700]);

            Assert.Empty(AnnuityPurchase.Amounts(full, options));
            Assert.Empty(AnnuityPurchase.AfterTaxAmounts(full, options));
            Assert.Empty(AnnuityPurchase.ArrivalOpportunities(full, options));
            Assert.Empty(AnnuityPurchase.Candidates(full, options));
        }

        [Fact]
        public void TheCap_StopsTheLaterArrivalsStage_OnceAPurchaseFillsThePlan()
        {
            // Two planned purchases on the Retire On date at rates generous enough to keep ($3,000 a month per $100,000), no
            // rate then (so nothing bought then), and two arrivals at a generous rate: the earlier arrival's purchase makes
            // three, so the later one's stage is skipped, its steps reported at once
            var template = Mixed();
            template.Annuities =
            [
                Planned(PurchaseSource.TaxDeferred, 800_000, template.RetirementDate) with { MonthlyPayment = 24_000 },
                Planned(PurchaseSource.AfterTax, 300_000, template.RetirementDate) with { MonthlyPayment = 9_000 },
            ];
            template.MoneyArrivals = [new MoneyArrival(800_000, 2, MoneyKind.AfterTax), new MoneyArrival(800_000, 6, MoneyKind.AfterTax)];
            var inputs = new OptimizationInputs
            {
                Template = template,
                SocialSecurity = Defaults,
                Paths = 60,
                Purchase = new AnnuityPurchaseOptions(0, "2026-10-01", ConsiderAfterTax: true, ArrivalRates: [2_000, 2_000])
            };
            int completed = 0;
            var gate = new object();
            var listener = new OptimizationListener { StepDone = (done, _) => { lock (gate) completed = Math.Max(completed, done); } };

            var optimum = SpendingOptimizer.Optimize(inputs, listener, CancellationToken.None).Optimum;

            Assert.Null(optimum.Purchase); // nothing weighed on the Retire On date
            var kept = Assert.Single(optimum.ArrivalPurchases);
            Assert.Equal(0, kept.ArrivalIndex);
            Assert.Equal(SpendingOptimizer.TotalSteps(inputs), completed);
            Assert.Null(optimum.ReplacedPurchases);
            // Bought with after-tax money (Brokerage, where it landed, then Roth)
            var opportunity = AnnuityPurchase.ArrivalOpportunities(template, inputs.Purchase!)[0];
            var plan = AnnuityPurchase.ApplyArrival(template, opportunity, kept.Amount, kept.AnnualIncrease > 0);
            Assert.Equal(new PlannedPurchase(new DateOnly(2029, 1, 1), PurchaseSource.AfterTax, kept.Amount), plan.Annuities[^1].Purchase);
        }

        [Fact]
        public void WithoutSizesToTry_TheResultIsExactlyTheSearchWithoutPurchases()
        {
            var plain = SpendingOptimizer.Optimize(new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 60 }).Optimum;
            var zeroRate = SpendingOptimizer.Optimize(WithPurchase(0)).Optimum;

            Assert.Null(plain.Purchase);
            Assert.Null(zeroRate.Purchase);
            Assert.Equal(plain.Recommended, zeroRate.Recommended);
            Assert.Equal(plain.VerifiedSurvivalRate, zeroRate.VerifiedSurvivalRate);
            Assert.Equal(plain.ClaimingAges, zeroRate.ClaimingAges);
        }

        [Fact]
        public void AGoodRate_SuggestsAPurchase_ThatRaisesTheSpend_AndThePlanIsThatPurchasesOwnSearch()
        {
            var inputs = WithPurchase(700);

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;
            var decision = optimum.Purchase!;

            Assert.True(decision.Amount > 0);
            Assert.Equal(0, decision.Amount % 100_000);
            Assert.Equal(700 * decision.Amount / 100_000, decision.MonthlyPayment, 6);
            Assert.True(decision.SpendWith > decision.SpendWithout);
            Assert.Equal(optimum.Recommended.SpendAtMidpoint, decision.SpendWith);
            Assert.Equal(9, decision.AmountsConsidered);
            Assert.Equal("2026-10-01", decision.RateAsOf);

            // The recommendation is what searching the purchased plan on its own finds
            var bought = AnnuityPurchase.Apply(inputs.Template, inputs.Purchase!, decision.Amount);
            var alone = SpendingOptimizer.PlanOnly(new OptimizationInputs { Template = bought, SocialSecurity = Defaults, Paths = 60 });
            Assert.Equal(alone.Recommended, optimum.Recommended);
            Assert.Equal(alone.ClaimingAges, optimum.ClaimingAges);
            Assert.Equal(alone.VerifiedSurvivalRate, optimum.VerifiedSurvivalRate);

            // And the plan without it is the plain search's
            var plain = SpendingOptimizer.Optimize(new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 60 }).Optimum;
            Assert.Equal(plain.Recommended.SpendAtMidpoint, decision.SpendWithout);
            Assert.True(decision.MoneyLeftWithout > 0 && decision.MoneyLeftWith > 0);
        }

        [Fact]
        public void APoorRate_SuggestsNothing_AndKeepsThePlanWithoutAPurchase()
        {
            var optimum = SpendingOptimizer.Optimize(WithPurchase(1)).Optimum;
            var plain = SpendingOptimizer.Optimize(new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 60 }).Optimum;

            var decision = optimum.Purchase!;
            Assert.Equal(0, decision.Amount);
            Assert.Equal(0, decision.MonthlyPayment);
            Assert.Equal(decision.SpendWithout, decision.SpendWith);
            Assert.Equal(decision.MoneyLeftWithout, decision.MoneyLeftWith);
            Assert.Equal(plain.Recommended, optimum.Recommended);
            Assert.Equal(plain.ClaimingAges, optimum.ClaimingAges);
        }

        [Fact]
        public void WithPurchases_TheListenerHearsEveryStep_AndTheResultIsRepeatable()
        {
            var inputs = WithPurchase(700, paths: 40);
            var progress = new List<(int Completed, int Total)>();
            var listener = new OptimizationListener { StepDone = (completed, total) => { lock (progress) progress.Add((completed, total)); } };

            var reported = SpendingOptimizer.Optimize(inputs, listener, CancellationToken.None).Optimum;
            var again = SpendingOptimizer.Optimize(inputs).Optimum;

            // 9 claiming ages without a purchase, the screen, then 9 for each of the 2 finalists
            int total = SpendingOptimizer.TotalSteps(inputs);
            Assert.Equal(9 + 1 + 2 * 9, total);
            Assert.Equal(Enumerable.Range(1, total), progress.Select(p => p.Completed).Order());
            Assert.All(progress, p => Assert.Equal(total, p.Total));
            Assert.Equal(again, reported with { ClaimingAges = again.ClaimingAges });
            Assert.Equal(again.ClaimingAges, reported.ClaimingAges);
        }

        [Fact]
        public void AColaPurchase_StartsTenPercentLower_AndRisesTwoPercentEachJanuary()
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderCola: true);
            var template = Mixed();

            var bought = AnnuityPurchase.Apply(template, options, 400_000, cola: true);

            Assert.Equal(900_000, bought.InitialTaxableBalance);
            var annuity = Assert.Single(bought.Annuities);
            Assert.Equal(2_203.2, annuity.MonthlyPayment, 6); // 90% of the level 2,448
            Assert.Equal(Annuity.ColaIncrease, annuity.AnnualIncrease);
            Assert.Equal(0, annuity.Basis);
            // Every size, level and then with the COLA; level only without ConsiderCola
            var candidates = AnnuityPurchase.Candidates(template, options);
            Assert.Equal(18, candidates.Count);
            Assert.Equal(9, candidates.Count(c => c.Cola));
            Assert.All(AnnuityPurchase.Candidates(template, options with { ConsiderCola = false }), c => Assert.False(c.Cola));
        }

        [Fact]
        public void WithColasWeighed_AColaCanWin_AndThePlanIsThatPurchasesOwnSearch()
        {
            var level = WithPurchase(700);
            var inputs = new OptimizationInputs { Template = level.Template, SocialSecurity = level.SocialSecurity, Paths = level.Paths, Purchase = level.Purchase! with { ConsiderCola = true } };

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;
            var decision = optimum.Purchase!;

            // Still the screen plus two finalists: the best level SPIA and the best COLA one
            Assert.Equal(9 + 1 + 2 * 9, SpendingOptimizer.TotalSteps(inputs));
            Assert.Equal(18, decision.AmountsConsidered);
            // Over this household's 30 years of inflation the COLA's later payments win, and beat the best level purchase
            Assert.Equal(Annuity.ColaIncrease, decision.AnnualIncrease);
            Assert.True(decision.Amount > 0);
            Assert.Equal(630 * decision.Amount / 100_000, decision.MonthlyPayment, 6);
            Assert.True(decision.SpendWith > SpendingOptimizer.Optimize(level).Optimum.Purchase!.SpendWith);

            var bought = AnnuityPurchase.Apply(inputs.Template, inputs.Purchase!, decision.Amount, cola: true);
            var alone = SpendingOptimizer.PlanOnly(new OptimizationInputs { Template = bought, SocialSecurity = Defaults, Paths = 60 });
            Assert.Equal(alone.Recommended, optimum.Recommended);
            Assert.Equal(alone.VerifiedSurvivalRate, optimum.VerifiedSurvivalRate);
        }

        [Fact]
        public void AnAfterTaxPurchase_IsAPlannedOne_WhosePriceIsItsBasis_AndTheBalancesStay()
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderAfterTax: true);
            var template = Mixed(); // Brokerage $200,000 basis + $200,000 gain, Roth $50,000 + $50,000, 60 on the Retire On date

            var bought = AnnuityPurchase.Apply(template, options, 100_000, funding: AnnuityFunding.AfterTax);

            // Nothing is sold in advance: the engine pays it from Brokerage, then Roth, in each market (#159)
            Assert.Equal(template.InitialTaxableBalance, bought.InitialTaxableBalance);
            Assert.Equal(template.InitialBrokerageBasis, bought.InitialBrokerageBasis);
            Assert.Equal(template.InitialBrokerageUnrealizedGain, bought.InitialBrokerageUnrealizedGain);
            Assert.Equal(template.InitialRothBasis, bought.InitialRothBasis);
            Assert.Equal(template.InitialRothUnrealizedGain, bought.InitialRothUnrealizedGain);
            var annuity = Assert.Single(bought.Annuities);
            Assert.Equal(new PlannedPurchase(template.RetirementDate, PurchaseSource.AfterTax, 100_000), annuity.Purchase);
            Assert.Equal(100_000, annuity.Basis); // non-qualified: its price comes back tax-free
            Assert.Equal(612, annuity.MonthlyPayment, 6);
            // Tax Deferred money buys a qualified one
            var preTax = Assert.Single(AnnuityPurchase.Apply(template, options, 400_000).Annuities);
            Assert.Equal(PurchaseSource.TaxDeferred, preTax.Purchase.Source);
            Assert.Equal(0, preTax.Basis);
        }

        [Fact]
        public void AfterTaxSizes_ReachBrokerageLessItsTaxRoom_PlusTheRothItCanReach()
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderAfterTax: true);
            var template = Mixed();
            template.InitialRothUnrealizedGain = 100_000;

            // At 60: Brokerage's $400,000 less room for 20% of its $200,000 gain ($360,000), plus all of Roth ($150,000)
            Assert.Equal(Enumerable.Range(1, 5).Select(k => k * 100_000.0), AnnuityPurchase.AfterTaxAmounts(template, options));
            // At 56 only Roth's $50,000 basis can pay: $410,000
            var young = Mixed();
            young.InitialRothUnrealizedGain = 100_000;
            young.Birthdate = new DateOnly(1970, 1, 1);
            Assert.Equal(Enumerable.Range(1, 4).Select(k => k * 100_000.0), AnnuityPurchase.AfterTaxAmounts(young, options));
        }

        [Fact]
        public void TheLargestAfterTaxSize_IsBoughtInFullByTheEngine_BrokerageThenRoth()
        {
            // A flat 4% market: the $500,000 size is bought in full right after the first year's return, Brokerage paying
            // what its tax room allows and Roth the rest
            var template = Template(0.04, 0);
            template.Iterations = 1;
            template.Withdrawal = 40_000;
            template.InitialRothUnrealizedGain = 100_000;
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderAfterTax: true);
            Assert.Equal(500_000, AnnuityPurchase.AfterTaxAmounts(template, options)[^1]);
            var bought = AnnuityPurchase.Apply(template, options, 500_000, funding: AnnuityFunding.AfterTax);

            var first = MonteCarloEngine.Run(bought).Result.Runs[0].Years[0];

            Assert.Equal(1, first.AnnuityPurchaseShareEach[0], 9);
            Assert.True(first.AnnuityPurchaseFromRoth > 0);
        }

        [Fact]
        public void WithAfterTaxMoneyWeighed_EachKindIsAFinalist_AndThePlanIsThatPurchasesOwnSearch()
        {
            var level = WithPurchase(700);
            var inputs = new OptimizationInputs
            {
                Template = level.Template, SocialSecurity = level.SocialSecurity, Paths = level.Paths,
                Purchase = level.Purchase! with { ConsiderCola = true, ConsiderAfterTax = true }
            };

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;
            var decision = optimum.Purchase!;

            // The screen, then the best of each kind: level or COLA, Tax Deferred or after-tax money
            Assert.Equal(9 + 1 + 4 * 9, SpendingOptimizer.TotalSteps(inputs));
            Assert.Equal(9 + 1 + 2 * 9, SpendingOptimizer.TotalSteps(new OptimizationInputs
            {
                Template = level.Template, SocialSecurity = level.SocialSecurity, Paths = level.Paths,
                Purchase = level.Purchase! with { ConsiderAfterTax = true }
            }));
            Assert.Equal(2 * (9 + 4), decision.AmountsConsidered);
            Assert.True(decision.Amount > 0);
            Assert.NotNull(decision.Funding);

            var bought = AnnuityPurchase.Apply(inputs.Template, inputs.Purchase!, decision.Amount, decision.AnnualIncrease > 0, decision.Funding.Value);
            var alone = SpendingOptimizer.PlanOnly(new OptimizationInputs { Template = bought, SocialSecurity = Defaults, Paths = 60 });
            Assert.Equal(alone.Recommended, optimum.Recommended);
            Assert.Equal(alone.VerifiedSurvivalRate, optimum.VerifiedSurvivalRate);
        }

        // --- Optimize Social Security: the best claiming age at a fixed spend ---

        [Fact]
        public void BestClaim_IsTheBirthdayWhereTheMostPathsSurvive_AndCountsTheCurrentClaimOnTheSamePaths()
        {
            var template = Mixed();
            template.SocialSecurityStartDate = template.Birthdate.AddYears(62);
            template.SocialSecurityMonthlyAmount = Defaults.MonthlyBenefitAtAge(62);
            // A spend some markets survive and some don't, so the start date matters
            double spend = SpendingOptimizer.Optimize(new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 60 }).Optimum.Recommended.SpendAtMidpoint;

            var choice = SocialSecurityOptimizer.BestClaim(template, Defaults, spend, paths: 60);

            Assert.Equal(60, choice.Paths);
            Assert.Equal(SpendingOptimizer.ClaimingAges, choice.ByAge.Select(c => c.Age));
            Assert.All(choice.ByAge, c => Assert.Equal(template.Birthdate.AddYears(c.Age), c.StartDate));
            Assert.All(choice.ByAge, c => Assert.Equal(Defaults.MonthlyBenefitAtAge(c.Age), c.MonthlyBenefit));
            // The best is the most survivors (ties: more money left, then earlier)
            Assert.Equal(choice.ByAge.Max(c => c.Survivors), choice.Best.Survivors);
            Assert.Contains(choice.Best, choice.ByAge);
            // Each age's count is its own paths at that spend, with the order and conversion line it reports
            var market = PathSimulator.SeededPaths(template, 60);
            var simulator = new PathSimulator(template, choice.Best.StartDate, choice.Best.MonthlyBenefit,
                choice.Best.WithdrawalStrategy, choice.Best.RothConversionTarget, market);
            Assert.Equal(choice.Best.Survivors, Enumerable.Range(0, 60).Count(path => simulator.Survives(spend, path)));
            Assert.Equal(choice.Best.Survivors / 60.0, choice.Best.SurvivalRate, 9);
            // The current claim (at 62, the curve's 62 amount) on the same paths is the 62 row
            Assert.Equal(choice.ByAge[0].Survivors, choice.Current.Survivors);
            Assert.Equal(choice.Best.Survivors > choice.Current.Survivors, choice.Improves);
        }

        // --- While a job pays: only the claiming ages after it ends, or at 67 or later ---

        private static SimulationParameters Working(DateOnly lastDay, double monthlyGross = 10_000)
        {
            var template = Mixed();
            template.Employment = new Employment(monthlyGross, template.RetirementDate, lastDay);
            return template;
        }

        [Theory]
        [InlineData(64, 0, 64)]   // the job ends on the 64th birthday: 64 is weighed
        [InlineData(63, 1, 64)]   // a day after the 63rd birthday: 63 isn't
        [InlineData(63, -1, 63)]  // a day before it: 63 is
        [InlineData(69, 0, 67)]   // working past 67: 67 and later anyway
        [InlineData(75, 0, 67)]   // past 70: the same
        public void AgesWeighed_WhileWorking_AreTheBirthdaysOnOrAfterTheJobsEnd_Or67AndLater(int endAge, int days, int firstAge)
        {
            var template = Working(new DateOnly(1966, 1, 1).AddYears(endAge).AddDays(days));

            Assert.Equal(Enumerable.Range(firstAge, 71 - firstAge), SpendingOptimizer.AgesWeighed(template));
            Assert.Equal(Enumerable.Range(62, firstAge - 62), SpendingOptimizer.NotWeighed(template, Defaults).Select(a => a.Age));
        }

        [Fact]
        public void AgesWeighed_WithoutAJob_AreEveryBirthdayFrom62To70()
        {
            Assert.Equal(SpendingOptimizer.ClaimingAges, SpendingOptimizer.AgesWeighed(Mixed()));
            Assert.Empty(SpendingOptimizer.NotWeighed(Mixed(), Defaults));
        }

        [Fact]
        public void WithAJob_TheOptimizerWeighsOnlyTheAgesAfterIt_AndCanSpendMore()
        {
            var template = Working(new DateOnly(2030, 1, 1)); // the 64th birthday
            var inputs = new OptimizationInputs { Template = template, SocialSecurity = Defaults, Paths = 40 };
            int completed = 0;
            var gate = new object();
            var listener = new OptimizationListener { StepDone = (done, _) => { lock (gate) completed = Math.Max(completed, done); } };

            var optimum = SpendingOptimizer.Optimize(inputs, listener, CancellationToken.None).Optimum;
            var without = SpendingOptimizer.Optimize(new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 40 }).Optimum;

            Assert.Equal(Enumerable.Range(64, 7), optimum.ClaimingAges.Select(c => c.Age));
            Assert.InRange(optimum.Recommended.Age, 64, 70);
            Assert.Equal(new[] { 62, 63 }, optimum.NotWeighed.Select(a => a.Age));
            Assert.All(optimum.NotWeighed, a => Assert.Equal(template.Birthdate.AddYears(a.Age), a.StartDate));
            Assert.All(optimum.NotWeighed, a => Assert.Equal(Defaults.MonthlyBenefitAtAge(a.Age), a.MonthlyBenefit));
            Assert.Equal(7, SpendingOptimizer.TotalSteps(inputs));
            Assert.Equal(SpendingOptimizer.TotalSteps(inputs), completed);
            // Four years of pay ($120,000 a year gross) leave more to spend over the plan
            Assert.True(optimum.Recommended.SpendAtMidpoint > without.Recommended.SpendAtMidpoint,
                $"{optimum.Recommended.SpendAtMidpoint} with the job, {without.Recommended.SpendAtMidpoint} without");
            Assert.Empty(without.NotWeighed);
        }

        // The engine's Roth contributions in the working years reach the search: switching them off changes what it finds
        [Fact]
        public void WithAJob_TheSearchCountsTheRothContributions()
        {
            var on = Working(new DateOnly(2030, 1, 1));
            var off = Working(new DateOnly(2030, 1, 1));
            off.RothContributions = RothContributionRule.None;

            var withContributions = SpendingOptimizer.Optimize(new OptimizationInputs { Template = on, SocialSecurity = Defaults, Paths = 40 }).Optimum;
            var without = SpendingOptimizer.Optimize(new OptimizationInputs { Template = off, SocialSecurity = Defaults, Paths = 40 }).Optimum;

            Assert.NotEqual(
                without.ClaimingAges.Select(c => (c.SpendAt85, c.SpendAtMidpoint, c.SpendAt80)),
                withContributions.ClaimingAges.Select(c => (c.SpendAt85, c.SpendAtMidpoint, c.SpendAt80)));
        }

        [Fact]
        public void BestClaim_WhileWorking_NeverPicksAnAgeBeforeTheJobEnds()
        {
            var template = Working(new DateOnly(2031, 1, 1)); // the 65th birthday
            template.SocialSecurityStartDate = template.Birthdate.AddYears(67);
            template.SocialSecurityMonthlyAmount = Defaults.MonthlyBenefitAtAge(67);
            double spend = SpendingOptimizer.Optimize(new OptimizationInputs { Template = template, SocialSecurity = Defaults, Paths = 40 }).Optimum.Recommended.SpendAtMidpoint;

            var choice = SocialSecurityOptimizer.BestClaim(template, Defaults, spend, paths: 40);

            Assert.Equal(Enumerable.Range(65, 6), choice.ByAge.Select(c => c.Age));
            Assert.InRange(choice.Best.Age, 65, 70);
        }

        // --- Reporting progress and cancelling ---

        [Fact]
        public void Listener_HearsEveryClaimingAge_AndTheResultIsUnchanged()
        {
            var inputs = new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 40 };
            var progress = new List<(int Completed, int Total)>();
            var listener = new OptimizationListener
            {
                StepDone = (completed, total) => { lock (progress) progress.Add((completed, total)); }
            };

            var reported = SpendingOptimizer.Optimize(inputs, listener, CancellationToken.None);
            var plain = SpendingOptimizer.Optimize(inputs);

            // Every claiming age, each count exactly once, against the right total
            int total = SpendingOptimizer.ClaimingAges.Count;
            Assert.Equal(Enumerable.Range(1, total), progress.Select(p => p.Completed).Order());
            Assert.All(progress, p => Assert.Equal(total, p.Total));

            // Reporting doesn't change the answer
            Assert.Equal(plain.Optimum.Recommended, reported.Optimum.Recommended);
            Assert.Equal(plain.Optimum.VerifiedSurvivalRate, reported.Optimum.VerifiedSurvivalRate);
            Assert.Equal(plain.Optimum.ClaimingAges, reported.Optimum.ClaimingAges);
            Assert.Equal(plain.BenefitByAge, reported.BenefitByAge);
        }

        [Fact]
        public void Optimize_WithACancelledToken_Throws()
        {
            var inputs = new OptimizationInputs { Template = Volatile(), SocialSecurity = Defaults, Paths = 40 };

            Assert.ThrowsAny<OperationCanceledException>(() => SpendingOptimizer.Optimize(inputs, null, new CancellationToken(canceled: true)));
        }

        [Fact]
        public void Optimize_CancelledMidRun_StopsTheClaimingAgesStillRunning()
        {
            // Every claiming age at full size: far more work than finishes between the cancel and the next path check
            var inputs = new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults };
            using var cancel = new CancellationTokenSource();
            int completed = 0;
            var listener = new OptimizationListener
            {
                StepDone = (done, _) =>
                {
                    Interlocked.Increment(ref completed);
                    cancel.Cancel();
                }
            };

            Assert.ThrowsAny<OperationCanceledException>(() => SpendingOptimizer.Optimize(inputs, listener, cancel.Token));
            // Only claiming ages that were already finishing when the first one did can still report
            Assert.InRange(completed, 1, Environment.ProcessorCount);
        }

        [Fact]
        public void ParametersCopy_CopiesEverySettableProperty()
        {
            var original = Flat();
            // Give every settable property a non-default value, so a property the copy forgets shows up.
            foreach (var property in typeof(SimulationParameters).GetProperties().Where(p => p.CanWrite))
            {
                object value = property.PropertyType switch
                {
                    var t when t == typeof(int) => 7,
                    var t when t == typeof(double) => 7.5,
                    var t when t == typeof(bool) => true,
                    var t when t == typeof(DateOnly) => new DateOnly(2031, 3, 4),
                    var t when t == typeof(string) => "copied",
                    var t when t == typeof(WithdrawalStrategy) => WithdrawalStrategy.TaxOptimized,
                    var t when t == typeof(ConversionTaxFunding) => ConversionTaxFunding.BridgeAware,
                    var t when t == typeof(RothContributionRule) => RothContributionRule.None,
                    var t when t == typeof(RothConversionTarget) => RothConversionTarget.Bracket24,
                    var t when t == typeof(FilingStatus) => FilingStatus.MarriedJoint,
                    var t when t == typeof(AssetMix) => new AssetMix { StockWeight = 0.7, StockMean = 0.07 },
                    var t when t == typeof(IReadOnlyList<Annuity>) => new List<Annuity> { new() { MonthlyPayment = 2_600, Basis = 400_000, Purchase = new(new DateOnly(2028, 1, 1), PurchaseSource.AfterTax, 400_000) } },
                    var t when t == typeof(IReadOnlyList<MoneyArrival>) => new List<MoneyArrival> { new(300_000, 3, MoneyKind.TaxDeferred) },
                    var t when t == typeof(IReadOnlyList<SpendingEvent>) => new List<SpendingEvent> { new(new DateOnly(2031, 3, 4), -6_000, true) },
                    var t when t == typeof(Employment) => new Employment(9_000, new DateOnly(2027, 1, 1), new DateOnly(2030, 6, 30)),
                    var t when t == typeof(IReadOnlyList<WorkPeriod>) => new List<WorkPeriod> { new(new DateOnly(2032, 1, 1), new DateOnly(2034, 12, 31)) },
                    var t => throw new InvalidOperationException($"Add a test value for {t.Name} ({property.Name})")
                };
                property.SetValue(original, value);
            }

            var copy = ParametersCopy.Of(original);

            foreach (var property in typeof(SimulationParameters).GetProperties().Where(p => p.CanWrite))
                Assert.True(SameValue(property.GetValue(original), property.GetValue(copy)), $"{property.Name} was not copied");
        }

        // Lists compare by their items (the copy may share the list or copy it)
        private static bool SameValue(object? a, object? b) =>
            a is System.Collections.IEnumerable x && b is System.Collections.IEnumerable y && a is not string
                ? x.Cast<object>().SequenceEqual(y.Cast<object>())
                : Equals(a, b);

        // --- Annuity purchases after money arrives, from the account it landed in ---

        // Mixed() with money arriving: a purchase after it is priced at `rate` per $100,000 (null: none), and the Retire On
        // purchase at `retireRate` (0: none, so only the arrival's stage runs)
        private static OptimizationInputs WithArrival(
            double amount, int year, MoneyKind kind, double? rate, bool cola = false, double retireRate = 0, int paths = 60)
        {
            var template = Mixed();
            template.MoneyArrivals = [new MoneyArrival(amount, year, kind)];
            return new OptimizationInputs
            {
                Template = template,
                SocialSecurity = Defaults,
                Paths = paths,
                Purchase = new AnnuityPurchaseOptions(retireRate, "2026-10-01", ConsiderCola: cola, ConsiderAfterTax: true, ArrivalRates: [rate])
            };
        }

        [Fact]
        public void ArrivalOpportunities_AreTheArrivalsThatCanBuy_InDateOrder_UpToEachRowsAmount()
        {
            var template = Mixed(); // retires 2026-01-01 for 30 years: the plan ends 2056-01-01
            template.MoneyArrivals =
            [
                new MoneyArrival(500_000, 12, MoneyKind.AfterTax),
                new MoneyArrival(300_000, 5, MoneyKind.TaxDeferred),
                new MoneyArrival(50_000, 3, MoneyKind.AfterTax) // less than one $100,000 step
            ];
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderCola: true, ArrivalRates: [700, 650, 700]);

            var opportunities = AnnuityPurchase.ArrivalOpportunities(template, options);

            Assert.Equal(
                [
                    new ArrivalOpportunity(1, new DateOnly(2032, 1, 1), 650, 300_000, AnnuityFunding.TaxDeferred),
                    new ArrivalOpportunity(0, new DateOnly(2039, 1, 1), 700, 500_000, AnnuityFunding.AfterTax)
                ],
                opportunities);

            // No rate (null, 0 or missing), and no arrival rates at all, mean no purchase after that money
            Assert.Equal([1], AnnuityPurchase.ArrivalOpportunities(template, options with { ArrivalRates = [null, 650, 700] }).Select(o => o.ArrivalIndex));
            Assert.Equal([0], AnnuityPurchase.ArrivalOpportunities(template, options with { ArrivalRates = [700, 0] }).Select(o => o.ArrivalIndex));
            Assert.Equal([0], AnnuityPurchase.ArrivalOpportunities(template, options with { ArrivalRates = [700] }).Select(o => o.ArrivalIndex));
            Assert.Empty(AnnuityPurchase.ArrivalOpportunities(template, options with { ArrivalRates = null }));

            // Money arriving in the plan's last model year buys on the day it ends: too late. The year before is in time.
            var late = Mixed();
            late.MoneyArrivals = [new MoneyArrival(500_000, 29), new MoneyArrival(500_000, 28)];
            Assert.Equal([1], AnnuityPurchase.ArrivalOpportunities(late, options with { ArrivalRates = [700, 700] }).Select(o => o.ArrivalIndex));

            // Every $100,000 step of the row, level and then with the COLA, paid the opportunity's way
            var candidates = AnnuityPurchase.ArrivalCandidates(opportunities[1], options);
            Assert.Equal(Enumerable.Range(1, 5).Select(k => k * 100_000.0).Concat(Enumerable.Range(1, 5).Select(k => k * 100_000.0)), candidates.Select(c => c.Amount));
            Assert.Equal(5, candidates.Count(c => c.Cola));
            Assert.All(candidates, c => Assert.Equal(AnnuityFunding.AfterTax, c.Funding));
            Assert.All(AnnuityPurchase.ArrivalCandidates(opportunities[1], options with { ConsiderCola = false }), c => Assert.False(c.Cola));
        }

        // --- A scenario's own planned purchases (#151): Optimize sizes its purchases from the money they leave ---

        // A planned SPIA from `source` at `price` on `date`, paying $1,000 a month from then
        private static Annuity Planned(PurchaseSource source, double price, DateOnly date) => new()
        {
            MonthlyPayment = 1_000, FirstPayment = date, Basis = source == PurchaseSource.TaxDeferred ? 0 : price,
            Purchase = new PlannedPurchase(date, source, price)
        };

        [Fact]
        public void Sizes_BesideAPlannedTaxDeferredPurchase_LeaveItsPrice()
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01");
            var template = Mixed(); // $900,000 Tax Deferred
            var planned = Planned(PurchaseSource.TaxDeferred, 400_000, new DateOnly(2029, 1, 1));
            template.Annuities = [planned];

            // Only the $500,000 the planned purchase doesn't need
            Assert.Equal(Enumerable.Range(1, 5).Select(k => k * 100_000.0), AnnuityPurchase.Amounts(template, options));
            Assert.Equal(5, AnnuityPurchase.Candidates(template, options).Count(c => c.Funding == AnnuityFunding.TaxDeferred));

            // A purchase is added beside it, the balance unchanged, and the planned purchase stays as it was
            var bought = AnnuityPurchase.Apply(template, options, 500_000);
            Assert.Equal(900_000, bought.InitialTaxableBalance);
            Assert.Same(planned, bought.Annuities[0]);
            Assert.Equal(2, bought.Annuities.Count);
        }

        [Fact]
        public void AnAfterTaxPurchase_LeavesWhatPlannedAfterTaxPurchasesNeed_BrokerageFirst_ThenRoth()
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderAfterTax: true);
            // Brokerage $200,000 basis + $200,000 gain, Roth $50,000 + $50,000, 60 on the Retire On date. A planned $300,000
            // of after-tax money takes three quarters of Brokerage's basis and gain.
            var template = Mixed();
            template.Annuities = [Planned(PurchaseSource.AfterTax, 300_000, new DateOnly(2029, 1, 1))];
            var free = AnnuityPurchase.SetAside(template).Free;
            Assert.Equal(50_000, free.InitialBrokerageBasis, 6);
            Assert.Equal(50_000, free.InitialBrokerageUnrealizedGain, 6);
            Assert.Equal(50_000, free.InitialRothBasis);
            Assert.Equal(50_000, free.InitialRothUnrealizedGain);
            // Brokerage's $100,000 less room for 20% of its $50,000 gain, plus all of Roth: $190,000, one size
            Assert.Equal(new[] { 100_000.0 }, AnnuityPurchase.AfterTaxAmounts(template, options));

            // More than Brokerage holds: Roth pays the rest, its gains first from 59½ on the purchase date (63 on 2029-01-01)
            var large = Mixed();
            large.Annuities = [Planned(PurchaseSource.AfterTax, 450_000, new DateOnly(2029, 1, 1))];
            var largeFree = AnnuityPurchase.SetAside(large).Free;
            Assert.Equal(0, largeFree.InitialBrokerageBasis + largeFree.InitialBrokerageUnrealizedGain, 6);
            Assert.Equal(50_000, largeFree.InitialRothBasis, 6);
            Assert.Equal(0, largeFree.InitialRothUnrealizedGain, 6);

            // ... and its basis first before 59½: born 1970, 59 on 2029-01-01
            var young = Mixed();
            young.Birthdate = new DateOnly(1970, 1, 1);
            young.Annuities = [Planned(PurchaseSource.AfterTax, 430_000, new DateOnly(2029, 1, 1))];
            var youngFree = AnnuityPurchase.SetAside(young).Free;
            Assert.Equal(20_000, youngFree.InitialRothBasis, 6);
            Assert.Equal(50_000, youngFree.InitialRothUnrealizedGain, 6);

            // A purchase is added beside it; the real balances stay
            var bought = AnnuityPurchase.Apply(template, options, 100_000, funding: AnnuityFunding.AfterTax);
            Assert.Equal(template.InitialBrokerageBasis, bought.InitialBrokerageBasis);
            Assert.Equal(2, bought.Annuities.Count);
        }

        [Fact]
        public void SetAside_CountsMoneyArrivingBeforeThePlannedDate()
        {
            // Tax Deferred $300,000, $500,000 more rolled over at the end of year 3 (2029), and a planned $600,000 from Tax
            // Deferred in year 5: the rollover pays $500,000 of it first, so $100,000 of today's balance is set aside
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ArrivalRates: [700]);
            var template = Mixed();
            template.InitialTaxableBalance = 300_000;
            template.MoneyArrivals = [new MoneyArrival(500_000, 3, MoneyKind.TaxDeferred)];
            template.Annuities = [Planned(PurchaseSource.TaxDeferred, 600_000, new DateOnly(2031, 6, 1))];

            Assert.Equal(new[] { 100_000.0, 200_000 }, AnnuityPurchase.Amounts(template, options));
            // The rollover is all spoken for, so there's nothing left to buy with after it arrives
            Assert.Empty(AnnuityPurchase.ArrivalOpportunities(template, options));

            // Money arriving after the planned date doesn't help it: today's balance pays it all
            var late = Mixed();
            late.InitialTaxableBalance = 300_000;
            late.MoneyArrivals = [new MoneyArrival(500_000, 6, MoneyKind.TaxDeferred)];
            late.Annuities = [Planned(PurchaseSource.TaxDeferred, 200_000, new DateOnly(2031, 6, 1))];
            Assert.Equal(new[] { 100_000.0 }, AnnuityPurchase.Amounts(late, options));
            Assert.Equal(500_000, Assert.Single(AnnuityPurchase.ArrivalOpportunities(late, options)).Available);
        }

        [Fact]
        public void ArrivalOpportunities_LeaveAPlannedPurchasesShare()
        {
            // $500,000 after-tax arriving in year 12, bought with from 2039-01-01, and a planned $250,000 of after-tax money
            // that day: the arrival pays for the planned purchase first, so $250,000 of it is left to buy with
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderCola: true, ArrivalRates: [700]);
            var template = Mixed();
            template.MoneyArrivals = [new MoneyArrival(500_000, 12)];
            template.Annuities = [Planned(PurchaseSource.AfterTax, 250_000, new DateOnly(2039, 1, 1))];

            var opportunity = Assert.Single(AnnuityPurchase.ArrivalOpportunities(template, options));
            Assert.Equal(250_000, opportunity.Available);
            Assert.Equal(new[] { 100_000.0, 200_000 }, AnnuityPurchase.ArrivalCandidates(opportunity, options).Where(c => !c.Cola).Select(c => c.Amount));
            // Today's Brokerage isn't touched by it
            Assert.Equal(4, AnnuityPurchase.AfterTaxAmounts(template, options with { ConsiderAfterTax = true }).Count);
        }

        [Fact]
        public void PlannedPurchasesNeedingTheWholeAccount_LeaveNoSizesFromIt()
        {
            // $900,000 Tax Deferred and $1,200,000 of planned purchases from it: nothing is free, and nothing is negative
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderCola: true, ConsiderAfterTax: true);
            var template = Mixed();
            template.Annuities =
            [
                Planned(PurchaseSource.TaxDeferred, 900_000, new DateOnly(2028, 1, 1)),
                Planned(PurchaseSource.TaxDeferred, 300_000, new DateOnly(2030, 1, 1))
            ];

            Assert.Empty(AnnuityPurchase.Amounts(template, options));
            Assert.DoesNotContain(AnnuityPurchase.Candidates(template, options), c => c.Funding == AnnuityFunding.TaxDeferred);
            // After-tax money is still there to buy with
            Assert.Equal(4, AnnuityPurchase.AfterTaxAmounts(template, options).Count);
        }

        [Fact]
        public void WithoutAnnuities_NothingIsSetAside()
        {
            var plain = Mixed();
            plain.MoneyArrivals = [new MoneyArrival(500_000, 4, MoneyKind.TaxDeferred)];

            var money = AnnuityPurchase.SetAside(plain);

            Assert.Same(plain, money.Free);
            Assert.Equal(new[] { 0.0 }, money.FromArrival);
        }

        // --- Keep or replace each planned purchase (#151) ---

        // Mixed() holding `annuities`, with purchases at `retireRate` on the Retire On date (0: none) and after money
        // arrives at `arrivalRates`
        private static OptimizationInputs WithPlanned(
            double retireRate, IReadOnlyList<Annuity> annuities, bool cola = false, bool afterTax = false,
            IReadOnlyList<MoneyArrival>? arrivals = null, IReadOnlyList<double?>? arrivalRates = null, int paths = 60)
        {
            var template = Mixed();
            template.Annuities = [.. annuities];
            template.MoneyArrivals = arrivals is null ? [] : [.. arrivals];
            return new OptimizationInputs
            {
                Template = template,
                SocialSecurity = Defaults,
                Paths = paths,
                Purchase = new AnnuityPurchaseOptions(retireRate, "2026-10-01", ConsiderCola: cola, ConsiderAfterTax: afterTax, ArrivalRates: arrivalRates)
            };
        }

        private static IReadOnlyList<int> ReplacedIndexes(SpendOptimum optimum) =>
            optimum.ReplacedPurchases?.Select(r => r.AnnuityIndex).ToList() ?? [];

        // A planned Tax Deferred purchase paying $100 a month per $100,000 (far below today's 612), and one paying $1,500
        private static Annuity PoorTaxDeferred(DateOnly date, double price = 400_000) =>
            Planned(PurchaseSource.TaxDeferred, price, date) with { MonthlyPayment = price / 100_000 * 100 };
        private static Annuity GoodTaxDeferred(DateOnly date, double price = 400_000) =>
            Planned(PurchaseSource.TaxDeferred, price, date) with { MonthlyPayment = price / 100_000 * 1_500 };

        [Fact]
        public void APlannedPurchaseAtAPoorRate_IsReplaced()
        {
            var inputs = WithPlanned(612, [PoorTaxDeferred(new DateOnly(2029, 1, 1))]);

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            var replaced = Assert.Single(optimum.ReplacedPurchases!);
            Assert.Equal(0, replaced.AnnuityIndex);
            Assert.True(replaced.SpendIfReplaced > replaced.SpendIfKept);
            Assert.Equal(replaced.SpendIfReplaced, optimum.Recommended.SpendAtMidpoint);
        }

        [Fact]
        public void APlannedPurchaseAtAGoodRate_IsKept()
        {
            var inputs = WithPlanned(612, [GoodTaxDeferred(new DateOnly(2029, 1, 1))]);

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Null(optimum.ReplacedPurchases);
            // and Optimize's own Tax Deferred purchase fits beside it
            Assert.True((optimum.Purchase is { Funding: AnnuityFunding.TaxDeferred } bought ? bought.Amount : 0) <= 500_000);
        }

        [Fact]
        public void ReplacingWithNothing_RemovesIt()
        {
            // No rate today and no money arriving: nothing to buy in its place, and the plan still spends more without it
            var inputs = WithPlanned(0, [PoorTaxDeferred(new DateOnly(2029, 1, 1))]);

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Equal([0], ReplacedIndexes(optimum));
            Assert.Empty(optimum.Purchases);
            // It's the plan without any annuity
            var none = Mixed();
            var alone = SpendingOptimizer.Optimize(new OptimizationInputs { Template = none, SocialSecurity = Defaults, Paths = 60 }).Optimum;
            Assert.Equal(alone.Recommended.SpendAtMidpoint, optimum.Recommended.SpendAtMidpoint);
        }

        [Fact]
        public void ReplaceWins_OnlyOnAStrictlyHigherSpend()
        {
            SpendOptimum At(double spend) => new(
                new ClaimingAgeResult(67, new DateOnly(2033, 1, 1), 3_900, 0, spend, spend, spend, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12),
                0.825, []);

            Assert.False(SpendingOptimizer.ReplaceWins(At(80_000), At(80_000))); // a tie keeps it (QB)
            Assert.False(SpendingOptimizer.ReplaceWins(At(80_000), At(79_900)));
            Assert.True(SpendingOptimizer.ReplaceWins(At(80_000), At(80_100)));
        }

        [Fact]
        public void SeveralPlannedPurchases_AreDecidedOneAtATimeByDate()
        {
            // The later one first in the list: decided second
            var inputs = WithPlanned(0, [PoorTaxDeferred(new DateOnly(2032, 1, 1), 200_000), PoorTaxDeferred(new DateOnly(2029, 1, 1), 200_000)]);

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Equal([1, 0], ReplacedIndexes(optimum));
            // Each check starts from the plan the last one kept: the second's "kept" is the first's "replaced"
            Assert.Equal(optimum.ReplacedPurchases![0].SpendIfReplaced, optimum.ReplacedPurchases[1].SpendIfKept);
        }

        [Fact]
        public void PlannedAfterTaxPurchases_AreKeptOrReplaced()
        {
            // A poor after-tax purchase ($100 a month per $100,000) and a generous one ($2,500 per $100,000), both at 63
            var poor = Planned(PurchaseSource.AfterTax, 200_000, new DateOnly(2029, 1, 1)) with { MonthlyPayment = 200 };
            var generous = Planned(PurchaseSource.AfterTax, 60_000, new DateOnly(2029, 1, 1)) with { MonthlyPayment = 1_500 };
            var inputs = WithPlanned(612, [poor, generous], afterTax: true);

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Equal([0], ReplacedIndexes(optimum));
        }

        [Fact]
        public void APlannedPurchaseBesideMoneyArriving_IsKeptOrReplaced()
        {
            // $500,000 after-tax arriving in year 3 (bought with from 2030-01-01) and a planned $300,000 of after-tax money then
            List<MoneyArrival> arrivals = [new MoneyArrival(500_000, 3)];
            var date = new DateOnly(2030, 1, 1);

            var poor = SpendingOptimizer.Optimize(WithPlanned(0,
                [Planned(PurchaseSource.AfterTax, 300_000, date) with { MonthlyPayment = 300 }], arrivals: arrivals, arrivalRates: [700])).Optimum;
            Assert.Equal([0], ReplacedIndexes(poor));
            Assert.All(poor.ArrivalPurchases, bought => Assert.True(bought.Amount <= 500_000));

            var good = SpendingOptimizer.Optimize(WithPlanned(0,
                [Planned(PurchaseSource.AfterTax, 300_000, date) with { MonthlyPayment = 4_500 }], arrivals: arrivals, arrivalRates: [700])).Optimum;
            Assert.Null(good.ReplacedPurchases);
            // Kept: Optimize buys only with the $200,000 the planned purchase leaves
            Assert.All(good.ArrivalPurchases, bought => Assert.True(bought.Amount <= 200_000));
        }

        [Fact]
        public void ThreeAnnuities_ReplacingOneFreesASlotForOptimizesOwn()
        {
            // Two generous planned purchases and one poor one: the plan is full, but replacing the poor one leaves room for one
            var inputs = WithPlanned(700,
            [
                GoodTaxDeferred(new DateOnly(2026, 1, 1), 300_000),
                GoodTaxDeferred(new DateOnly(2026, 1, 1), 300_000),
                PoorTaxDeferred(new DateOnly(2029, 1, 1), 200_000)
            ]);
            Assert.True(SpendingOptimizer.TotalSteps(inputs) > SpendingOptimizer.ClaimingAges.Count);

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Equal([2], ReplacedIndexes(optimum));
            Assert.Single(optimum.Purchases);
        }

        [Fact]
        public void TotalSteps_CountTheReplaceChecks_AndTheListenerHearsExactlyThatMany()
        {
            List<MoneyArrival> arrivals = [new MoneyArrival(500_000, 5)];
            var inputs = WithPlanned(612, [PoorTaxDeferred(new DateOnly(2029, 1, 1))], cola: true, afterTax: true, arrivals: arrivals, arrivalRates: [700], paths: 30);
            var unplanned = WithPlanned(612, [], cola: true, afterTax: true, arrivals: arrivals, arrivalRates: [700], paths: 30);
            int ages = SpendingOptimizer.ClaimingAges.Count;
            int bound = SpendingOptimizer.TotalSteps(unplanned) - ages; // the most purchase steps any search can take

            // The plan without purchases, the search keeping the planned purchase, and one check without it
            Assert.Equal(ages + bound + (ages + bound), SpendingOptimizer.TotalSteps(inputs));
            Assert.Equal(SpendingOptimizer.TotalSteps(inputs), Heard(inputs));

            // Choosing the mix too: 2T + A + 2, all heard (smaller, so it runs quickly)
            var small = WithPlanned(612, [PoorTaxDeferred(new DateOnly(2029, 1, 1))], paths: 30);
            var ticked = Ticked(small);
            int t = SpendingOptimizer.TotalSteps(small);
            Assert.Equal(2 * t + ages + 2, SpendingOptimizer.TotalSteps(ticked));
            Assert.Equal(SpendingOptimizer.TotalSteps(ticked), Heard(ticked));

            static int Heard(OptimizationInputs inputs)
            {
                int calls = 0, last = 0, total = 0;
                var listener = new OptimizationListener
                {
                    StepDone = (done, of) => { Interlocked.Increment(ref calls); InterlockedMax(ref last, done); total = of; }
                };
                SpendingOptimizer.Optimize(inputs, listener, CancellationToken.None);
                Assert.Equal(calls, last);
                Assert.Equal(total, calls);
                return calls;
            }
        }

        private static void InterlockedMax(ref int target, int value)
        {
            int seen;
            while ((seen = System.Threading.Volatile.Read(ref target)) < value && Interlocked.CompareExchange(ref target, value, seen) != seen) { }
        }

        [Fact]
        public void WithoutPlannedPurchases_TotalStepsAreUnchanged()
        {
            // No annuity: 9 ages, a screen and 9 for each of 4 kinds on the Retire On date, and a screen and 9 for each of 2
            // kinds after the money arrives - the count before #151
            var none = WithPlanned(612, [], cola: true, afterTax: true, arrivals: [new MoneyArrival(500_000, 5)], arrivalRates: [700]);

            Assert.Equal(9 * 5 + 1 + (1 + 9 * 2), SpendingOptimizer.TotalSteps(none));
            Assert.Equal(9 * 5 + 1 + (1 + 9 * 2), SpendingOptimizer.TotalSteps(Ticked(none)) - SpendingOptimizer.TotalSteps(none) - 9 - 2);
        }

        [Fact]
        public void RegressionScenario_ThePlanBuysEachKeptPurchaseInSomeMarkets()
        {
            // The scenario of #151: the runner's defaults (born 1969-07-07, retiring 2027-01-01 for 40 years, $1,000,000 Tax
            // Deferred, $1,000,000 after-tax arriving in year 10) and a planned $400,000 Tax Deferred SPIA on 2030-01-01
            var template = Mixed();
            template.Years = 40;
            template.Birthdate = new DateOnly(1969, 7, 7);
            template.RetirementDate = new DateOnly(2027, 1, 1);
            template.InitialTaxableBalance = 1_000_000;
            template.InitialRothBasis = 15_000;
            template.InitialRothUnrealizedGain = 5_000;
            template.InitialBrokerageBasis = 100_000;
            template.InitialBrokerageUnrealizedGain = 300_000;
            template.MoneyArrivals = [new MoneyArrival(1_000_000, 10)];
            var date = new DateOnly(2030, 1, 1);
            template.Annuities = [new Annuity { MonthlyPayment = 2_600, FirstPayment = date, Purchase = new PlannedPurchase(date, PurchaseSource.TaxDeferred, 400_000) }];
            var options = new AnnuityPurchaseOptions(560, "2026-10-01", ConsiderCola: true, ConsiderAfterTax: true, ArrivalRates: [700]);
            var inputs = new OptimizationInputs
            {
                Template = template,
                SocialSecurity = SocialSecurityCurve.FromClaim(template.Birthdate, new DateOnly(2031, 7, 7), 2_750),
                Paths = 60,
                Purchase = options
            };

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            // The plan it recommends: the kept planned purchases, then what it bought
            var replaced = ReplacedIndexes(optimum);
            var plan = ParametersCopy.Of(template);
            plan.Annuities = template.Annuities.Where((_, i) => !replaced.Contains(i)).ToList();
            var opportunities = AnnuityPurchase.ArrivalOpportunities(plan, options);
            int kept = plan.Annuities.Count;
            if (optimum.Purchase is { Amount: > 0 } now)
                plan = AnnuityPurchase.Apply(plan, options, now.Amount, now.AnnualIncrease > 0, now.Funding!.Value);
            foreach (var later in optimum.ArrivalPurchases)
                plan = AnnuityPurchase.ApplyArrival(plan, opportunities.First(o => o.ArrivalIndex == later.ArrivalIndex), later.Amount, later.AnnualIncrease > 0);

            // Each kept planned purchase is bought in full in at least one of 300 fixed markets at the recommended spend
            var r = optimum.Recommended;
            var simulator = new PathSimulator(plan, r.StartDate, r.MonthlyBenefit, r.WithdrawalStrategy, r.RothConversionTarget);
            var inFull = new int[kept];
            for (int path = 0; path < 300; path++)
            {
                var years = simulator.RunViaEngine(r.SpendAtMidpoint, path).Result.Runs[0].Years;
                for (int i = 0; i < kept; i++)
                    if (years.Any(y => y.AnnuityPurchaseShareEach.Count > i && y.AnnuityPurchasedEach[i] > 0 && y.AnnuityPurchaseShareEach[i] >= 1 - 1e-9))
                        inFull[i]++;
            }
            Assert.All(inFull, count => Assert.True(count > 0, $"bought in full in {count} of 300 markets"));
        }

        // --- Keep a planned purchase only when it's bought (#151, QE / FR-009) ---

        // The owner's scenario of #151 as the runner's Optimize sends it: the runner's defaults and a planned 400,000 Tax
        // Deferred SPIA paying 2,600 a month on 2030-01-01, which the plan's withdrawals and conversions leave unpaid in most
        // markets. Exactly what POST /api/run/optimize builds for it in the Web tests (RunRequest.ToOptimizerInputs): 167
        // paths, the app's Automatic order and conversion line, and the seed SPIA figures' rates (TestSpiaRates)
        private static OptimizationInputs OwnersScenario(int paths = 167)
        {
            var template = Mixed();
            template.WithdrawalStrategy = WithdrawalStrategy.Automatic;
            template.Withdrawal = 96_000;
            template.Years = 40;
            template.Birthdate = new DateOnly(1969, 7, 7);
            template.RetirementDate = new DateOnly(2027, 1, 1);
            template.InitialTaxableBalance = 1_000_000;
            template.InitialRothBasis = 15_000;
            template.InitialRothUnrealizedGain = 5_000;
            template.InitialBrokerageBasis = 100_000;
            template.InitialBrokerageUnrealizedGain = 300_000;
            template.MoneyArrivals = [new MoneyArrival(1_000_000, 10)];
            var date = new DateOnly(2030, 1, 1);
            template.Annuities = [new Annuity { MonthlyPayment = 2_600, FirstPayment = date, Purchase = new PlannedPurchase(date, PurchaseSource.TaxDeferred, 400_000) }];
            return new OptimizationInputs
            {
                Template = template,
                SocialSecurity = SocialSecurityCurve.FromClaim(template.Birthdate, new DateOnly(2031, 7, 7), 2_750),
                Paths = paths,
                Purchase = new AnnuityPurchaseOptions(611.9153628570073, "2026-10-01", ConsiderCola: true, ConsiderAfterTax: true, ArrivalRates: [735.3504707521176])
            };
        }

        // Each kept planned purchase (by its index in the template's annuities) and the share of the search's own seeded
        // paths on which the plan Optimize returns buys it in full on its date, run through the engine at the recommended
        // claiming age, order, conversion line and midpoint spend. Measured here independently of the Optimizer's own count.
        private static Dictionary<int, double> KeptBoughtInFull(OptimizationInputs inputs, SpendOptimum optimum)
        {
            var template = inputs.Template;
            var replaced = ReplacedIndexes(optimum);
            var keptIndexes = Enumerable.Range(0, template.Annuities.Count).Where(i => !replaced.Contains(i)).ToList();
            var plan = ParametersCopy.Of(template);
            plan.Annuities = keptIndexes.Select(i => template.Annuities[i]).ToList();
            var opportunities = AnnuityPurchase.ArrivalOpportunities(plan, inputs.Purchase!);
            if (optimum.Purchase is { Amount: > 0 } now)
                plan = AnnuityPurchase.Apply(plan, inputs.Purchase!, now.Amount, now.AnnualIncrease > 0, now.Funding!.Value);
            foreach (var later in optimum.ArrivalPurchases)
                plan = AnnuityPurchase.ApplyArrival(plan, opportunities.First(o => o.ArrivalIndex == later.ArrivalIndex), later.Amount, later.AnnualIncrease > 0);

            var r = optimum.Recommended;
            var simulator = new PathSimulator(plan, r.StartDate, r.MonthlyBenefit, r.WithdrawalStrategy, r.RothConversionTarget);
            var inFull = new int[keptIndexes.Count];
            for (int path = 0; path < inputs.Paths; path++)
            {
                var years = simulator.RunViaEngine(r.SpendAtMidpoint, path).Result.Runs[0].Years;
                for (int k = 0; k < keptIndexes.Count; k++)
                    if (years.Any(y => y.AnnuityPurchasedEach.Count > k && y.AnnuityPurchasedEach[k] > 0 && y.AnnuityPurchaseShareEach[k] >= 1 - 1e-9))
                        inFull[k]++;
            }
            return keptIndexes
                .Select((original, k) => (original, k))
                .ToDictionary(x => x.original, x => (double)inFull[x.k] / inputs.Paths);
        }

        [Fact]
        public void OwnersScenario_TheUnboughtPlannedPurchaseIsNotKept()
        {
            var inputs = OwnersScenario();

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.True(ReplacedIndexes(optimum).Contains(0),
                $"the 2030 Tax Deferred purchase came back kept, bought in full on {KeptBoughtInFull(inputs, optimum).GetValueOrDefault(0):P1} of the search's paths");
            var replaced = optimum.ReplacedPurchases!.Single(r => r.AnnuityIndex == 0);
            Assert.True(replaced.Unbought);
            Assert.True(replaced.BoughtInFullShare < SpendingOptimizer.KeepBoughtInFullShare);
        }

        [Fact]
        public void KeptPlannedPurchases_AreBoughtInFullInAtLeast825PercentOfTheSearchsPaths()
        {
            OptimizationInputs[] scenarios =
            [
                OwnersScenario(),
                WithPlanned(612, [GoodTaxDeferred(new DateOnly(2029, 1, 1))]),
                WithPlanned(612, [GoodTaxDeferred(new DateOnly(2026, 1, 1))]),
            ];
            foreach (var inputs in scenarios)
            {
                var optimum = SpendingOptimizer.Optimize(inputs).Optimum;
                foreach (var (index, share) in KeptBoughtInFull(inputs, optimum))
                    Assert.True(share >= 0.825,
                        $"planned purchase {index} on {inputs.Template.Annuities[index].Purchase.Date} kept, bought in full on only {share:P1} of the search's {inputs.Paths} paths");
            }
        }

        [Fact]
        public void APlannedPurchaseBoughtInEveryMarket_IsStillKept()
        {
            // A generous rate on the plan start date: its price is there in every market
            var inputs = WithPlanned(612, [GoodTaxDeferred(new DateOnly(2026, 1, 1))]);

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Null(optimum.ReplacedPurchases);
            Assert.Equal(1.0, KeptBoughtInFull(inputs, optimum)[0]);
        }

        [Fact]
        public void Keepable_AtTheLine()
        {
            Assert.Equal(0.825, SpendingOptimizer.KeepBoughtInFullShare);
            Assert.True(SpendingOptimizer.Keepable(825, 1000));
            Assert.False(SpendingOptimizer.Keepable(824, 1000));
            // The runner's 167 paths: 137.775 of them, so 138
            Assert.True(SpendingOptimizer.Keepable(138, 167));
            Assert.False(SpendingOptimizer.Keepable(137, 167));
            Assert.True(SpendingOptimizer.Keepable(33, 40)); // exactly 82.5%
            Assert.False(SpendingOptimizer.Keepable(32, 40));
        }

        [Fact]
        public void ApplyArrival_AddsAPurchaseFromTheAccountTheMoneyLandedIn_AndKeepsTheAnnuitiesAlreadyThere()
        {
            var template = Mixed();
            template.MoneyArrivals = [new MoneyArrival(500_000, 12)];
            var planned = Planned(PurchaseSource.TaxDeferred, 100_000, template.RetirementDate);
            template.Annuities = [planned];
            var date = new DateOnly(2039, 1, 1);

            var bought = AnnuityPurchase.ApplyArrival(template, new ArrivalOpportunity(0, date, 700, 500_000, AnnuityFunding.AfterTax), 300_000, cola: true);

            Assert.Equal(2, bought.Annuities.Count);
            Assert.Equal(planned, bought.Annuities[0]);
            var annuity = bought.Annuities[1];
            Assert.Equal(new PlannedPurchase(date, PurchaseSource.AfterTax, 300_000), annuity.Purchase); // after-tax money, landed in Brokerage
            Assert.Equal(date, annuity.FirstPayment);
            Assert.Equal(1_890, annuity.MonthlyPayment, 6); // 90% of 700 x 3, the COLA's first year
            Assert.Equal(Annuity.ColaIncrease, annuity.AnnualIncrease);
            Assert.Equal(300_000, annuity.Basis); // after-tax money: its price comes back tax-free
            Assert.Equal(template.MoneyArrivals, bought.MoneyArrivals); // the money arrives in full
            Assert.Single(template.Annuities); // the template itself is untouched
            Assert.Equal(template.InitialTaxableBalance, bought.InitialTaxableBalance);

            // Tax Deferred money buys a qualified annuity from Tax Deferred, level unless asked
            var preTax = AnnuityPurchase.ApplyArrival(template, new ArrivalOpportunity(0, date, 700, 500_000, AnnuityFunding.TaxDeferred), 300_000, cola: false);
            Assert.Equal(new PlannedPurchase(date, PurchaseSource.TaxDeferred, 300_000), preTax.Annuities[1].Purchase);
            Assert.Equal(0, preTax.Annuities[1].Basis);
            Assert.Equal(2_100, preTax.Annuities[1].MonthlyPayment, 6);
            Assert.Equal(0, preTax.Annuities[1].AnnualIncrease);
        }

        [Fact]
        public void APurchaseAfterMoneyArrives_RunsInTheEngine_TheNextYear_FromBrokerage()
        {
            var template = Template(0.04, 0);
            template.Iterations = 1;
            template.Withdrawal = 40_000;
            template.MoneyArrivals = [new MoneyArrival(500_000, 5)];
            var bought = AnnuityPurchase.ApplyArrival(template, new ArrivalOpportunity(0, new DateOnly(2032, 1, 1), 700, 500_000, AnnuityFunding.AfterTax), 300_000, cola: false);

            var years = MonteCarloEngine.Run(bought).Result.Runs[0].Years;

            // The money arrives in full into Brokerage, and nothing is bought that year
            Assert.Equal(500_000, years[5].MoneyArrivedAfterTax, 6);
            Assert.Equal(0, years[5].AnnuityPurchasedEach[0]);
            Assert.Equal(0, years[5].AnnuityIncomeEach[0]);
            // On January 1 after it arrives Brokerage buys it, in full or the share it can pay, paying from that day
            double share = years[6].AnnuityPurchaseShareEach[0];
            Assert.InRange(share, double.Epsilon, 1);
            Assert.Equal(300_000 * share, years[6].AnnuityPurchasedEach[0], 6);
            Assert.Equal(2_100 * 12 * share, years[6].AnnuityIncomeEach[0], 6);
        }

        [Fact]
        public void WithoutArrivalRates_TheResultIsTheSearchWithoutArrivalPurchases()
        {
            var none = SpendingOptimizer.Optimize(WithArrival(1_000_000, 5, MoneyKind.AfterTax, rate: null, retireRate: 700)).Optimum;
            var inputs = WithArrival(1_000_000, 5, MoneyKind.AfterTax, rate: null, retireRate: 700);
            var withoutList = new OptimizationInputs
            {
                Template = inputs.Template, SocialSecurity = Defaults, Paths = inputs.Paths, Purchase = inputs.Purchase! with { ArrivalRates = null }
            };
            var plain = SpendingOptimizer.Optimize(withoutList).Optimum;

            Assert.Empty(none.ArrivalPurchases);
            Assert.Equal(SpendingOptimizer.TotalSteps(withoutList), SpendingOptimizer.TotalSteps(inputs));
            Assert.Equal(plain.Recommended, none.Recommended);
            Assert.Equal(plain.ClaimingAges, none.ClaimingAges);
            Assert.Equal(plain.Purchase, none.Purchase);
            Assert.True(plain.Purchase!.Amount > 0); // the Retire On purchase still helps, listed alone
            Assert.Equal([plain.Purchase], none.Purchases);
        }

        [Fact]
        public void AGoodRate_BuysAfterTheMoneyArrives_FromBrokerage_AndThePlanIsThatPurchasesOwnSearch()
        {
            var inputs = WithArrival(1_000_000, 5, MoneyKind.AfterTax, rate: 800);

            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            Assert.Null(optimum.Purchase); // no Retire On purchase was weighed (its rate is 0)
            var decision = Assert.Single(optimum.ArrivalPurchases);
            Assert.Equal([decision], optimum.Purchases);
            Assert.True(decision.Amount > 0);
            Assert.Equal(0, decision.Amount % 100_000);
            Assert.Equal(new DateOnly(2032, 1, 1), decision.PurchaseDate);
            Assert.Equal(0, decision.ArrivalIndex);
            Assert.Equal(800, decision.MonthlyPer100k);
            Assert.Equal(800 * decision.Amount / 100_000, decision.MonthlyPayment, 6);
            Assert.Equal(10, decision.AmountsConsidered);
            Assert.True(decision.SpendWith > decision.SpendWithout);
            Assert.Equal(optimum.Recommended.SpendAtMidpoint, decision.SpendWith);
            Assert.Equal(AnnuityFunding.AfterTax, decision.Funding); // the after-tax money that arrived, in Brokerage

            // The plan before it is the plain search's, and the plan with it is that purchase's own search
            var plain = SpendingOptimizer.Optimize(new OptimizationInputs { Template = inputs.Template, SocialSecurity = Defaults, Paths = 60 }).Optimum;
            Assert.Equal(plain.Recommended.SpendAtMidpoint, decision.SpendWithout);
            var opportunity = Assert.Single(AnnuityPurchase.ArrivalOpportunities(inputs.Template, inputs.Purchase!));
            var bought = AnnuityPurchase.ApplyArrival(inputs.Template, opportunity, decision.Amount, cola: false);
            Assert.Equal(new PlannedPurchase(new DateOnly(2032, 1, 1), PurchaseSource.AfterTax, decision.Amount), bought.Annuities[^1].Purchase);
            // (the plan search alone: Optimize on that template would also weigh keeping or replacing the purchase, now a
            // planned one, which #151 replaces when it isn't bought in full in 82.5% of the markets)
            var alone = SpendingOptimizer.PlanOnly(new OptimizationInputs { Template = bought, SocialSecurity = Defaults, Paths = 60 });
            Assert.Equal(alone.Recommended, optimum.Recommended);
            Assert.Equal(alone.ClaimingAges, optimum.ClaimingAges);
            Assert.Equal(alone.VerifiedSurvivalRate, optimum.VerifiedSurvivalRate);
        }

        [Fact]
        public void APoorRate_BuysNothingAfterTheMoneyArrives()
        {
            var optimum = SpendingOptimizer.Optimize(WithArrival(1_000_000, 5, MoneyKind.AfterTax, rate: 1)).Optimum;
            var plain = SpendingOptimizer.Optimize(WithArrival(1_000_000, 5, MoneyKind.AfterTax, rate: null)).Optimum;

            Assert.Empty(optimum.ArrivalPurchases);
            Assert.Empty(optimum.Purchases);
            Assert.Equal(plain.Recommended, optimum.Recommended);
            Assert.Equal(plain.ClaimingAges, optimum.ClaimingAges);
        }

        [Fact]
        public void TaxDeferredMoneyArriving_BuysAQualifiedAnnuity_FromTaxDeferred()
        {
            var inputs = WithArrival(1_000_000, 5, MoneyKind.TaxDeferred, rate: 800);
            var optimum = SpendingOptimizer.Optimize(inputs).Optimum;

            var decision = Assert.Single(optimum.ArrivalPurchases);
            Assert.Equal(AnnuityFunding.TaxDeferred, decision.Funding);
            Assert.True(decision.SpendWith > decision.SpendWithout);
            var opportunity = Assert.Single(AnnuityPurchase.ArrivalOpportunities(inputs.Template, inputs.Purchase!));
            var bought = AnnuityPurchase.ApplyArrival(inputs.Template, opportunity, decision.Amount, decision.AnnualIncrease > 0);
            Assert.Equal(new PlannedPurchase(new DateOnly(2032, 1, 1), PurchaseSource.TaxDeferred, decision.Amount), bought.Annuities[^1].Purchase);
        }

        [Fact]
        public void EachArrivalAddsAScreenAndTwoFinalists_OrOneWithoutTheCola_AndTheListenerHearsEveryStep()
        {
            var inputs = WithArrival(1_000_000, 5, MoneyKind.AfterTax, rate: 800, cola: true, retireRate: 700, paths: 40);
            var withoutArrival = new OptimizationInputs
            {
                Template = inputs.Template, SocialSecurity = Defaults, Paths = inputs.Paths, Purchase = inputs.Purchase! with { ArrivalRates = null }
            };
            var level = new OptimizationInputs
            {
                Template = inputs.Template, SocialSecurity = Defaults, Paths = inputs.Paths, Purchase = inputs.Purchase! with { ConsiderCola = false }
            };

            int total = SpendingOptimizer.TotalSteps(inputs);
            Assert.Equal(SpendingOptimizer.TotalSteps(withoutArrival) + 1 + 2 * 9, total);
            Assert.Equal(9 + 1 + 4 * 9 + 1 + 2 * 9, total); // 65, as on the Optimal page's defaults
            Assert.Equal(9 + 1 + 2 * 9 + 1 + 9, SpendingOptimizer.TotalSteps(level));

            var progress = new List<(int Completed, int Total)>();
            var listener = new OptimizationListener { StepDone = (completed, all) => { lock (progress) progress.Add((completed, all)); } };
            SpendingOptimizer.Optimize(inputs, listener, CancellationToken.None);
            Assert.Equal(Enumerable.Range(1, total), progress.Select(p => p.Completed).Order());
            Assert.All(progress, p => Assert.Equal(total, p.Total));
        }

        // --- No COLA bought with Tax Deferred money before 59½ (section 72(t)) ---

        [Fact]
        public void BeforeFiftyNineAndAHalf_TheRetireOnCandidates_HaveNoTaxDeferredCola_ButEveryOtherKind()
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderCola: true, ConsiderAfterTax: true);
            var young = Mixed();
            young.Birthdate = new DateOnly(1970, 1, 1); // 56 on the Retire On date (2026-01-01)

            var candidates = AnnuityPurchase.Candidates(young, options);

            Assert.DoesNotContain(candidates, c => c.Funding == AnnuityFunding.TaxDeferred && c.Cola);
            Assert.Equal(AnnuityPurchase.Amounts(young, options), candidates.Where(c => c.Funding == AnnuityFunding.TaxDeferred).Select(c => c.Amount));
            var afterTax = AnnuityPurchase.AfterTaxAmounts(young, options);
            Assert.NotEmpty(afterTax);
            Assert.Equal(afterTax, candidates.Where(c => c.Funding == AnnuityFunding.AfterTax && !c.Cola).Select(c => c.Amount));
            Assert.Equal(afterTax, candidates.Where(c => c.Funding == AnnuityFunding.AfterTax && c.Cola).Select(c => c.Amount));
        }

        [Theory]
        [InlineData(1966, 7, 1, true)]  // 59½ on 2026-01-01, the Retire On date itself
        [InlineData(1966, 7, 2, false)] // 59½ a day later
        public void OnTheFiftyNineAndAHalfDate_ATaxDeferredColaIsACandidate_TheDayBeforeItIsnt(int year, int month, int day, bool cola)
        {
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderCola: true, ConsiderAfterTax: true);
            var template = Mixed();
            template.Birthdate = new DateOnly(year, month, day);

            var candidates = AnnuityPurchase.Candidates(template, options);

            Assert.Equal(cola, candidates.Any(c => c.Funding == AnnuityFunding.TaxDeferred && c.Cola));
            Assert.Contains(candidates, c => c.Funding == AnnuityFunding.TaxDeferred && !c.Cola);
            Assert.Contains(candidates, c => c.Funding == AnnuityFunding.AfterTax && c.Cola);
        }

        [Fact]
        public void TaxDeferredMoneyArriving_BeforeFiftyNineAndAHalf_BuysLevelOnly_AfterTaxMoneyAnyKind()
        {
            var template = Mixed();
            template.Birthdate = new DateOnly(1970, 1, 1); // 59½ on 2029-07-01
            template.MoneyArrivals =
            [
                new MoneyArrival(300_000, 2, MoneyKind.TaxDeferred), // buys 2029-01-01: before 59½
                new MoneyArrival(300_000, 3, MoneyKind.TaxDeferred), // buys 2030-01-01: after
                new MoneyArrival(300_000, 1, MoneyKind.AfterTax)     // buys 2028-01-01: before, but after-tax money
            ];
            var options = new AnnuityPurchaseOptions(612, "2026-10-01", ConsiderCola: true, ArrivalRates: [700, 700, 700]);

            var opportunities = AnnuityPurchase.ArrivalOpportunities(template, options);

            Assert.Equal(
                [
                    new ArrivalOpportunity(2, new DateOnly(2028, 1, 1), 700, 300_000, AnnuityFunding.AfterTax, ColaAllowed: true),
                    new ArrivalOpportunity(0, new DateOnly(2029, 1, 1), 700, 300_000, AnnuityFunding.TaxDeferred, ColaAllowed: false),
                    new ArrivalOpportunity(1, new DateOnly(2030, 1, 1), 700, 300_000, AnnuityFunding.TaxDeferred, ColaAllowed: true)
                ],
                opportunities);
            Assert.Equal(3, AnnuityPurchase.ArrivalCandidates(opportunities[0], options).Count(c => c.Cola));
            var early = AnnuityPurchase.ArrivalCandidates(opportunities[1], options);
            Assert.Equal(3, early.Count);
            Assert.All(early, c => Assert.False(c.Cola));
            Assert.Equal(3, AnnuityPurchase.ArrivalCandidates(opportunities[2], options).Count(c => c.Cola));
        }

        // --- Choosing the mix (OptimizeMix) ---

        // The default mix with other weights, typed in by hand: the template the Optimal page's request would build
        private static SimulationParameters MixedAt(double stocks, double bonds, double cash)
        {
            var mix = DefaultMix with { StockWeight = stocks, BondWeight = bonds, CashWeight = cash };
            return Template(mix.ExpectedReturn, mix.StdDev, mix);
        }

        private static OptimizationInputs Ticked(OptimizationInputs inputs, bool optimizeMix = true) => new()
        {
            Template = inputs.Template, SocialSecurity = inputs.SocialSecurity, Paths = inputs.Paths, Purchase = inputs.Purchase,
            Survival = inputs.Survival, OptimizeMix = optimizeMix
        };

        [Fact]
        public void TheGrid_IsEveryWholePercentMixSummingTo100_InStockThenBondOrder()
        {
            var fine = MixSearch.Grid(5);
            var coarse = MixSearch.Grid(10);

            Assert.Equal(231, fine.Count);
            Assert.Equal(66, coarse.Count);
            Assert.Equal(fine.Count, fine.Distinct().Count());
            foreach (var mix in fine)
            {
                // Each weight is the double the page sends for that whole percent typed in (percent / 100)
                foreach (var weight in new[] { mix.Stocks, mix.Bonds, mix.Cash })
                {
                    int percent = (int)Math.Round(weight * 100);
                    Assert.Equal(0, percent % 5);
                    Assert.Equal(percent / 100.0, weight);
                }
                Assert.InRange(mix.Stocks + mix.Bonds + mix.Cash, 1 - 1e-12, 1 + 1e-12);
            }
            Assert.Equal(fine.OrderBy(m => m.Stocks).ThenBy(m => m.Bonds), fine);
            Assert.All(coarse, mix => Assert.Contains(mix, fine));
        }

        [Fact]
        public void Neighbours_AreTheFivePointStepsAroundAMix_ThatTheCoarseGridLacks()
        {
            var around = MixSearch.Neighbours(MixSearch.Percents(60, 30, 10));
            Assert.Equal(
                new[] { (55, 30, 15), (55, 35, 10), (60, 25, 15), (60, 35, 5), (65, 25, 10), (65, 30, 5) }
                    .Select(p => MixSearch.Percents(p.Item1, p.Item2, p.Item3)),
                around);

            // At a corner, only the mixes inside the grid
            Assert.Equal(new[] { MixSearch.Percents(95, 0, 5), MixSearch.Percents(95, 5, 0) }, MixSearch.Neighbours(MixSearch.Percents(100, 0, 0)));
        }

        [Fact]
        public void AMixsTemplate_ChangesOnlyTheWeights_AndItsPathsAreTheMixTypedInByHand()
        {
            var template = Mixed();
            var at = MixSearch.At(template, MixSearch.Percents(75, 20, 5));
            var byHand = MixedAt(0.75, 0.20, 0.05);

            Assert.Equal(byHand.AssetMix, at.AssetMix);
            Assert.Equal(byHand.Mean, at.Mean);
            Assert.Equal(byHand.StdDev, at.StdDev);
            Assert.Equal(template.InitialTaxableBalance, at.InitialTaxableBalance);
            Assert.Equal(DefaultMix, template.AssetMix);
            Assert.Equal(PathSimulator.SeededPaths(byHand, 20), PathSimulator.SeededPaths(at, 20));
            // Every mix draws the same random numbers: only the blend differs
            Assert.NotEqual(PathSimulator.SeededPaths(template, 20)[3], PathSimulator.SeededPaths(at, 20)[3]);
        }

        [Fact]
        public void ChoosingTheMix_Takes2TPlusAPlus2Steps()
        {
            var plain = new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 40 };
            Assert.Equal(9, SpendingOptimizer.TotalSteps(plain));
            Assert.Equal(2 * 9 + 9 + 2, SpendingOptimizer.TotalSteps(Ticked(plain)));

            var buying = WithPurchase(700, paths: 40);
            int t = SpendingOptimizer.TotalSteps(buying);
            Assert.True(t > 9);
            Assert.Equal(2 * t + 9 + 2, SpendingOptimizer.TotalSteps(Ticked(buying)));

            // While working, A is the ages weighed
            var working = new OptimizationInputs { Template = Working(new DateOnly(2030, 6, 30)), SocialSecurity = Defaults, Paths = 40 };
            int ages = SpendingOptimizer.AgesWeighed(working.Template).Count;
            Assert.Equal(3 * ages + 2, SpendingOptimizer.TotalSteps(Ticked(working)));
        }

        // Unticked is the search exactly as before: no decision, nothing new in the JSON
        [Fact]
        public void Unticked_IsExactlyTheSearchWithoutTheBox()
        {
            var inputs = WithPurchase(700, paths: 40);
            var result = SpendingOptimizer.Optimize(Ticked(inputs, optimizeMix: false));

            Assert.Null(result.Mix);
            Assert.Equal(Json(SpendingOptimizer.Optimize(inputs)), Json(result));
            Assert.DoesNotContain("Mix\"", Json(result));
        }

        [Fact]
        public void ChoosingTheMix_WithoutAnAssetMix_Throws()
        {
            var inputs = new OptimizationInputs { Template = Volatile(), SocialSecurity = Defaults, Paths = 20, OptimizeMix = true };
            Assert.Throws<ArgumentException>(() => SpendingOptimizer.Optimize(inputs));
        }

        // Ticked, with purchases: every step heard once against the total; never less than unticked; the result is exactly the
        // Optimizer's with the chosen mix typed in by hand (FR-008); and the same twice (SC-005)
        [Theory]
        [InlineData(true)]
        [InlineData(false)]
        public void ChoosingTheMix_NeverRecommendsLess_AndIsTheChosenMixTypedInByHand(bool purchases)
        {
            var plain = purchases
                ? WithArrival(500_000, 8, MoneyKind.AfterTax, rate: 800, cola: true, retireRate: 700, paths: 40)
                : new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 40 };
            var ticked = Ticked(plain);
            var progress = new List<(int Completed, int Total)>();
            var listener = new OptimizationListener { StepDone = (completed, total) => { lock (progress) progress.Add((completed, total)); } };

            var result = SpendingOptimizer.Optimize(ticked, listener, CancellationToken.None);
            var unticked = SpendingOptimizer.Optimize(plain);

            int steps = SpendingOptimizer.TotalSteps(ticked);
            Assert.Equal(Enumerable.Range(1, steps), progress.Select(p => p.Completed).Order());
            Assert.All(progress, p => Assert.Equal(steps, p.Total));

            var mix = result.Mix!;
            Assert.False(mix.Kept);
            Assert.Equal(new MixWeights(0.6, 0.3, 0.1), mix.UserMix);
            Assert.Contains(mix.Chosen, MixSearch.Grid(5));
            Assert.NotEqual(mix.UserMix, mix.Chosen);
            Assert.Equal(unticked.Optimum.Recommended.SpendAtMidpoint, mix.SpendAtUserMix);
            Assert.Equal(result.Optimum.Recommended.SpendAtMidpoint, mix.SpendAtChosenMix);
            Assert.True(mix.SpendAtChosenMix > mix.SpendAtUserMix);
            Assert.InRange(mix.MixesScreened, 66 + 1, 66 + 18);

            var byHand = MixedAt(mix.Chosen.Stocks, mix.Chosen.Bonds, mix.Chosen.Cash);
            byHand.MoneyArrivals = plain.Template.MoneyArrivals;
            Assert.Equal(byHand.AssetMix!.ExpectedReturn, mix.ExpectedReturn);
            Assert.Equal(byHand.AssetMix.StdDev, mix.StdDev);
            var typed = SpendingOptimizer.Optimize(new OptimizationInputs
            {
                Template = byHand, SocialSecurity = plain.SocialSecurity, Paths = plain.Paths, Purchase = plain.Purchase
            });
            Assert.Equal(Json(typed with { Mix = null }), Json(result with { Mix = null }));

            Assert.Equal(Json(result), Json(SpendingOptimizer.Optimize(ticked)));
        }

        // A market where the user's own mix is best (all cash, the highest return and no volatility): no other mix beats it,
        // so it's kept and the result is exactly the unticked one
        [Fact]
        public void WhenNoMixBeatsTheUsers_ItsKept_AndTheResultIsTheUntickedOne()
        {
            var mix = new AssetMix
            {
                StockWeight = 0, BondWeight = 0, CashWeight = 1,
                StockMean = 0.02, StockStdDev = 0.2, BondMean = 0.01, BondStdDev = 0.1, CashMean = 0.06, CashStdDev = 0,
                StockBondCorrelation = 0.1
            };
            var plain = new OptimizationInputs { Template = Template(mix.ExpectedReturn, mix.StdDev, mix), SocialSecurity = Defaults, Paths = 40 };

            var result = SpendingOptimizer.Optimize(Ticked(plain));

            Assert.True(result.Mix!.Kept);
            Assert.Equal(result.Mix.UserMix, result.Mix.Chosen);
            Assert.Equal(result.Mix.SpendAtUserMix, result.Mix.SpendAtChosenMix);
            Assert.Equal(mix.ExpectedReturn, result.Mix.ExpectedReturn);
            Assert.Equal(Json(SpendingOptimizer.Optimize(plain)), Json(result with { Mix = null }));
        }

        // A 90-95 range chooses by the 92.5% spend: the result is the hand-typed run at its mix for that range
        [Fact]
        public void ChoosingTheMix_ForA90To95Range_IsThatRangesSearchAtTheChosenMix()
        {
            var plain = new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 40, Survival = new SurvivalRange(90, 95) };

            var result = SpendingOptimizer.Optimize(Ticked(plain));

            var chosen = result.Mix!.Chosen;
            var typed = SpendingOptimizer.Optimize(new OptimizationInputs
            {
                Template = MixedAt(chosen.Stocks, chosen.Bonds, chosen.Cash), SocialSecurity = Defaults, Paths = 40, Survival = new SurvivalRange(90, 95)
            });
            Assert.Equal(Json(typed), Json(result with { Mix = null }));
            Assert.True(result.Mix.SpendAtChosenMix >= SpendingOptimizer.Optimize(plain).Optimum.Recommended.SpendAtMidpoint);
        }

        [Fact]
        public void ATie_KeepsTheUsersMix()
        {
            var age = new ClaimingAgeResult(67, new DateOnly(2033, 1, 1), 3_900, 1e6, 70_000, 72_000, 74_000, WithdrawalStrategy.TaxOptimized, RothConversionTarget.Bracket12);
            var user = new SpendOptimum(age, 0.825, [age]);

            Assert.False(SpendingOptimizer.ChosenWins(user, user with { Recommended = age with { SpendAtMidpoint = 72_000 } }));
            Assert.False(SpendingOptimizer.ChosenWins(user, user with { Recommended = age with { SpendAtMidpoint = 71_900 } }));
            Assert.True(SpendingOptimizer.ChosenWins(user, user with { Recommended = age with { SpendAtMidpoint = 72_100 } }));
        }

        // The fresh-market figure: paths N to 2N-1 at the chosen mix, the whole recommended plan run once each at its spend
        [Fact]
        public void TheFreshMarketCheck_RunsTheRecommendedPlanOnTheNextNPaths()
        {
            const int n = 40;
            var plain = new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = n };

            var result = SpendingOptimizer.Optimize(Ticked(plain));

            var chosen = result.Mix!.Chosen;
            var template = MixedAt(chosen.Stocks, chosen.Bonds, chosen.Cash);
            var r = result.Optimum.Recommended;
            // Paths N to 2N-1: the 2N paths drawn from the start, less the first N
            var fresh = PathSimulator.SeededPaths(template, 2 * n)[n..];
            var simulator = new PathSimulator(template, r.StartDate, r.MonthlyBenefit, r.WithdrawalStrategy, r.RothConversionTarget, fresh);
            int survivors = Enumerable.Range(0, n).Count(path => simulator.Survives(r.SpendAtMidpoint, path));
            Assert.Equal(n, result.Mix.FreshPaths);
            Assert.Equal((double)survivors / n, result.Mix.FreshSurvivalRate);
        }

        // Cancelling once the mix search has started stops it: no step past the screen that was finishing
        [Fact]
        public void ChoosingTheMix_CancelledDuringTheMixSearch_Stops()
        {
            var plain = new OptimizationInputs { Template = Mixed(), SocialSecurity = Defaults, Paths = 200 };
            int t = SpendingOptimizer.TotalSteps(plain);
            using var cancel = new CancellationTokenSource();
            int completed = 0;
            var listener = new OptimizationListener
            {
                StepDone = (done, _) =>
                {
                    Interlocked.Increment(ref completed);
                    if (done > t) cancel.Cancel();
                }
            };

            Assert.ThrowsAny<OperationCanceledException>(() => SpendingOptimizer.Optimize(Ticked(plain), listener, cancel.Token));
            Assert.InRange(completed, t + 1, t + 2);
        }

        [Fact]
        public void BeforeFiftyNineAndAHalf_TheStepsCountTheKindsLeft_AndTheListenerHearsEveryStep_AndNoTaxDeferredColaIsBought()
        {
            var template = Mixed();
            template.Birthdate = new DateOnly(1970, 1, 1); // 56 on the Retire On date, 59½ on 2029-07-01
            template.MoneyArrivals = [new MoneyArrival(500_000, 2, MoneyKind.TaxDeferred)]; // buys 2029-01-01: level only
            var inputs = new OptimizationInputs
            {
                Template = template,
                SocialSecurity = Defaults,
                Paths = 40,
                Purchase = new AnnuityPurchaseOptions(700, "2026-10-01", ConsiderCola: true, ConsiderAfterTax: true, ArrivalRates: [800])
            };

            // The Retire On stage: the screen, then Tax Deferred level, after-tax level and after-tax COLA; then the arrival:
            // its screen and a level finalist
            int total = SpendingOptimizer.TotalSteps(inputs);
            Assert.Equal(9 + 1 + 3 * 9 + 1 + 9, total);

            var progress = new List<(int Completed, int Total)>();
            var listener = new OptimizationListener { StepDone = (completed, all) => { lock (progress) progress.Add((completed, all)); } };
            var optimum = SpendingOptimizer.Optimize(inputs, listener, CancellationToken.None).Optimum;
            Assert.Equal(Enumerable.Range(1, total), progress.Select(p => p.Completed).Order());
            Assert.All(progress, p => Assert.Equal(total, p.Total));

            Assert.DoesNotContain(optimum.Purchases, p => p.Amount > 0 && p.Funding == AnnuityFunding.TaxDeferred && p.AnnualIncrease > 0);
        }
    }
}
