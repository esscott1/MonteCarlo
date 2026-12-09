namespace MonteCarloSimulation.Core.Tests
{
    // The employee's payroll tax on a year's wages (PayrollTax): 6.2% up to the wage base (scaled by inflation), 1.45% on
    // everything, and 0.9% above the fixed Additional Medicare thresholds.
    public class PayrollTaxTests
    {
        [Fact]
        public void BelowTheWageBase_IsSevenPointSixFivePercent()
        {
            Assert.Equal(100_000 * 0.0765, PayrollTax.For(100_000, 1.0, FilingStatus.Single), 9);
        }

        [Fact]
        public void AboveTheWageBase_SocialSecurityStopsAtTheBase()
        {
            Assert.Equal(0.062 * 184_500 + 0.0145 * 190_000, PayrollTax.For(190_000, 1.0, FilingStatus.Single), 9);
        }

        [Fact]
        public void TheWageBaseScalesWithInflation_TheMedicareThresholdDoesNot()
        {
            // 1.2 × 184,500 = 221,400: all 220,000 is under the base, but 20,000 is above the single 200,000 threshold
            double wages = 220_000;
            Assert.Equal(0.062 * wages + 0.0145 * wages + 0.009 * 20_000, PayrollTax.For(wages, 1.2, FilingStatus.Single), 9);
        }

        [Fact]
        public void AdditionalMedicare_StartsAt200kSingle_And250kMarried()
        {
            double wages = 300_000;
            double common = 0.062 * 184_500 + 0.0145 * wages;
            Assert.Equal(common + 0.009 * 100_000, PayrollTax.For(wages, 1.0, FilingStatus.Single), 9);
            Assert.Equal(common + 0.009 * 50_000, PayrollTax.For(wages, 1.0, FilingStatus.MarriedJoint), 9);
            Assert.Equal(0.0765 * 240_000 - 0.062 * (240_000 - 184_500), PayrollTax.For(240_000, 1.0, FilingStatus.MarriedJoint) , 9);
        }

        [Fact]
        public void NoWages_NoTax()
        {
            Assert.Equal(0, PayrollTax.For(0, 1.3, FilingStatus.MarriedJoint));
        }
    }
}
