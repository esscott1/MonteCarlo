namespace MonteCarloSimulation.Core.Tests
{
    // Searches (AutomaticStrategy, the Optimizer) run RunSimulator.Survives: each path's returns drawn up front and no
    // year-by-year report. It must match the full Simulate exactly - same outcome, same final balances - for every
    // order, conversion target and conversion-tax funding rule, with and without the 59.5 gate in play.
    public class LeanRunTests
    {
        private static SimulationParameters Parameters(DateOnly birthdate, DateOnly retirementDate, double withdrawal) => new()
        {
            Years = 35,
            Iterations = 1,
            Withdrawal = withdrawal,
            Birthdate = birthdate,
            RetirementDate = retirementDate,
            InitialTaxableBalance = 1_200_000,
            InitialRothBasis = 100_000,
            InitialRothUnrealizedGain = 60_000,
            InitialBrokerageBasis = 250_000,
            InitialBrokerageUnrealizedGain = 350_000,
            Mean = 0.0807,
            StdDev = 0.1915,
            MoneyArrivals = [new MoneyArrival(200_000, 6)],
            SocialSecurityStartDate = birthdate.AddYears(67),
            SocialSecurityMonthlyAmount = 3_100,
            AnnualStandardDeduction = 16_000,
            EnableRothConversions = true,
            ScenarioDescription = "Lean run equivalence"
        };

        internal static SimulationParameters WithAssetMix(SimulationParameters parameters)
        {
            parameters.AssetMix = new AssetMix
            {
                StockWeight = 0.6, BondWeight = 0.3, CashWeight = 0.1,
                StockMean = 0.08, StockStdDev = 0.19,
                BondMean = 0.045, BondStdDev = 0.04,
                CashMean = 0.035, CashStdDev = 0.01,
                StockBondCorrelation = 0.1
            };
            return parameters;
        }

        private static SimulationParameters WithAnnuity(SimulationParameters parameters)
        {
            parameters.Annuities =
            [
                // Bought with after-tax money (Brokerage, then Roth) at the end of 2029, paying from April 2031
                new Annuity { MonthlyPayment = 2_600, FirstPayment = new DateOnly(2031, 4, 15), Basis = 400_000, AnnualIncrease = 0.02,
                    Purchase = new PlannedPurchase(new DateOnly(2029, 12, 1), PurchaseSource.AfterTax, 400_000) }
            ];
            return parameters;
        }

        private static SimulationParameters WithArrivals(SimulationParameters parameters)
        {
            parameters.MoneyArrivals =
            [
                new MoneyArrival(200_000, 6),
                new MoneyArrival(350_000, 2, MoneyKind.TaxDeferred),
                new MoneyArrival(75_000, 12)
            ];
            return parameters;
        }

        private static SimulationParameters WithTwoAnnuities(SimulationParameters parameters)
        {
            WithAnnuity(parameters);
            parameters.Annuities =
            [
                .. parameters.Annuities,
                new Annuity { MonthlyPayment = 1_800, FirstPayment = parameters.RetirementDate, Basis = 0,
                    Purchase = new PlannedPurchase(parameters.RetirementDate, PurchaseSource.TaxDeferred, 300_000) }
            ];
            return parameters;
        }

        // Annuities bought during the plan with each kind of money (PlannedPurchase): after-tax money mid-year (Brokerage,
        // then Roth), after-tax money early, behind the 59.5 gate (only Roth's basis can top Brokerage up, so paths buy
        // part), and a Tax Deferred DIA starting a year after it's bought
        private static SimulationParameters WithPlannedPurchases(SimulationParameters parameters)
        {
            var retire = parameters.RetirementDate;
            var brokerageDate = retire.AddYears(3).AddMonths(5);
            parameters.Annuities =
            [
                new Annuity { MonthlyPayment = 1_500, FirstPayment = brokerageDate, Basis = 250_000,
                    Purchase = new PlannedPurchase(brokerageDate, PurchaseSource.AfterTax, 250_000) },
                new Annuity { MonthlyPayment = 1_100, FirstPayment = retire.AddYears(2), Basis = 190_000,
                    Purchase = new PlannedPurchase(retire.AddYears(2), PurchaseSource.AfterTax, 190_000) },
                new Annuity { MonthlyPayment = 2_200, FirstPayment = retire.AddYears(9), Basis = 0,
                    Purchase = new PlannedPurchase(retire.AddYears(8), PurchaseSource.TaxDeferred, 350_000) }
            ];
            return parameters;
        }

        // An annuity bought with after-tax money on January 1 after an inheritance lands in Brokerage (the Optimizer's
        // purchase after money arrives)
        private static SimulationParameters WithArrivalPurchase(SimulationParameters parameters)
        {
            var date = new DateOnly(parameters.RetirementDate.Year + 4, 1, 1);
            parameters.MoneyArrivals = [new MoneyArrival(500_000, 3)];
            parameters.Annuities =
            [
                new Annuity { MonthlyPayment = 1_700, FirstPayment = date, Basis = 300_000,
                    Purchase = new PlannedPurchase(date, PurchaseSource.AfterTax, 300_000) }
            ];
            return parameters;
        }

        // An after-tax purchase Brokerage can't cover alone: Roth pays the rest (only its basis before 59.5, so some
        // paths buy part), in the plan's third year
        private static SimulationParameters WithRothTopUp(SimulationParameters parameters)
        {
            var date = parameters.RetirementDate.AddYears(2);
            parameters.InitialBrokerageBasis = 120_000;
            parameters.InitialBrokerageUnrealizedGain = 80_000;
            parameters.Annuities =
            [
                new Annuity { MonthlyPayment = 2_300, FirstPayment = date, Basis = 380_000,
                    Purchase = new PlannedPurchase(date, PurchaseSource.AfterTax, 380_000) }
            ];
            return parameters;
        }

        // A job for the first six years, its last partial, overlapping an early Social Security start and an annuity
        private static SimulationParameters WithJob(SimulationParameters parameters)
        {
            WithAnnuity(parameters);
            parameters.SocialSecurityStartDate = parameters.Birthdate.AddYears(62);
            parameters.Employment = new Employment(11_000, parameters.RetirementDate.AddYears(-3), parameters.RetirementDate.AddYears(6).AddMonths(4));
            return parameters;
        }

        private static SimulationParameters Contributing(SimulationParameters parameters, RothContributionRule rule)
        {
            parameters.RothContributions = rule;
            return parameters;
        }

        private static SimulationParameters WithWithdrawalChanges(SimulationParameters parameters)
        {
            parameters.WithdrawalChanges = [new WithdrawalChange(20, 70_000), new WithdrawalChange(3, 120_000)];
            return parameters;
        }

        // The Optimizer page's changes (#156): cumulative offsets from Withdrawal, one taking a year's spending to 0
        private static SimulationParameters WithWithdrawalOffsets(SimulationParameters parameters)
        {
            parameters.WithdrawalChanges = [new WithdrawalChange(4, 25_000), new WithdrawalChange(12, -60_000), new WithdrawalChange(25, -200_000)];
            parameters.WithdrawalChangesAreOffsets = true;
            return parameters;
        }

        private static SimulationParameters Married(SimulationParameters parameters)
        {
            parameters.FilingStatus = FilingStatus.MarriedJoint;
            parameters.AnnualStandardDeduction = 32_000;
            return parameters;
        }

        public static TheoryData<WithdrawalStrategy, RothConversionTarget, ConversionTaxFunding> Combinations()
        {
            var data = new TheoryData<WithdrawalStrategy, RothConversionTarget, ConversionTaxFunding>();
            foreach (var order in new[] { WithdrawalStrategy.TaxOptimized, WithdrawalStrategy.ProRata })
                foreach (var target in new[] { RothConversionTarget.None, RothConversionTarget.Bracket12, RothConversionTarget.Bracket22, RothConversionTarget.Bracket24 })
                    foreach (var funding in Enum.GetValues<ConversionTaxFunding>())
                        data.Add(order, target, funding);
            return data;
        }

        [Theory]
        [MemberData(nameof(Combinations))]
        public void Survives_MatchesSimulate_OutcomeAndFinalBalances(
            WithdrawalStrategy order, RothConversionTarget target, ConversionTaxFunding funding)
        {
            // An early retiree (years behind the 59.5 gate, Medicare and IRMAA later) and one retiring at 66, at
            // spending levels where a good share of paths fail
            var households = new[]
            {
                Parameters(new DateOnly(1975, 9, 30), new DateOnly(2027, 1, 1), 95_000),
                Parameters(new DateOnly(1961, 5, 2), new DateOnly(2027, 7, 1), 130_000),
                // The Scenario runner's stocks/bonds/cash market
                WithAssetMix(Parameters(new DateOnly(1975, 9, 30), new DateOnly(2027, 1, 1), 90_000)),
                // An annuity: a non-qualified DIA with a COLA, its surplus years saved to Brokerage
                WithAnnuity(Parameters(new DateOnly(1975, 9, 30), new DateOnly(2027, 1, 1), 110_000)),
                // Money arriving of both kinds: a Tax Deferred rollover behind the gate and a second inheritance
                WithArrivals(Parameters(new DateOnly(1975, 9, 30), new DateOnly(2027, 1, 1), 100_000)),
                // Two annuities on their own terms, the second a qualified SPIA
                WithTwoAnnuities(Parameters(new DateOnly(1961, 5, 2), new DateOnly(2027, 7, 1), 140_000)),
                // Annuities bought during the plan with each kind of money, after money arrives, and topped up by Roth
                WithPlannedPurchases(Parameters(new DateOnly(1975, 9, 30), new DateOnly(2027, 1, 1), 95_000)),
                WithArrivalPurchase(Parameters(new DateOnly(1961, 5, 2), new DateOnly(2027, 7, 1), 130_000)),
                WithRothTopUp(Parameters(new DateOnly(1969, 2, 14), new DateOnly(2027, 1, 1), 90_000)),
                // A job paying into the early years, overlapping Social Security and an annuity: paid less than the spending,
                // so its Roth contributions are Brokerage sales, tax-free (the app's rule) or whatever their tax (the lab's)
                WithJob(Parameters(new DateOnly(1966, 9, 30), new DateOnly(2027, 1, 1), 150_000)),
                Contributing(WithJob(Parameters(new DateOnly(1966, 9, 30), new DateOnly(2027, 1, 1), 150_000)), RothContributionRule.AnySale),
                Contributing(WithJob(Parameters(new DateOnly(1966, 9, 30), new DateOnly(2027, 1, 1), 150_000)), RothContributionRule.SurplusOnly),
                // A married couple paid more than they spend: the contributions come out of the pay's surplus
                Married(WithJob(Parameters(new DateOnly(1966, 9, 30), new DateOnly(2027, 1, 1), 70_000))),
                // Graduated withdrawals: more spending behind the 59.5 gate (BridgeAware counts it), less later
                WithWithdrawalChanges(Parameters(new DateOnly(1975, 9, 30), new DateOnly(2027, 1, 1), 95_000)),
                // Withdrawal changes as offsets (the Optimizer page's): more behind the gate, less later, then nothing
                WithWithdrawalOffsets(Parameters(new DateOnly(1975, 9, 30), new DateOnly(2027, 1, 1), 95_000))
            };
            var strategy = WithdrawalStrategies.For(order);
            var ceiling = ConversionTargets.CeilingFor(target);
            const int paths = 60;
            int survived = 0, failed = 0;

            foreach (var parameters in households)
            {
                parameters.ConversionTaxFunding = funding;
                var timeline = RetirementTimeline.Build(parameters);
                var allReturns = RunSimulator.SeededReturns(parameters, timeline.Count, paths);

                for (int path = 0; path < paths; path++)
                {
                    var full = RunSimulator.Simulate(parameters, timeline, strategy, new Random(path), ceiling, out var fullAccounts);
                    bool survives = RunSimulator.Survives(parameters, timeline, strategy, allReturns[path], ceiling, out var leanAccounts);

                    Assert.Equal(!full.Failed, survives);
                    if (survives) survived++; else failed++;
                    Assert.Equal(fullAccounts.Taxable, leanAccounts.Taxable);
                    Assert.Equal(fullAccounts.Brokerage, leanAccounts.Brokerage);
                    Assert.Equal(fullAccounts.BrokerageBasis, leanAccounts.BrokerageBasis);
                    Assert.Equal(fullAccounts.Roth, leanAccounts.Roth);
                    Assert.Equal(fullAccounts.RothBasis, leanAccounts.RothBasis);
                    // The precomputed returns are the ones the seeded run drew, year by year
                    for (int year = 0; year < full.Years.Count; year++)
                        Assert.Equal(full.Years[year].RateOfReturn, allReturns[path][year]);
                }
            }

            // Both outcomes are exercised, including runs that stop early
            Assert.True(survived > 0 && failed > 0, $"{survived} survived, {failed} failed");
        }

        [Fact]
        public void SeededReturns_ForOnePath_MatchTheSamePathInTheFullSet()
        {
            var all = RunSimulator.SeededReturns(0.07, 0.15, 30, 25);
            Assert.Equal(all[17], RunSimulator.SeededReturns(0.07, 0.15, 30, 17, 1)[0]);
        }
    }
}
