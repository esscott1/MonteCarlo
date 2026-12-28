namespace MonteCarloSimulation.Core
{
    // An income annuity the household buys during the plan (Purchase: its date, the money that pays and its price): a fixed
    // monthly payment from FirstPayment, paid monthly on that date's day of the month for the rest of the horizon, at the
    // share of it each simulated market could buy. There is no annuity already owned (#159). Like Social Security
    // it's income in the year received, never deposited into an account. The payment is nominal - not scaled by the
    // model's inflation - unless AnnualIncrease (a COLA) raises it each January after the first payment's year.
    //
    // Taxes: a non-qualified annuity (bought with after-tax money) returns its Basis tax-free, Basis / 312 of each of
    // the first 312 payments (26 years; capped at the payment), and the rest of each payment is ordinary income; once
    // the basis is recovered the whole payment is ordinary income. A qualified one (inside a tax-deferred account) has
    // no basis: Basis 0, and every payment is ordinary income.
    public sealed record Annuity
    {
        // Payments over which the basis is recovered: 26 years of monthly payments.
        public const int BasisRecoveryPayments = 26 * 12;

        // The app's one COLA: 2% each January. A COLA annuity bought for the same money starts lower than a level one;
        // the app assumes its first year's payment is 90% of the level payment (the SPIA index quotes level payouts only).
        public const double ColaIncrease = 0.02;
        public const double ColaFirstYearFactor = 0.9;

        // The date a household is 59½: six months after its 59th birthday, the IRS's reading (DateOnly.AddMonths clamps
        // to the month's last day, so a birthday on August 31 gives the last day of February).
        public static DateOnly FiftyNineAndAHalf(DateOnly birthdate) => birthdate.AddYears(59).AddMonths(6);

        // Whether an annuity bought with Tax Deferred money whose payments start on `firstPayment` (a SPIA's purchase date,
        // a DIA's start date) may have the COLA. Before 59½, payments out of a Tax Deferred account avoid the 10%
        // early-withdrawal penalty only as substantially equal periodic payments (section 72(t)): a level life annuity
        // qualifies, a COLA's rising payments don't. An annuity bought with after-tax money (non-qualified) is exempt under
        // section 72(q)(2)(I), so it isn't limited. The engine's own 59½ gate (RetirementYear.AgeEligible, judged at each
        // model year's start) is a separate, yearly approximation.
        public static bool ColaAllowedFromTaxDeferred(DateOnly birthdate, DateOnly firstPayment) =>
            firstPayment >= FiftyNineAndAHalf(birthdate);

        // The first payment's amount, in actual (nominal) dollars.
        public double MonthlyPayment { get; init; }
        public DateOnly FirstPayment { get; init; }
        // The after-tax money paid in, recovered tax-free; 0 for an annuity inside a tax-deferred account.
        public double Basis { get; init; }
        // The yearly cost-of-living increase (0.02 = 2%), applied each January after the first payment's year; 0 for none.
        public double AnnualIncrease { get; init; }
        // How it's bought: on the purchase date, with Tax Deferred or after-tax money (PlannedPurchase).
        public required PlannedPurchase Purchase { get; init; }

        // Each payment in `calendarYear` (every payment in a calendar year is the same).
        internal double PaymentIn(int calendarYear) =>
            MonthlyPayment * Math.Pow(1 + AnnualIncrease, Math.Max(0, calendarYear - FirstPayment.Year));

        // The tax-free part of each payment while the basis is being recovered.
        internal double ExcludedPerPayment(double payment) => Math.Min(Basis / BasisRecoveryPayments, payment);
    }
}
