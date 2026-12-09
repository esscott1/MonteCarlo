namespace MonteCarloSimulation.Core
{
    // One year's pay from the job (Employment). Wages are ordinary income stacked first in the brackets (taxable Social
    // Security, the annuities, the RMD, Tax Deferred draws and conversions all stack on top of them); payroll tax is paid
    // out of them too but isn't income tax. What's left after both covers the year's need first; anything beyond it is
    // Surplus, saved to Brokerage as basis like surplus Social Security.
    internal readonly record struct WageYear(double Gross, double Tax, double PayrollTax, double Need, double Surplus)
    {
        // A year without pay: the need is unchanged.
        public static WageYear None(double need) => new(0, 0, 0, need, 0);

        public static WageYear Compute(double wages, double payrollTax, TaxYear taxYear, double need)
        {
            if (wages <= 0) return None(need);
            double tax = taxYear.OrdinaryTax(wages);
            double net = wages - tax - payrollTax;
            return new WageYear(wages, tax, payrollTax, Math.Max(0, need - net), Math.Max(0, net - need));
        }
    }
}
