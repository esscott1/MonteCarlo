namespace MonteCarloSimulation.Core
{
    // The employee's share of payroll tax (FICA) on a year's W-2 wages. It isn't income tax: it's reported on its own
    // (RunYearDetail.PayrollTax) and never enters the brackets, the 22% line or the conversion math.
    internal static class PayrollTax
    {
        // Social Security (OASDI): 6.2% of wages up to the year's wage base. 2026's is $184,500 (SSA, "Contribution and
        // Benefit Base", ssa.gov/oact/cola/cbb.html, and the 2026 COLA fact sheet); the model scales it by the year's
        // InflationFactor, like the bracket thresholds.
        public const double SocialSecurityWageBase2026 = 184_500;
        public const double SocialSecurityRate = 0.062;

        // Medicare (HI): 1.45% of all wages, plus the Additional Medicare Tax of 0.9% on wages above $200,000 (single) or
        // $250,000 (married filing jointly). Those two thresholds are set in the statute (IRC 3101(b)(2)) and aren't
        // indexed for inflation, so they stay fixed nominal amounts. The married threshold applies to the couple's
        // combined wages; with one job it's this job's.
        public const double MedicareRate = 0.0145;
        public const double AdditionalMedicareRate = 0.009;
        public const double AdditionalMedicareThresholdSingle = 200_000;
        public const double AdditionalMedicareThresholdMarried = 250_000;

        public static double For(double wages, double inflationFactor, FilingStatus status)
        {
            if (wages <= 0) return 0;
            double threshold = status == FilingStatus.MarriedJoint ? AdditionalMedicareThresholdMarried : AdditionalMedicareThresholdSingle;
            return SocialSecurityRate * Math.Min(wages, SocialSecurityWageBase2026 * inflationFactor)
                + MedicareRate * wages
                + AdditionalMedicareRate * Math.Max(0, wages - threshold);
        }
    }
}
