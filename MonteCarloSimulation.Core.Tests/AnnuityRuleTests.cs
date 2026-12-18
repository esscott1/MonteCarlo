namespace MonteCarloSimulation.Core.Tests
{
    // The date a household is 59½ (six months after the 59th birthday, the IRS's reading) and the rule built on it: a COLA
    // annuity bought with Tax Deferred money needs a purchase date on or after that date (section 72(t)).
    public class AnnuityRuleTests
    {
        [Theory]
        [InlineData("1969-07-07", "2029-01-07")] // an ordinary date
        [InlineData("1967-08-31", "2027-02-28")] // February has no 31st: its last day, in a common year
        [InlineData("1968-08-31", "2028-02-29")] // and in a leap year
        [InlineData("1968-02-29", "2027-08-28")] // years first (2027-02-28), then six months
        [InlineData("1966-01-01", "2025-07-01")]
        public void FiftyNineAndAHalf_IsSixMonthsAfterThe59thBirthday(string birthdate, string expected)
        {
            Assert.Equal(DateOnly.Parse(expected), Annuity.FiftyNineAndAHalf(DateOnly.Parse(birthdate)));
        }

        [Fact]
        public void ColaFromTaxDeferred_IsAllowedFromThe59AndAHalfDate_NotTheDayBefore()
        {
            var born = new DateOnly(1969, 7, 7);

            Assert.False(Annuity.ColaAllowedFromTaxDeferred(born, new DateOnly(2027, 1, 1)));
            Assert.False(Annuity.ColaAllowedFromTaxDeferred(born, new DateOnly(2029, 1, 6)));
            Assert.True(Annuity.ColaAllowedFromTaxDeferred(born, new DateOnly(2029, 1, 7)));
            Assert.True(Annuity.ColaAllowedFromTaxDeferred(born, new DateOnly(2040, 1, 1)));
        }

        [Fact]
        public void ColaFromTaxDeferred_OnAMonthEndBirthday_FollowsTheClampedDate()
        {
            var born = new DateOnly(1967, 8, 31);

            Assert.False(Annuity.ColaAllowedFromTaxDeferred(born, new DateOnly(2027, 2, 27)));
            Assert.True(Annuity.ColaAllowedFromTaxDeferred(born, new DateOnly(2027, 2, 28)));
        }
    }
}
