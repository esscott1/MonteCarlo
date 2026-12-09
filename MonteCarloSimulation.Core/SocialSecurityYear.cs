namespace MonteCarloSimulation.Core
{
    // Social Security is income in the year received, never deposited into an account. Its taxable share is
    // ordinary income stacked in the brackets on top of any wages (WageYear), with everything else - the annuities, Tax
    // Deferred draws, conversions - stacked on top of it. Its after-tax amount reduces what the portfolio must supply this
    // year. Any after-tax excess over the year's spending is Surplus, saved to Brokerage as basis.
    internal readonly record struct SocialSecurityYear(double Gross, double Taxable, double Tax, double Need, double Surplus)
    {
        // baseIncome: the ordinary income already stacked below it this year (the wages; 0 without a job)
        public static SocialSecurityYear Compute(double benefit, TaxYear taxYear, double spending, double baseIncome = 0)
        {
            double taxable = TaxAssumptions.SsTaxableFraction * benefit;
            double tax = baseIncome > 0 ? taxYear.IncrementalOrdinaryTax(baseIncome, taxable) : taxYear.OrdinaryTax(taxable);
            double net = benefit - tax;
            return new SocialSecurityYear(benefit, taxable, tax, Math.Max(0, spending - net), Math.Max(0, net - spending));
        }
    }
}
