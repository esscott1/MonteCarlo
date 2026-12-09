namespace MonteCarloSimulation.Core.Tests
{
    // One working year's Roth IRA contribution (RothContributionYear), with exact values. The plan starts on January 1,
    // 2026, so the year's inflation factor is 1 and the limits are the 2026 figures: $7,500, $1,100 more at 50+, the
    // phase-out $153,000-$168,000 single and $242,000-$252,000 married. With no standard deduction, gains are taxed at
    // 0% while ordinary income and gains together stay at or below $49,450.
    public class RothContributionTests
    {
        private static (RetirementYear Year, Accounts Accounts) Setup(
            int birthYear = 1977, FilingStatus status = FilingStatus.Single, double monthlyPay = 10_000,
            DateOnly? jobEnd = null, double brokerageBasis = 50_000, double brokerageGain = 50_000)
        {
            var parameters = new SimulationParameters
            {
                Years = 5, Iterations = 1, Withdrawal = 40_000,
                Birthdate = new DateOnly(birthYear, 6, 15), RetirementDate = new DateOnly(2026, 1, 1),
                SocialSecurityStartDate = new DateOnly(2045, 1, 1),
                InitialTaxableBalance = 500_000, InitialBrokerageBasis = brokerageBasis, InitialBrokerageUnrealizedGain = brokerageGain,
                InitialRothBasis = 20_000, InitialRothUnrealizedGain = 10_000,
                FilingStatus = status,
                Employment = new Employment(monthlyPay, new DateOnly(2026, 1, 1), jobEnd ?? new DateOnly(2027, 12, 31)),
                ScenarioDescription = "roth contribution"
            };
            return (RetirementTimeline.Build(parameters)[0], Accounts.FromParameters(parameters));
        }

        private static RothContributionYear Contribute(
            RetirementYear year, Accounts accounts, double wages, double surplus, double ordinaryIncome,
            double conversion = 0, double realizedGains = 0, RothContributionRule rule = RothContributionRule.ZeroRateSale) =>
            RothContributionYear.Contribute(accounts, year, year.TaxYear, wages, surplus, ordinaryIncome, conversion, realizedGains, rule);

        [Fact]
        public void ASurplusLargerThanTheLimit_GivesTheFullLimit_WithNoSale()
        {
            var (year, accounts) = Setup();
            var c = Contribute(year, accounts, wages: 120_000, surplus: 20_000, ordinaryIncome: 120_000);

            Assert.Equal(new RothContributionYear(7_500, 7_500, 0, 0), c);
            Assert.Equal(37_500, accounts.Roth, 9);
            Assert.Equal(27_500, accounts.RothBasis, 9);
            Assert.Equal(100_000, accounts.Brokerage, 9);
            Assert.Equal(50_000, accounts.BrokerageBasis, 9);
        }

        [Fact]
        public void WagesBelowTheLimit_CapTheContribution()
        {
            var (year, accounts) = Setup(monthlyPay: 500);
            var c = Contribute(year, accounts, wages: year.WageIncome, surplus: 20_000, ordinaryIncome: 6_000);

            Assert.Equal(6_000, year.WageIncome, 9);
            Assert.Equal(6_000, c.Amount, 9);
        }

        [Fact]
        public void Married_GivesTwoIrasWorth_CappedAtTheWages()
        {
            var (year, accounts) = Setup(status: FilingStatus.MarriedJoint);
            Assert.Equal(15_000, Contribute(year, accounts, wages: 120_000, surplus: 50_000, ordinaryIncome: 120_000).Amount, 9);

            (year, accounts) = Setup(status: FilingStatus.MarriedJoint);
            Assert.Equal(12_000, Contribute(year, accounts, wages: 12_000, surplus: 50_000, ordinaryIncome: 12_000).Amount, 9);
        }

        [Fact]
        public void FiftyAndOver_AddsTheCatchUp()
        {
            var (year, accounts) = Setup(birthYear: 1976);
            Assert.Equal(8_600, Contribute(year, accounts, wages: 120_000, surplus: 20_000, ordinaryIncome: 120_000).Amount, 9);
        }

        [Theory]
        [InlineData(153_000, 7_500)]   // the low end: the full limit
        [InlineData(160_500, 3_750)]   // halfway
        [InlineData(168_000, 0)]       // the high end: nothing
        [InlineData(200_000, 0)]
        public void InsideThePhaseOut_TheLimitFallsLinearly(double income, double expected)
        {
            var (year, accounts) = Setup();
            var c = Contribute(year, accounts, wages: 120_000, surplus: 20_000, ordinaryIncome: income);
            Assert.Equal(expected, c.Amount, 9);
            if (expected == 0) Assert.Equal(RothContributionYear.None, c);
        }

        [Fact]
        public void AConversion_IsNotInThePhaseOutIncome_ButRealizedGainsAre()
        {
            var (year, accounts) = Setup();
            // 200,000 of ordinary income, 50,000 of it a conversion: Roth MAGI 150,000, below the phase-out
            Assert.Equal(7_500, Contribute(year, accounts, wages: 120_000, surplus: 20_000, ordinaryIncome: 200_000, conversion: 50_000).Amount, 9);

            (year, accounts) = Setup();
            // 150,000 ordinary plus 10,500 of gains: halfway through it
            Assert.Equal(3_750, Contribute(year, accounts, wages: 120_000, surplus: 20_000, ordinaryIncome: 150_000, realizedGains: 10_500).Amount, 9);
        }

        [Fact]
        public void NoSurplus_SellsBrokerage_WhileItsGainsAreTaxedAtZero()
        {
            var (year, accounts) = Setup();
            // 20,000 of ordinary income leaves 29,450 of 0% room: the whole 7,500 sells tax-free, half of it gain
            var c = Contribute(year, accounts, wages: 20_000, surplus: 0, ordinaryIncome: 20_000);

            Assert.Equal(new RothContributionYear(7_500, 0, 7_500, 3_750), c);
            Assert.Equal(92_500, accounts.Brokerage, 9);
            Assert.Equal(46_250, accounts.BrokerageBasis, 9);
            Assert.Equal(37_500, accounts.Roth, 9);
            Assert.Equal(27_500, accounts.RothBasis, 9);
        }

        [Fact]
        public void TheSale_StopsWhereItsGainsWouldBeTaxed()
        {
            var (year, accounts) = Setup();
            // 47,450 of ordinary income leaves 2,000 of 0% room: 4,000 sells (half gain) on top of a 1,000 surplus
            var c = Contribute(year, accounts, wages: 47_450, surplus: 1_000, ordinaryIncome: 47_450);
            Assert.Equal(new RothContributionYear(5_000, 1_000, 4_000, 2_000), c);
            Assert.Equal(0, year.TaxYear.CapitalGainsTax(47_450, c.SaleGains), 9);

            // Gains already realized this year use the room first
            (year, accounts) = Setup();
            c = Contribute(year, accounts, wages: 47_450, surplus: 1_000, ordinaryIncome: 47_450, realizedGains: 1_500);
            Assert.Equal(new RothContributionYear(2_000, 1_000, 1_000, 500), c);

            // No room left: only the surplus
            (year, accounts) = Setup();
            c = Contribute(year, accounts, wages: 120_000, surplus: 2_000, ordinaryIncome: 120_000);
            Assert.Equal(new RothContributionYear(2_000, 2_000, 0, 0), c);
            Assert.Equal(100_000, accounts.Brokerage, 9);
        }

        [Fact]
        public void AnySale_SellsBrokerage_GrossedUpForItsGainsTax()
        {
            var (year, accounts) = Setup();
            // The lab's R1. Half of every Brokerage dollar is gain, taxed at 15% on top of 120,000 of ordinary income
            var c = Contribute(year, accounts, wages: 120_000, surplus: 0, ordinaryIncome: 120_000, rule: RothContributionRule.AnySale);

            double sale = 7_500 / (1 - 0.5 * 0.15);
            Assert.Equal(7_500, c.Amount, 9);
            Assert.Equal(0, c.FromSurplus);
            Assert.Equal(sale, c.Sale, 9);
            Assert.Equal(sale * 0.5, c.SaleGains, 9);
            Assert.Equal(100_000 - sale, accounts.Brokerage, 9);
            Assert.Equal(50_000 * (100_000 - sale) / 100_000, accounts.BrokerageBasis, 9);
            Assert.Equal(37_500, accounts.Roth, 9);
            Assert.Equal(27_500, accounts.RothBasis, 9);
        }

        [Fact]
        public void SurplusOnly_NeverSells_AndNone_NeverContributes()
        {
            var (year, accounts) = Setup();
            var c = Contribute(year, accounts, wages: 20_000, surplus: 3_000, ordinaryIncome: 20_000, rule: RothContributionRule.SurplusOnly);
            Assert.Equal(new RothContributionYear(3_000, 3_000, 0, 0), c);
            Assert.Equal(100_000, accounts.Brokerage, 9);

            (year, accounts) = Setup();
            Assert.Equal(RothContributionYear.None,
                Contribute(year, accounts, wages: 20_000, surplus: 3_000, ordinaryIncome: 20_000, rule: RothContributionRule.None));
            Assert.Equal(30_000, accounts.Roth, 9);
        }

        [Fact]
        public void PartOfTheSurplus_ThenASaleForTheRest()
        {
            var (year, accounts) = Setup(brokerageBasis: 100_000, brokerageGain: 0);
            var c = Contribute(year, accounts, wages: 120_000, surplus: 2_000, ordinaryIncome: 120_000);

            // An all-basis Brokerage realizes no gain, so it sells whatever the 0% room, exactly what it nets
            Assert.Equal(new RothContributionYear(7_500, 2_000, 5_500, 0), c);
            Assert.Equal(94_500, accounts.Brokerage, 9);
        }

        [Fact]
        public void AnEmptyBrokerage_GivesOnlyTheSurplus()
        {
            var (year, accounts) = Setup(brokerageBasis: 0, brokerageGain: 0);
            var c = Contribute(year, accounts, wages: 120_000, surplus: 3_000, ordinaryIncome: 120_000);

            Assert.Equal(new RothContributionYear(3_000, 3_000, 0, 0), c);
            Assert.Equal(0, accounts.Brokerage);
        }

        [Fact]
        public void APartialWorkingYear_GetsTheAnnualLimit_CappedAtItsWages()
        {
            // Three paychecks of 2,000
            var (year, accounts) = Setup(monthlyPay: 2_000, jobEnd: new DateOnly(2026, 3, 31));
            Assert.Equal(6_000, year.WageIncome, 9);
            Assert.Equal(7_500, year.RothContributionLimit, 9);
            Assert.Equal(6_000, Contribute(year, accounts, wages: year.WageIncome, surplus: 0, ordinaryIncome: 6_000).Amount, 9);

            // Three paychecks of 10,000: the whole annual limit
            (year, accounts) = Setup(monthlyPay: 10_000, jobEnd: new DateOnly(2026, 3, 31));
            Assert.Equal(7_500, Contribute(year, accounts, wages: year.WageIncome, surplus: 50_000, ordinaryIncome: 30_000).Amount, 9);
        }

        [Fact]
        public void TheSurplusTaken_ComesFromPayFirst_ThenSocialSecurity_AnnuityIncome_AndTheRmd()
        {
            var c = new RothContributionYear(7_500, 7_500, 0, 0);
            Assert.Equal((0.0, 0.0, 500.0, 4_000.0), c.Deposits(3_000, 2_000, 3_000, 4_000));
            Assert.Equal((2_500.0, 1_000.0, 0.0, 0.0), c.Deposits(10_000, 1_000, 0, 0));
            Assert.Equal((10_000.0, 1_000.0, 2.0, 3.0), RothContributionYear.None.Deposits(10_000, 1_000, 2, 3));
        }
    }
}
