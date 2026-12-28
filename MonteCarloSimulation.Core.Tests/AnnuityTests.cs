namespace MonteCarloSimulation.Core.Tests
{
    // An income annuity: income like Social Security, its basis returned tax-free over the first 312 payments
    // (non-qualified), nothing tax-free when it was bought with Tax Deferred money (Basis 0). Every annuity is bought
    // (#159); the engine tests here buy it on the retirement date in a flat market with the price added to the paying
    // balance, so the money left is what it would be had the annuity already been owned.
    public class AnnuityTests
    {
        private const double Monthly = 2_600;
        private const double Basis = 400_000;
        private const double Excluded = Basis / 312; // 1,282.05 of each payment while the basis is recovered

        private static SimulationParameters Parameters(DateOnly retire, int years, Annuity? annuity) => new()
        {
            Years = years,
            Iterations = 1,
            Birthdate = new DateOnly(1960, 3, 1),
            RetirementDate = retire,
            SocialSecurityStartDate = retire.AddYears(100),
            AnnualStandardDeduction = 16_000,
            WithdrawalStrategy = WithdrawalStrategy.TaxOptimized,
            Annuities = annuity is null ? [] : [annuity],
            ScenarioDescription = "annuity test"
        };

        // An annuity bought on `bought` for `price`: with Tax Deferred money when it has no basis, else after-tax money
        private static Annuity Annuity(double monthly, DateOnly firstPayment, double basis, double price, DateOnly bought, double annualIncrease = 0) => new()
        {
            MonthlyPayment = monthly, FirstPayment = firstPayment, Basis = basis, AnnualIncrease = annualIncrease,
            Purchase = new PlannedPurchase(bought, basis > 0 ? PurchaseSource.AfterTax : PurchaseSource.TaxDeferred, price)
        };

        private static IReadOnlyList<RetirementYear> Timeline(DateOnly retire, int years, Annuity annuity) =>
            RetirementTimeline.Build(Parameters(retire, years, annuity));

        private static RetirementYear In(IReadOnlyList<RetirementYear> timeline, int calendarYear) =>
            timeline.Single(y => y.CalendarYear == calendarYear);

        // A year's full-price annuity figures, summed over every annuity: the most payments any one makes, the gross income
        // and its taxable part (what a run that bought every annuity in full receives)
        private static (int Payments, double Income, double Taxable) Year(RetirementYear year)
        {
            if (year.Planned is null) return (0, 0, 0);
            int payments = 0;
            double income = 0, taxable = 0;
            foreach (var each in year.Planned.Income)
            {
                payments = Math.Max(payments, each.Payments);
                income += each.Income;
                taxable += each.Taxable;
            }
            return (payments, income, taxable);
        }

        // --- The timeline: payments, gross income and its taxable part ---

        [Fact]
        public void Spia_PaysFromItsPurchase_AndReturnsBasisTaxFree()
        {
            var retire = new DateOnly(2027, 1, 1);
            var timeline = Timeline(retire, 30, Annuity(Monthly, retire, Basis, Basis, retire));

            var first = Year(In(timeline, 2027));
            Assert.Equal(12, first.Payments);
            Assert.Equal(12 * Monthly, first.Income, 9);
            Assert.Equal(12 * (Monthly - Excluded), first.Taxable, 9);
            // A fixed payment: no inflation, years later
            Assert.Equal(12 * Monthly, Year(In(timeline, 2040)).Income, 9);
        }

        [Fact]
        public void Dia_StartsOnItsDate_WithAPartialFirstYear()
        {
            var timeline = Timeline(new DateOnly(2027, 1, 1), 30,
                Annuity(Monthly, new DateOnly(2031, 4, 15), Basis, Basis, new DateOnly(2030, 1, 1)));

            Assert.Equal(0, Year(In(timeline, 2030)).Payments);
            Assert.Equal(0, Year(In(timeline, 2030)).Income);
            Assert.Equal(9, Year(In(timeline, 2031)).Payments); // April 15 through December 15
            Assert.Equal(9 * Monthly, Year(In(timeline, 2031)).Income, 9);
            Assert.Equal(12, Year(In(timeline, 2032)).Payments);
        }

        [Fact]
        public void Cola_RaisesThePaymentEachJanuary_AfterTheFirstPaymentsYear()
        {
            var timeline = Timeline(new DateOnly(2027, 1, 1), 30,
                Annuity(Monthly, new DateOnly(2031, 4, 15), Basis, Basis, new DateOnly(2030, 1, 1), annualIncrease: 0.02));

            Assert.Equal(9 * Monthly, Year(In(timeline, 2031)).Income, 9);
            Assert.Equal(12 * Monthly * 1.02, Year(In(timeline, 2032)).Income, 9);
            Assert.Equal(12 * Monthly * 1.02 * 1.02, Year(In(timeline, 2033)).Income, 6);
            // The tax-free part stays Basis / 312 a payment as the payment grows
            Assert.Equal(12 * (Monthly * 1.02 - Excluded), Year(In(timeline, 2032)).Taxable, 9);
        }

        [Fact]
        public void AfterPayment312_EveryPaymentIsTaxable()
        {
            // First payment July 1, 2027: 6 payments in 2027, so payment 312 is June 1, 2053
            var retire = new DateOnly(2027, 7, 1);
            var timeline = Timeline(retire, 30, Annuity(Monthly, retire, Basis, Basis, retire));

            Assert.Equal(6, Year(In(timeline, 2027)).Payments);
            Assert.Equal(12 * (Monthly - Excluded), Year(In(timeline, 2052)).Taxable, 9);
            Assert.Equal(12 * Monthly - 6 * Excluded, Year(In(timeline, 2053)).Taxable, 9); // 6 still recovering
            Assert.Equal(12 * Monthly, Year(In(timeline, 2054)).Taxable, 9);
            // The whole basis comes back, no more
            Assert.Equal(Basis, timeline.Sum(y => Year(y).Income - Year(y).Taxable), 6);
        }

        [Fact]
        public void BoughtWithTaxDeferredMoney_EveryPaymentIsTaxable()
        {
            var retire = new DateOnly(2027, 1, 1);
            var timeline = Timeline(retire, 30, Annuity(Monthly, retire, 0, 500_000, retire));

            Assert.All(timeline, y => Assert.Equal(Year(y).Income, Year(y).Taxable));
            Assert.Equal(12 * Monthly, Year(In(timeline, 2027)).Taxable, 9);
        }

        [Fact]
        public void NoAnnuity_AddsNothing()
        {
            var timeline = RetirementTimeline.Build(Parameters(new DateOnly(2027, 1, 1), 5, null));

            Assert.All(timeline, y => Assert.Null(y.Planned));
        }

        [Fact]
        public void TwoAnnuities_EachPayOnTheirOwnTerms()
        {
            // A qualified SPIA from retirement and a non-qualified DIA from April 15, 2031
            var retire = new DateOnly(2027, 1, 1);
            var spia = Annuity(1_000, retire, 0, 200_000, retire);
            var dia = Annuity(Monthly, new DateOnly(2031, 4, 15), Basis, Basis, new DateOnly(2030, 1, 1));
            var parameters = Parameters(retire, 30, null);
            parameters.Annuities = [spia, dia];

            var timeline = RetirementTimeline.Build(parameters);

            var before = In(timeline, 2030).Planned!.Income;
            Assert.Equal(12_000, before[0].Income, 9);
            Assert.Equal(0, before[1].Income);
            var first = In(timeline, 2031);
            Assert.Equal(12_000, first.Planned!.Income[0].Income, 9);
            Assert.Equal(9 * Monthly, first.Planned.Income[1].Income, 9);
            Assert.Equal(12_000 + 9 * (Monthly - Excluded), Year(first).Taxable, 9);
            // The year's payment count is the annuity paying most
            Assert.Equal(12, Year(first).Payments);
            // Each is exactly what it pays alone
            foreach (var year in timeline)
            {
                Assert.Equal(RetirementTimeline.AnnuityYearIncome(spia, year.CalendarYear, year.Start, year.End),
                    (year.Planned!.Income[0].Payments, year.Planned.Income[0].Income, year.Planned.Income[0].Taxable));
                Assert.Equal(RetirementTimeline.AnnuityYearIncome(dia, year.CalendarYear, year.Start, year.End),
                    (year.Planned.Income[1].Payments, year.Planned.Income[1].Income, year.Planned.Income[1].Taxable));
            }
        }

        // --- One year's annuity income ---

        [Fact]
        public void AnnuityYear_IsTaxedOnTopOfSocialSecurity_AndNetsAgainstTheNeed()
        {
            // 25,500 of taxable Social Security already uses the 16,000 deduction and 9,500 of the 10% bracket (to
            // 12,400): 15,000 more taxable is 2,900 at 10% + 12,100 at 12% = 1,742. Net 20,000 - 1,742 = 18,258.
            var taxYear = Core.TaxYear.For(FilingStatus.Single, 16_000, 1.0);

            var shortOfNeed = AnnuityYear.Compute(20_000, 15_000, taxYear, baseIncome: 25_500, need: 50_000);
            var aboveNeed = AnnuityYear.Compute(20_000, 15_000, taxYear, baseIncome: 25_500, need: 10_000);

            Assert.Equal(1_742, shortOfNeed.Tax, 6);
            Assert.Equal(50_000 - 18_258, shortOfNeed.Need, 6);
            Assert.Equal(0, shortOfNeed.Surplus);
            Assert.Equal(0, aboveNeed.Need);
            Assert.Equal(18_258 - 10_000, aboveNeed.Surplus, 6);
            Assert.Equal(AnnuityYear.None(50_000), AnnuityYear.Compute(0, 0, taxYear, 25_500, 50_000));
        }

        // --- Through the engine (a flat market: the price leaves the balance exactly) ---

        [Fact]
        public void Engine_QualifiedAnnuity_IsOrdinaryIncome_AndItsSurplusIsSaved()
        {
            // 2026, inflation factor 1: 31,200 a year, all ordinary income. 15,200 above the 16,000 deduction:
            // 12,400 at 10% + 2,800 at 12% = 1,576 tax. Net 29,624 against 20,000 of spending: 9,624 saved. The purchase
            // moves 500,000 of Tax Deferred money into the annuity: a transfer, neither a withdrawal nor income.
            var retire = new DateOnly(2026, 1, 1);
            var parameters = Parameters(retire, 3, Annuity(Monthly, retire, 0, 500_000, retire));
            parameters.Withdrawal = 20_000;
            parameters.InitialTaxableBalance = 500_000;

            var year0 = MonteCarloEngine.Run(parameters, new Random(0)).Result.Runs[0].Years[0];

            Assert.Equal([500_000.0], year0.AnnuityPurchasedEach);
            Assert.Equal(31_200, year0.AnnuityIncome, 9);
            Assert.Equal(31_200, year0.AnnuityTaxableIncome, 9);
            Assert.Equal(1_576, year0.AnnuityTax, 6);
            Assert.Equal(1_576, year0.OrdinaryTaxAmount, 6);
            Assert.Equal(31_200, year0.Magi, 6);
            Assert.Equal(12, year0.AnnuityPayments);
            Assert.Equal(0, year0.TaxableBalance, 6);
            Assert.Equal(9_624, year0.BrokerageBalance, 6);
            Assert.Equal(0, year0.TaxableWithdrawal + year0.BrokerageWithdrawal + year0.RothWithdrawal);
        }

        [Fact]
        public void Engine_NonQualifiedAnnuity_TaxesOnlyThePartAboveBasis()
        {
            // 12 * (2,600 - 1,282.05) = 15,815.38 taxable sits under the 16,000 deduction: no tax, all 31,200 net. Bought
            // with after-tax money from an all-basis Brokerage, so the purchase realizes no gain.
            var retire = new DateOnly(2026, 1, 1);
            var parameters = Parameters(retire, 3, Annuity(Monthly, retire, Basis, Basis, retire));
            parameters.Withdrawal = 20_000;
            parameters.InitialTaxableBalance = 500_000;
            parameters.InitialBrokerageBasis = Basis;

            var year0 = MonteCarloEngine.Run(parameters, new Random(0)).Result.Runs[0].Years[0];

            Assert.Equal(12 * (Monthly - Excluded), year0.AnnuityTaxableIncome, 9);
            Assert.Equal(0, year0.AnnuityTax);
            Assert.Equal(0, year0.AnnuityPurchaseTax);
            Assert.Equal(11_200, year0.BrokerageBalance, 6);
            Assert.Equal(12 * (Monthly - Excluded), year0.Magi, 6);
        }

        [Fact]
        public void Engine_TwoAnnuities_AreTaxedTogether_OnTopOfSocialSecurity()
        {
            // 2026, inflation factor 1. Social Security 24,000 (20,400 taxable) uses the 16,000 deduction and 4,400 of
            // the 10% bracket: 440 tax. The annuities' taxable 12,000 + 12 * (2,600 - 1,282.05) then fill the 8,000 left
            // at 10% and the rest at 12%.
            var retire = new DateOnly(2026, 1, 1);
            var parameters = Parameters(retire, 3, null);
            parameters.Annuities =
            [
                Annuity(1_000, retire, 0, 200_000, retire),
                Annuity(Monthly, retire, Basis, Basis, retire)
            ];
            parameters.InitialTaxableBalance = 200_000;
            parameters.InitialBrokerageBasis = Basis;
            parameters.SocialSecurityStartDate = retire;
            parameters.SocialSecurityMonthlyAmount = 2_000;
            parameters.Withdrawal = 20_000;

            var year0 = MonteCarloEngine.Run(parameters, new Random(0)).Result.Runs[0].Years[0];

            double taxable = 12_000 + 12 * (Monthly - Excluded);
            Assert.Equal([12_000, 12 * Monthly], year0.AnnuityIncomeEach);
            Assert.Equal(12_000 + 12 * Monthly, year0.AnnuityIncome, 9);
            Assert.Equal(taxable, year0.AnnuityTaxableIncome, 9);
            Assert.Equal(440, year0.SocialSecurityTax, 6);
            Assert.Equal(800 + 0.12 * (taxable - 8_000), year0.AnnuityTax, 6);
            Assert.Equal(year0.SocialSecurityTax + year0.AnnuityTax, year0.OrdinaryTaxAmount, 6);
        }

        [Fact]
        public void Engine_TaxDeferredDraws_StackOnTopOfTheAnnuity()
        {
            // A qualified annuity's 31,200 fills the deduction and the 10% bracket and reaches 2,800 into 12%, so
            // every Tax Deferred dollar drawn for the remaining spending is taxed at 12%.
            var retire = new DateOnly(2026, 1, 1);
            var parameters = Parameters(retire, 3, Annuity(Monthly, retire, 0, 500_000, retire));
            parameters.Withdrawal = 60_000;
            parameters.InitialTaxableBalance = 1_500_000;

            var year0 = MonteCarloEngine.Run(parameters, new Random(0)).Result.Runs[0].Years[0];

            double need = 60_000 - (31_200 - 1_576);
            Assert.Equal(need / 0.88, year0.TaxableWithdrawal, 4);
            Assert.Equal(need / 0.88 * 0.12, year0.TaxDeferredWithdrawalTax, 4);
        }
    }
}
