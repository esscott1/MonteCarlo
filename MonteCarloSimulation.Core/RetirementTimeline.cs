namespace MonteCarloSimulation.Core
{
    // One model year: the part of a calendar year that falls inside the retirement window. The first year starts
    // on the retirement date and the last ends on its anniversary, so both are partial unless retirement starts
    // on January 1. Every dollar amount for the year is derived from here. RmdDivisor is the year's required minimum
    // distribution divisor (RequiredMinimumDistributions), null before RMDs start. The annuities' income and taxable
    // part don't depend on markets either, so they're laid out here too, summed over every annuity (0 without one):
    // AnnuityPayments is the most payments any one of them makes, and AnnuityIncomeEach each one's income, in the
    // parameters' order (for the year table). So is the money arriving at the end of the year, summed by account
    // (MoneyArrival). The engine reads these fields; it never walks the lists itself. Planned is null unless an annuity is
    // bought during the plan (PlannedPurchase): then it holds what the run needs for those purchases this year. A job's
    // pay (Employment) is laid out here too: WageMonths paychecks, WageIncome their gross and PayrollTax the employee's
    // Social Security and Medicare tax on it (all 0 without a job). In a year with wages, RothContributionLimit is the most
    // the household may put into Roth IRAs (RothIraLimits: one IRA, two when married, each with the catch-up from the year
    // it turns 50) and RothPhaseOutLow/High the income range that phases it out, all inflated like the brackets (0 in
    // years without wages).
    internal sealed record RetirementYear(
        int Index,
        int CalendarYear,
        DateOnly Start,
        DateOnly End,
        double Fraction,
        double InflationFactor,
        double AgeAtStart,
        int SocialSecurityPayments,
        int AnnuityPayments,
        double AnnuityIncome,
        double AnnuityTaxable,
        int MedicareMonths,
        int MedicarePeople,
        double? RmdDivisor,
        TaxYear TaxYear,
        AmountList AnnuityIncomeEach,
        double ArrivalAfterTax,
        double ArrivalTaxDeferred,
        PlannedYear? Planned,
        int WageMonths = 0,
        double WageIncome = 0,
        double PayrollTax = 0,
        double RothContributionLimit = 0,
        double RothPhaseOutLow = 0,
        double RothPhaseOutHigh = 0)
    {
        // The 59.5 early-withdrawal gate, judged at the start of the year: turning 59.5 mid-year unlocks
        // Tax Deferred and Roth gains from the following year.
        public bool AgeEligible => AgeAtStart >= 59.5;
    }

    // One annuity's payments in a year, its gross income and the part that's ordinary income.
    internal readonly record struct PlannedAnnuityYear(int Payments, double Income, double Taxable);

    // A balance-funded purchase dated in this model year: the annuity it buys, where the price comes from, the price, and
    // FractionAfter, the part of the calendar year from the purchase date to the model year's end. Taking
    // price * (1 + rate * FractionAfter) after the year's growth leaves the balance the price leaving on its date would.
    internal readonly record struct ScheduledPurchase(int AnnuityIndex, PurchaseSource Source, double Price, double FractionAfter);

    // A year's part of the planned purchases (RetirementYear.Planned), laid out once per timeline:
    // - Income: per annuity, a balance-funded annuity's full-price payments this year (default for every other annuity);
    //   a run scales them by the share it bought. AnnuityIncome/AnnuityTaxable/AnnuityIncomeEach leave them out.
    // - Purchases: the balance-funded purchases dated this model year, in the annuities' order (usually none).
    // - ArrivalPurchasedEach: per annuity, the price a money-arriving purchase took from this year's arriving money.
    internal sealed record PlannedYear(PlannedAnnuityYear[] Income, ScheduledPurchase[] Purchases, AmountList ArrivalPurchasedEach);

    // Lays the retirement window - RetirementDate to Years later - onto calendar (tax) years. Deterministic: the
    // same parameters always give the same timeline, independent of today's date.
    internal static class RetirementTimeline
    {
        // The year of the bracket tables, and the "today's dollars" year for spending, Social Security and the
        // standard deduction. Inflation is compounded from here.
        public const int BaseYear = FederalTaxBrackets.Year;

        // 2.5% a year through the first 20 years of retirement (and any years before it), 1% after.
        private const double EarlyInflation = 0.025;
        private const double LateInflation = 0.01;
        private const int EarlyInflationRetirementYears = 20;

        public static IReadOnlyList<RetirementYear> Build(SimulationParameters parameters)
        {
            var retirement = parameters.RetirementDate;
            var end = retirement.AddYears(parameters.Years);
            var years = new List<RetirementYear>();
            var tables = FederalTaxBrackets.For(parameters.FilingStatus);
            var annuities = parameters.Annuities;
            bool anyPlanned = false, anyFromBalance = false;
            foreach (var annuity in annuities)
            {
                if (annuity.Purchase is not { } purchase) continue;
                anyPlanned = true;
                anyFromBalance |= purchase.FromBalance;
            }

            for (int calendarYear = retirement.Year; ; calendarYear++)
            {
                var yearStart = new DateOnly(calendarYear, 1, 1);
                var nextYearStart = yearStart.AddYears(1);
                var start = retirement > yearStart ? retirement : yearStart;
                var stop = end < nextYearStart ? end : nextYearStart;
                if (start >= stop) break;

                double fraction = (double)(stop.DayNumber - start.DayNumber) / (nextYearStart.DayNumber - yearStart.DayNumber);
                double inflationFactor = InflationFactor(calendarYear, retirement.Year);
                double ageAtStart = (start.DayNumber - parameters.Birthdate.DayNumber) / 365.25;
                int payments = SocialSecurityPayments(parameters.SocialSecurityStartDate, start, stop);
                int annuityPayments = 0;
                double annuityIncome = 0, annuityTaxable = 0;
                var annuityIncomeEach = new double[annuities.Count];
                var plannedIncome = anyFromBalance ? new PlannedAnnuityYear[annuities.Count] : [];
                for (int i = 0; i < annuityIncomeEach.Length; i++)
                {
                    var (eachPayments, eachIncome, eachTaxable) = AnnuityYearIncome(annuities[i], calendarYear, start, stop);
                    // A balance-funded annuity pays only the share a run buys, so the run adds it
                    if (annuities[i].Purchase is { FromBalance: true })
                    {
                        plannedIncome[i] = new PlannedAnnuityYear(eachPayments, eachIncome, eachTaxable);
                        continue;
                    }
                    annuityPayments = Math.Max(annuityPayments, eachPayments);
                    annuityIncome += eachIncome;
                    annuityTaxable += eachTaxable;
                    annuityIncomeEach[i] = eachIncome;
                }
                double arrivalAfterTax = 0, arrivalTaxDeferred = 0;
                var arrivalPurchasedEach = anyPlanned ? new double[annuities.Count] : [];
                for (int a = 0; a < parameters.MoneyArrivals.Count; a++)
                {
                    var arrival = parameters.MoneyArrivals[a];
                    if (arrival.Year != years.Count) continue;
                    // A purchase paid with this money takes its price as the money arrives
                    double amount = arrival.Amount - (anyPlanned ? PurchasedFrom(annuities, a, arrivalPurchasedEach) : 0);
                    if (arrival.Kind == MoneyKind.TaxDeferred) arrivalTaxDeferred += amount;
                    else arrivalAfterTax += amount;
                }
                int medicareMonths = MedicareMonths(parameters.Birthdate, start, stop);
                double? rmdDivisor = RequiredMinimumDistributions.DivisorFor(parameters.Birthdate, calendarYear);
                var taxYear = TaxYear.For(tables, parameters.AnnualStandardDeduction * inflationFactor, inflationFactor);
                int wageMonths = 0;
                double wageIncome = 0, payrollTax = 0;
                if (parameters.Employment is { } job)
                {
                    // Paychecks from the job's start through its last day worked, inside this model year
                    var lastDay = job.End.AddDays(1);
                    wageMonths = SocialSecurityPayments(job.Start, start, stop < lastDay ? stop : lastDay);
                    wageIncome = job.MonthlyGross * inflationFactor * wageMonths;
                    payrollTax = Core.PayrollTax.For(wageIncome, inflationFactor, parameters.FilingStatus);
                }
                double rothLimit = 0, rothPhaseOutLow = 0, rothPhaseOutHigh = 0;
                if (wageIncome > 0)
                {
                    // A Roth contribution needs earned income, so only a year with wages has a limit. The catch-up starts
                    // in the calendar year the household turns 50, as the RMD age is judged.
                    bool catchUp = calendarYear - parameters.Birthdate.Year >= RothIraLimits.CatchUpAge;
                    rothLimit = RothIraLimits.People(parameters.FilingStatus)
                        * (RothIraLimits.Limit2026 + (catchUp ? RothIraLimits.CatchUp2026 : 0)) * inflationFactor;
                    var (low, high) = RothIraLimits.PhaseOut(parameters.FilingStatus);
                    rothPhaseOutLow = low * inflationFactor;
                    rothPhaseOutHigh = high * inflationFactor;
                }

                years.Add(new RetirementYear(years.Count, calendarYear, start, stop, fraction, inflationFactor, ageAtStart, payments,
                    annuityPayments, annuityIncome, annuityTaxable, medicareMonths, tables.MedicarePeople, rmdDivisor, taxYear,
                    annuityIncomeEach.Length == 0 ? AmountList.Empty : new AmountList(annuityIncomeEach), arrivalAfterTax, arrivalTaxDeferred,
                    anyPlanned
                        ? new PlannedYear(plannedIncome, ScheduledIn(annuities, start, stop, nextYearStart.DayNumber - yearStart.DayNumber),
                            new AmountList(arrivalPurchasedEach))
                        : null,
                    wageMonths, wageIncome, payrollTax, rothLimit, rothPhaseOutLow, rothPhaseOutHigh));
            }

            return years;
        }

        // What purchases paid with money-arriving row `arrivalIndex` take from it, noting each one's price in `purchasedEach`.
        private static double PurchasedFrom(IReadOnlyList<Annuity> annuities, int arrivalIndex, double[] purchasedEach)
        {
            double taken = 0;
            for (int i = 0; i < annuities.Count; i++)
            {
                if (annuities[i].Purchase is not { Source: PurchaseSource.MoneyArriving } purchase || purchase.ArrivalIndex != arrivalIndex) continue;
                purchasedEach[i] += purchase.Price;
                taken += purchase.Price;
            }
            return taken;
        }

        // The balance-funded purchases dated in [from, to), in the annuities' order.
        private static ScheduledPurchase[] ScheduledIn(IReadOnlyList<Annuity> annuities, DateOnly from, DateOnly to, int daysInYear)
        {
            List<ScheduledPurchase>? scheduled = null;
            for (int i = 0; i < annuities.Count; i++)
            {
                if (annuities[i].Purchase is not { FromBalance: true } purchase || purchase.Date < from || purchase.Date >= to) continue;
                double fractionAfter = (double)(to.DayNumber - purchase.Date.DayNumber) / daysInYear;
                (scheduled ??= []).Add(new ScheduledPurchase(i, purchase.Source, purchase.Price, fractionAfter));
            }
            return scheduled is null ? [] : [.. scheduled];
        }

        // Cumulative inflation from BaseYear to `calendarYear`.
        public static double InflationFactor(int calendarYear, int retirementYear)
        {
            double factor = 1.0;
            for (int year = BaseYear; year < calendarYear; year++)
                factor *= 1 + (year < retirementYear + EarlyInflationRetirementYears ? EarlyInflation : LateInflation);
            return factor;
        }

        // Months of Medicare coverage in [from, to): coverage starts on the first day of the 65th-birthday month. A
        // married household's spouse is assumed the same age, so both start together (RetirementYear.MedicarePeople).
        // Counted like monthly payments due on the 1st.
        public static int MedicareMonths(DateOnly birthdate, DateOnly from, DateOnly to)
        {
            var sixtyFive = birthdate.AddYears(65);
            return SocialSecurityPayments(new DateOnly(sixtyFive.Year, sixtyFive.Month, 1), from, to);
        }

        // The annuity's payments falling in [from, to) (a calendar year's part of the window), their gross amount, and
        // the part that's ordinary income: all of it, less Basis / 312 of each payment among the first 312 - counted
        // from the first payment, even one before the window starts.
        public static (int Payments, double Income, double Taxable) AnnuityYearIncome(Annuity? annuity, int calendarYear, DateOnly from, DateOnly to)
        {
            if (annuity is null) return (0, 0, 0);
            int payments = SocialSecurityPayments(annuity.FirstPayment, from, to);
            if (payments == 0) return (0, 0, 0);
            double payment = annuity.PaymentIn(calendarYear);
            int paidBefore = SocialSecurityPayments(annuity.FirstPayment, annuity.FirstPayment, from);
            int recovering = Math.Min(payments, Math.Max(0, Annuity.BasisRecoveryPayments - paidBefore));
            double income = payment * payments;
            return (payments, income, income - recovering * annuity.ExcludedPerPayment(payment));
        }

        // Social Security pays monthly on the start date's day of the month (clamped to shorter months), beginning
        // on the start date. Counts the payments falling in [from, to).
        public static int SocialSecurityPayments(DateOnly firstPayment, DateOnly from, DateOnly to)
        {
            if (firstPayment >= to) return 0;

            // Start a month early to be safe about month-length clamping, then count exactly.
            int n = Math.Max(0, (from.Year - firstPayment.Year) * 12 + from.Month - firstPayment.Month - 1);
            int count = 0;
            for (var payment = firstPayment.AddMonths(n); payment < to; payment = firstPayment.AddMonths(++n))
            {
                if (payment >= from) count++;
            }
            return count;
        }
    }
}
