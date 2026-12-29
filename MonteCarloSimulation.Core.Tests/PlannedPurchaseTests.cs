namespace MonteCarloSimulation.Core.Tests
{
    // Annuities bought during the plan (PlannedPurchase): the price leaves its money on the purchase date (Tax Deferred, or
    // after-tax money from Brokerage first and then Roth), the annuity pays from then on, and money that falls short buys
    // the share it can pay. Every market here grows exactly 5% a
    // year (StdDev 0), so each figure can be worked out by hand.
    public class PlannedPurchaseTests
    {
        private const double Rate = 0.05;

        private static SimulationParameters Household(DateOnly birth, params Annuity[] annuities) => new()
        {
            Years = 20, Iterations = 1, Withdrawal = 0,
            Birthdate = birth, RetirementDate = new DateOnly(2027, 1, 1),
            Mean = Rate, StdDev = 0,
            SocialSecurityStartDate = new DateOnly(2127, 1, 1),
            AnnualStandardDeduction = 16_000,
            // Pro-rata harvests no gains, so Brokerage's basis moves only with sales
            WithdrawalStrategy = WithdrawalStrategy.ProRata,
            Annuities = annuities,
            ScenarioDescription = "planned purchase"
        };

        private static IReadOnlyList<RunYearDetail> Run(SimulationParameters parameters, int seed = 0) =>
            RunSimulator.Simulate(parameters, RetirementTimeline.Build(parameters), WithdrawalStrategies.For(parameters.WithdrawalStrategy),
                new Random(seed)).Years;

        private static RunYearDetail In(IReadOnlyList<RunYearDetail> years, int calendarYear) => years.Single(y => y.CalendarYear == calendarYear);

        private static readonly DateOnly Born1960 = new(1960, 3, 1);

        [Fact]
        public void TaxDeferred_MovesThePriceOnItsDate_WithoutTax_AndEveryPaymentIsIncome()
        {
            var date = new DateOnly(2034, 7, 1);
            var parameters = Household(Born1960, new Annuity
            {
                MonthlyPayment = 2_400, FirstPayment = date, Basis = 0,
                Purchase = new PlannedPurchase(date, PurchaseSource.TaxDeferred, 400_000)
            });
            parameters.InitialTaxableBalance = 1_000_000;

            var years = Run(parameters);

            // Nothing is taken or paid before the purchase year
            double balance = 1_000_000;
            for (int year = 2027; year <= 2033; year++)
            {
                balance *= 1 + Rate;
                Assert.Equal(balance, In(years, year).TaxableBalance, 6);
                Assert.Equal([0.0], In(years, year).AnnuityIncomeEach);
                Assert.Equal([0.0], In(years, year).AnnuityPurchasedEach);
            }
            // The price leaves on July 1: the year's growth on it is only for the half year before
            balance *= 1 + Rate;
            var purchaseYear = In(years, 2034);
            Assert.Equal(balance - 400_000 * (1 + Rate * 184 / 365.0), purchaseYear.TaxableBalance, 6);
            Assert.Equal([400_000.0], purchaseYear.AnnuityPurchasedEach);
            Assert.Equal([1.0], purchaseYear.AnnuityPurchaseShareEach);
            // A transfer, not a withdrawal: no Tax Deferred draw and no tax on it
            Assert.Equal(0, purchaseYear.TaxableWithdrawal);
            Assert.Equal(6, purchaseYear.AnnuityPayments);
            Assert.Equal([6 * 2_400.0], purchaseYear.AnnuityIncomeEach);
            Assert.Equal(6 * 2_400, purchaseYear.AnnuityTaxableIncome, 9);
            Assert.Equal(12 * 2_400, In(years, 2035).AnnuityTaxableIncome, 9);
            Assert.Equal(0, purchaseYear.AnnuityPurchaseTax);
        }

        [Fact]
        public void AfterTax_BrokerageCoversIt_RealizesItsGains_AndTheirTaxIsPaidThatYear()
        {
            var date = new DateOnly(2030, 1, 1);
            var parameters = Household(Born1960, new Annuity
            {
                MonthlyPayment = 1_000, FirstPayment = date, Basis = 200_000,
                Purchase = new PlannedPurchase(date, PurchaseSource.AfterTax, 200_000)
            });
            parameters.InitialBrokerageBasis = 300_000;
            parameters.InitialBrokerageUnrealizedGain = 300_000;
            var timeline = RetirementTimeline.Build(parameters);

            var y = In(Run(parameters), 2030);

            double brokerage = 600_000 * Math.Pow(1 + Rate, 4);
            double gainFraction = (brokerage - 300_000) / brokerage;
            double price = 200_000 * (1 + Rate); // bought on the model year's first day: the whole year's growth
            double ordinary = 12 * (1_000 - 200_000 / 312.0);
            var taxYear = timeline.Single(t => t.CalendarYear == 2030).TaxYear;

            Assert.Equal([200_000.0], y.AnnuityPurchasedEach);
            // After-tax money: the basis comes back tax-free over 312 payments
            Assert.Equal(ordinary, y.AnnuityTaxableIncome, 6);
            // The purchase's gains, then a second sale paying their tax, whose own gains are taxed too
            double sale = y.BrokerageWithdrawal;
            Assert.True(sale > 0);
            Assert.Equal(gainFraction * (price + sale), y.RealizedGains, 4);
            Assert.Equal(taxYear.CapitalGainsTax(ordinary, gainFraction * (price + sale)), y.CapitalGainsTaxAmount, 4);
            // The sale pays exactly the year's capital gains tax, all of which the purchase caused
            Assert.Equal(y.CapitalGainsTaxAmount, sale, 4);
            Assert.Equal(y.CapitalGainsTaxAmount, y.AnnuityPurchaseTax, 4);
        }

        [Fact]
        public void AfterTax_WithNoBrokerage_Before59AndAHalf_RothPaysOnlyFromBasis_SoItBuysPart()
        {
            var date = new DateOnly(2028, 1, 1);
            var parameters = Household(new DateOnly(1975, 1, 1), new Annuity
            {
                MonthlyPayment = 600, FirstPayment = date, Basis = 100_000,
                Purchase = new PlannedPurchase(date, PurchaseSource.AfterTax, 100_000)
            });
            parameters.InitialRothBasis = 50_000;
            parameters.InitialRothUnrealizedGain = 250_000;

            var years = Run(parameters);

            // 53 in 2028: only the 50,000 of contributions can pay the 105,000 the price is at year end
            double share = 50_000 / (100_000 * (1 + Rate));
            var y = In(years, 2028);
            Assert.Equal(share, y.AnnuityPurchaseShareEach[0], 12);
            Assert.Equal(share * 100_000, y.AnnuityPurchasedEach[0], 6);
            // Payments and basis are that share of the planned ones, for the rest of the run
            Assert.Equal(12 * 600 * share, y.AnnuityIncomeEach[0], 6);
            Assert.Equal(12 * (600 - 100_000 / 312.0) * share, y.AnnuityTaxableIncome, 6);
            Assert.Equal(12 * 600 * share, In(years, 2035).AnnuityIncome, 6);
        }

        [Fact]
        public void TwoPurchasesFromOneSource_ArePaidInRowOrder()
        {
            var date = new DateOnly(2027, 1, 1);
            Annuity Bought(double monthly) => new()
            {
                MonthlyPayment = monthly, FirstPayment = date, Basis = 0,
                Purchase = new PlannedPurchase(date, PurchaseSource.TaxDeferred, 200_000)
            };
            var parameters = Household(Born1960, Bought(1_000), Bought(1_100));
            parameters.InitialTaxableBalance = 300_000;

            var y = In(Run(parameters), 2027);

            // 315,000 after the year's growth: the first takes 210,000, the second gets the 105,000 left
            Assert.Equal(1.0, y.AnnuityPurchaseShareEach[0]);
            Assert.Equal(0.5, y.AnnuityPurchaseShareEach[1], 9);
            Assert.Equal(12 * 1_100 * 0.5, y.AnnuityIncomeEach[1], 6);
        }

        [Fact]
        public void PlannedDia_PaysNothingBeforeItsStartDate()
        {
            var parameters = Household(Born1960, new Annuity
            {
                MonthlyPayment = 2_000, FirstPayment = new DateOnly(2031, 6, 1), Basis = 0,
                Purchase = new PlannedPurchase(new DateOnly(2030, 1, 1), PurchaseSource.TaxDeferred, 250_000)
            });
            parameters.InitialTaxableBalance = 1_000_000;

            var years = Run(parameters);

            Assert.Equal([250_000.0], In(years, 2030).AnnuityPurchasedEach);
            Assert.Equal([0.0], In(years, 2030).AnnuityIncomeEach);
            Assert.Equal(7, In(years, 2031).AnnuityPayments);
            Assert.Equal([7 * 2_000.0], In(years, 2031).AnnuityIncomeEach);
        }

        [Theory]
        [InlineData(MoneyKind.AfterTax)]
        [InlineData(MoneyKind.TaxDeferred)]
        public void AfterMoneyArrives_APurchaseFromTheAccountItLandedIn_BuysTheNextJanuary(MoneyKind kind)
        {
            // $1,000,000 arrives at the end of 2032 (model year 5) into Brokerage (after-tax) or Tax Deferred; on January 1,
            // 2033 a $400,000 SPIA paying from that day is bought from that account, as any balance purchase is
            var date = new DateOnly(2033, 1, 1);
            var source = kind == MoneyKind.AfterTax ? PurchaseSource.AfterTax : PurchaseSource.TaxDeferred;
            var parameters = Household(Born1960, new Annuity
            {
                MonthlyPayment = 2_000, FirstPayment = date, Basis = kind == MoneyKind.AfterTax ? 400_000 : 0,
                Purchase = new PlannedPurchase(date, source, 400_000)
            });
            parameters.InitialTaxableBalance = 500_000;
            parameters.MoneyArrivals = [new MoneyArrival(1_000_000, 5, kind)];
            parameters.StdDev = 0.15;

            foreach (int seed in new[] { 0, 1, 2 })
            {
                var years = Run(parameters, seed);
                // The money arrives in full, and nothing is bought in its year
                var arrival = In(years, 2032);
                Assert.Equal(1_000_000, kind == MoneyKind.AfterTax ? arrival.MoneyArrivedAfterTax : arrival.MoneyArrivedTaxDeferred);
                Assert.Equal([0.0], arrival.AnnuityPurchasedEach);
                Assert.Equal([0.0], In(years, 2031).AnnuityPurchasedEach);
                // The next year buys it, in full or the share its account can pay (Brokerage keeps room for the sale's tax)
                var first = In(years, 2033);
                double share = first.AnnuityPurchaseShareEach[0];
                Assert.InRange(share, double.Epsilon, 1);
                if (kind == MoneyKind.TaxDeferred) Assert.Equal(1.0, share);
                Assert.Equal(400_000 * share, first.AnnuityPurchasedEach[0], 6);
                Assert.Equal(24_000 * share, first.AnnuityIncomeEach[0], 6);
                Assert.Equal((kind == MoneyKind.AfterTax ? 12 * (2_000 - 400_000 / 312.0) : 24_000) * share, first.AnnuityTaxableIncome, 6);
            }
        }

        [Fact]
        public void WithoutAnnuities_TheYearReportsNone()
        {
            var parameters = Household(Born1960);
            parameters.InitialTaxableBalance = 500_000;

            foreach (var y in Run(parameters))
            {
                Assert.Empty(y.AnnuityPurchasedEach);
                Assert.Empty(y.AnnuityPurchaseShareEach);
                Assert.Empty(y.AnnuityIncomeEach);
                Assert.Equal(0, y.AnnuityPurchaseTax);
                Assert.Equal(0, y.AnnuityPurchaseFromRoth);
            }
        }

        [Fact]
        public void AfterTax_BrokerageShort_RothPaysTheRest_AndOnlyBrokeragesPartRealizesGains()
        {
            // 70 in 2030, so all of Roth can pay. After 2030's growth Brokerage is 200,000 * 1.05^4, half of it once gains
            // (basis 100,000); it keeps 20% of its gain for the sale's tax, and Roth pays the rest of the 315,000
            var date = new DateOnly(2030, 1, 1);
            var parameters = Household(Born1960, new Annuity
            {
                MonthlyPayment = 1_800, FirstPayment = date, Basis = 300_000,
                Purchase = new PlannedPurchase(date, PurchaseSource.AfterTax, 300_000)
            });
            parameters.InitialBrokerageBasis = 100_000;
            parameters.InitialBrokerageUnrealizedGain = 100_000;
            parameters.InitialRothBasis = 100_000;
            parameters.InitialRothUnrealizedGain = 200_000;

            var y = In(Run(parameters), 2030);

            double brokerage = 200_000 * Math.Pow(1 + Rate, 4);
            double gain = brokerage - 100_000;
            double room = brokerage - 0.20 * gain;
            double needed = 300_000 * (1 + Rate);
            Assert.Equal(1.0, y.AnnuityPurchaseShareEach[0]);
            Assert.Equal(300_000, y.AnnuityPurchasedEach[0], 6);
            Assert.Equal(needed - room, y.AnnuityPurchaseFromRoth, 6);
            // The Roth part is tax-free: Brokerage's room paid the gains tax, so Roth gave only its part of the price
            Assert.Equal(0, y.RothWithdrawal);
            Assert.Equal(300_000 * Math.Pow(1 + Rate, 4) - (needed - room), y.RothBalance, 6);
            // The purchase's gains are the Brokerage sale's (the sale paying their tax adds its own)
            Assert.True(y.RealizedGains >= room * gain / brokerage - 1e-6);
            Assert.True(y.AnnuityPurchaseTax > 0);
        }

        [Fact]
        public void AfterTax_BothShort_Before59AndAHalf_BuysTheShareBrokerageAndRothBasisCanPay()
        {
            // 52 on the purchase date: Roth gives only its 50,000 of contributions. After the year's growth Brokerage is
            // 105,000 with a 5,000 gain, keeping 1,000 of room for the tax, so together they pay 154,000 of the 315,000
            var date = new DateOnly(2027, 1, 1);
            var parameters = Household(new DateOnly(1975, 1, 1), new Annuity
            {
                MonthlyPayment = 1_800, FirstPayment = date, Basis = 300_000,
                Purchase = new PlannedPurchase(date, PurchaseSource.AfterTax, 300_000)
            });
            parameters.InitialBrokerageBasis = 100_000;
            parameters.InitialRothBasis = 50_000;
            parameters.InitialRothUnrealizedGain = 250_000;

            var years = Run(parameters);

            double share = (104_000 + 50_000) / (300_000 * (1 + Rate));
            var y = In(years, 2027);
            Assert.Equal(share, y.AnnuityPurchaseShareEach[0], 12);
            Assert.Equal(share * 300_000, y.AnnuityPurchasedEach[0], 6);
            Assert.Equal(50_000, y.AnnuityPurchaseFromRoth, 6);
            // Payments and basis are that share of the planned ones, for the rest of the run
            Assert.Equal(12 * 1_800 * share, y.AnnuityIncomeEach[0], 6);
            Assert.Equal(12 * 1_800 * share, In(years, 2035).AnnuityIncome, 6);
        }
    }
}
