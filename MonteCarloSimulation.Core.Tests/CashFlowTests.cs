namespace MonteCarloSimulation.Core.Tests
{
    // The Scenario runner's year table shows each year's total withdrawals (income included), its total taxes, and the
    // net between them. That net must be exactly the money the year used: its spending, any Medicare IRMAA surcharge,
    // and whatever income beyond spending was saved to Brokerage.
    public class CashFlowTests
    {
        public static TheoryData<WithdrawalStrategy, ConversionTaxFunding> Rules()
        {
            var data = new TheoryData<WithdrawalStrategy, ConversionTaxFunding>();
            foreach (var order in new[] { WithdrawalStrategy.TaxOptimized, WithdrawalStrategy.ProRata })
                foreach (var funding in Enum.GetValues<ConversionTaxFunding>())
                    data.Add(order, funding);
            return data;
        }

        [Theory]
        [MemberData(nameof(Rules))]
        public void EveryYear_WithdrawalsLessTaxes_AreTheMoneyTheYearUsed(WithdrawalStrategy order, ConversionTaxFunding funding)
        {
            // Retires at 57 (the 59.5 gate), Social Security from 67, RMDs from 75, an annuity bought with Tax Deferred money
            // at retirement paying more than the early years need and an after-tax DIA bought in 2030 paying from 2031, an
            // inheritance and a Tax Deferred rollover, and
            // conversions to the top of 22% (big enough to push the year's gains up)
            var parameters = new SimulationParameters
            {
                Years = 30, Iterations = 1, Withdrawal = 75_000,
                Birthdate = new DateOnly(1970, 3, 1), RetirementDate = new DateOnly(2027, 1, 1),
                InitialTaxableBalance = 1_700_000, InitialRothBasis = 20_000, InitialRothUnrealizedGain = 10_000,
                InitialBrokerageBasis = 100_000, InitialBrokerageUnrealizedGain = 300_000,
                Mean = 0.07, StdDev = 0.12, MoneyArrivals = [new MoneyArrival(100_000, 5), new MoneyArrival(300_000, 3, MoneyKind.TaxDeferred)],
                SocialSecurityStartDate = new DateOnly(2037, 3, 1), SocialSecurityMonthlyAmount = 2_750,
                AnnualStandardDeduction = 16_000, EnableRothConversions = true, ConversionTaxFunding = funding,
                WithdrawalStrategy = order,
                Annuities =
                [
                    new Annuity
                    {
                        MonthlyPayment = 4_900, FirstPayment = new DateOnly(2027, 1, 1), Basis = 0, AnnualIncrease = 0.02,
                        Purchase = new PlannedPurchase(new DateOnly(2027, 1, 1), PurchaseSource.TaxDeferred, 800_000)
                    },
                    new Annuity
                    {
                        MonthlyPayment = 1_500, FirstPayment = new DateOnly(2031, 6, 10), Basis = 250_000,
                        Purchase = new PlannedPurchase(new DateOnly(2030, 1, 1), PurchaseSource.AfterTax, 250_000)
                    }
                ],
                ScenarioDescription = "cash flow"
            };
            var timeline = RetirementTimeline.Build(parameters);
            var strategy = WithdrawalStrategies.For(order);
            var ceiling = ConversionTargets.CeilingFor(RothConversionTarget.Bracket22);
            int years = 0;

            for (int seed = 0; seed < 20; seed++)
            {
                var run = RunSimulator.Simulate(parameters, timeline, strategy, new Random(seed), ceiling, out _);
                foreach (var y in run.Years)
                {
                    if (run.FailureYear == y.Year) continue; // a shortfall year couldn't cover its need
                    double withdrawals = y.WageIncome + y.SocialSecurityIncome + y.AnnuityIncome + y.TaxableWithdrawal + y.BrokerageWithdrawal
                        + y.RothWithdrawal + y.RothConversionTaxWithheld;
                    double taxes = y.OrdinaryTaxAmount + y.CapitalGainsTaxAmount + y.PayrollTax;
                    double used = y.Withdrawal + y.IrmaaSurcharge + y.IncomeSurplusToBrokerage + y.RmdSurplusToBrokerage + y.RothContribution;
                    Assert.Equal(used, withdrawals - taxes, tolerance: 1e-6);
                    years++;
                }
            }
            Assert.True(years > 300);
        }

        public static TheoryData<WithdrawalStrategy, PurchaseSource, int> Purchases()
        {
            var data = new TheoryData<WithdrawalStrategy, PurchaseSource, int>();
            foreach (var order in new[] { WithdrawalStrategy.TaxOptimized, WithdrawalStrategy.ProRata })
            {
                foreach (var source in Enum.GetValues<PurchaseSource>())
                    data.Add(order, source, 3);
                // Bought with after-tax money on January 1, right after the inheritance lands in Brokerage
                data.Add(order, PurchaseSource.AfterTax, 1);
            }
            return data;
        }

        [Theory]
        [MemberData(nameof(Purchases))]
        public void EveryYear_WithAPlannedPurchase_WithdrawalsLessTaxes_AreStillTheMoneyTheYearUsed(WithdrawalStrategy order, PurchaseSource source, int month)
        {
            // A purchase in 2033 (in March, or on January 1 right after the year-5 inheritance arrives), with conversions
            // pushing the year's gains up. Brokerage is small next to the price, so some markets buy only part.
            var date = new DateOnly(2033, month, 1);
            var parameters = new SimulationParameters
            {
                Years = 30, Iterations = 1, Withdrawal = 70_000,
                Birthdate = new DateOnly(1966, 3, 1), RetirementDate = new DateOnly(2027, 1, 1),
                InitialTaxableBalance = 1_100_000, InitialRothBasis = 120_000, InitialRothUnrealizedGain = 80_000,
                InitialBrokerageBasis = 100_000, InitialBrokerageUnrealizedGain = 250_000,
                Mean = 0.07, StdDev = 0.12, MoneyArrivals = [new MoneyArrival(400_000, 5)],
                SocialSecurityStartDate = new DateOnly(2034, 3, 1), SocialSecurityMonthlyAmount = 2_750,
                AnnualStandardDeduction = 16_000, EnableRothConversions = true,
                WithdrawalStrategy = order,
                Annuities =
                [
                    new Annuity
                    {
                        MonthlyPayment = 2_100, FirstPayment = date, Basis = source == PurchaseSource.TaxDeferred ? 0 : 350_000,
                        Purchase = new PlannedPurchase(date, source, 350_000)
                    }
                ],
                ScenarioDescription = "cash flow with a purchase"
            };
            var timeline = RetirementTimeline.Build(parameters);
            var strategy = WithdrawalStrategies.For(order);
            var ceiling = ConversionTargets.CeilingFor(RothConversionTarget.Bracket22);
            int purchaseYears = 0;

            for (int seed = 0; seed < 20; seed++)
            {
                var run = RunSimulator.Simulate(parameters, timeline, strategy, new Random(seed), ceiling, out _);
                foreach (var y in run.Years)
                {
                    if (run.FailureYear == y.Year) continue;
                    double withdrawals = y.WageIncome + y.SocialSecurityIncome + y.AnnuityIncome + y.TaxableWithdrawal + y.BrokerageWithdrawal
                        + y.RothWithdrawal + y.RothConversionTaxWithheld;
                    double taxes = y.OrdinaryTaxAmount + y.CapitalGainsTaxAmount + y.PayrollTax;
                    double used = y.Withdrawal + y.IrmaaSurcharge + y.IncomeSurplusToBrokerage + y.RmdSurplusToBrokerage + y.RothContribution;
                    Assert.Equal(used, withdrawals - taxes, tolerance: 1e-6);
                    if (y.AnnuityPurchasedEach[0] > 0) purchaseYears++;
                }
            }
            Assert.True(purchaseYears > 0);
        }

        public static TheoryData<WithdrawalStrategy, double, bool, ConversionTaxFunding, RothContributionRule> Jobs()
        {
            var data = new TheoryData<WithdrawalStrategy, double, bool, ConversionTaxFunding, RothContributionRule>();
            foreach (var order in new[] { WithdrawalStrategy.TaxOptimized, WithdrawalStrategy.ProRata })
                foreach (var pay in new[] { 15_000.0, 3_000.0 })
                    foreach (var married in new[] { false, true })
                        foreach (var funding in Enum.GetValues<ConversionTaxFunding>())
                            foreach (var rule in new[] { RothContributionRule.ZeroRateSale, RothContributionRule.AnySale })
                                data.Add(order, pay, married, funding, rule);
            return data;
        }

        [Theory]
        [MemberData(nameof(Jobs))]
        public void EveryYear_WithAJob_WagesLessAllTaxes_AreStillTheMoneyTheYearUsed(
            WithdrawalStrategy order, double monthlyPay, bool married, ConversionTaxFunding funding, RothContributionRule rule)
        {
            // A job paid more (or less) than the spending, ending mid-plan in a partial year, overlapping Social Security
            // and an annuity, with conversions to the top of 22%. Working years put money in Roth: from the pay's surplus,
            // or (paid less than the spending) from a Brokerage sale, which the identity counts as a withdrawal. The app's
            // rule sells only while the gains are taxed at 0%, which conversions to 22% leave no room for; the lab's
            // AnySale sells anyway, its gains tax included.
            var parameters = new SimulationParameters
            {
                Years = 30, Iterations = 1, Withdrawal = 75_000,
                Birthdate = new DateOnly(1966, 3, 1), RetirementDate = new DateOnly(2027, 1, 1),
                InitialTaxableBalance = 900_000, InitialRothBasis = 20_000, InitialRothUnrealizedGain = 10_000,
                InitialBrokerageBasis = 100_000, InitialBrokerageUnrealizedGain = 300_000,
                Mean = 0.07, StdDev = 0.12, MoneyArrivals = [new MoneyArrival(100_000, 5)],
                SocialSecurityStartDate = new DateOnly(2030, 3, 1), SocialSecurityMonthlyAmount = 2_750,
                AnnualStandardDeduction = married ? 32_000 : 16_000, EnableRothConversions = true, ConversionTaxFunding = funding,
                FilingStatus = married ? FilingStatus.MarriedJoint : FilingStatus.Single,
                WithdrawalStrategy = order, RothContributions = rule,
                Annuities =
                [
                    new Annuity
                    {
                        MonthlyPayment = 1_500, FirstPayment = new DateOnly(2029, 6, 10), Basis = 250_000,
                        Purchase = new PlannedPurchase(new DateOnly(2028, 1, 1), PurchaseSource.AfterTax, 250_000)
                    }
                ],
                Employment = new Employment(monthlyPay, new DateOnly(2020, 4, 15), new DateOnly(2032, 8, 31)),
                ScenarioDescription = "cash flow with a job"
            };
            var timeline = RetirementTimeline.Build(parameters);
            var strategy = WithdrawalStrategies.For(order);
            var ceiling = ConversionTargets.CeilingFor(RothConversionTarget.Bracket22);
            int workingYears = 0, contributingYears = 0, saleYears = 0;

            for (int seed = 0; seed < 20; seed++)
            {
                var run = RunSimulator.Simulate(parameters, timeline, strategy, new Random(seed), ceiling, out _);
                foreach (var y in run.Years)
                {
                    if (run.FailureYear == y.Year) continue;
                    double withdrawals = y.WageIncome + y.SocialSecurityIncome + y.AnnuityIncome + y.TaxableWithdrawal + y.BrokerageWithdrawal
                        + y.RothWithdrawal + y.RothConversionTaxWithheld;
                    double taxes = y.OrdinaryTaxAmount + y.CapitalGainsTaxAmount + y.PayrollTax;
                    double used = y.Withdrawal + y.IrmaaSurcharge + y.IncomeSurplusToBrokerage + y.RmdSurplusToBrokerage + y.RothContribution;
                    Assert.Equal(used, withdrawals - taxes, tolerance: 1e-6);
                    // Never more than the year allows, nor more than its pay (SC-002)
                    Assert.True(y.RothContribution <= timeline[y.Year].RothContributionLimit + 1e-9);
                    Assert.True(y.RothContribution <= y.WageIncome + 1e-9);
                    if (y.WageIncome > 0) workingYears++;
                    if (y.RothContribution > 0) contributingYears++;
                    if (y.RothContributionFromBrokerage > 0) saleYears++;
                }
            }
            Assert.True(workingYears >= 20 * 6);
            // Paid less than the spending, there's no surplus: any contribution is a Brokerage sale
            if (monthlyPay > 6_000 || rule == RothContributionRule.AnySale) Assert.True(contributingYears > 0);
            if (monthlyPay < 6_000 && rule == RothContributionRule.AnySale) Assert.True(saleYears > 0);
        }
    }
}
