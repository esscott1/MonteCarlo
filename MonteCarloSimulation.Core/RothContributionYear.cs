namespace MonteCarloSimulation.Core
{
    // One working year's Roth IRA contribution. A contribution needs earned income, so it's made only in years with
    // wages, and it's the most the year allows: the timeline's limit (one IRA single, two married, each with the
    // catch-up at 50+, inflated), reduced linearly across the income phase-out, and never more than the year's wages.
    //
    // The money comes from the year's income surplus first (pay, Social Security, annuity income and the RMD beyond the
    // year's need: cash that would otherwise be saved to Brokerage, so it realizes nothing). The app's rule
    // (RothContributionRule.ZeroRateSale) makes up the rest with a Brokerage sale only as far as its gains stay in the
    // year's 0% band on top of its final ordinary income and every gain realized so far, so the sale pays no tax. The
    // Strategy Lab's AnySale sells beyond that, grossed up for the gains tax the way a conversion's or an annuity
    // purchase's tax sale is priced; SurplusOnly never sells. An empty Brokerage limits it to the surplus.
    //
    // The phase-out reads the year's Roth MAGI: its ordinary income without the conversion (Roth MAGI leaves conversion
    // income out) plus its realized gains, measured before the contribution's own sale and before 0% harvesting. Counting
    // the sale's gains would make the limit depend on itself; they're small next to the thresholds.
    internal readonly record struct RothContributionYear(double Amount, double FromSurplus, double Sale, double SaleGains)
    {
        public static readonly RothContributionYear None = default;

        public static RothContributionYear Contribute(
            Accounts accounts, RetirementYear year, TaxYear taxYear, double wages, double surplus,
            double ordinaryIncome, double conversionAmount, double realizedGains, RothContributionRule rule)
        {
            if (rule == RothContributionRule.None) return None;
            double limit = year.RothContributionLimit;
            if (limit <= 0 || wages <= 0) return None;

            double magi = ordinaryIncome - conversionAmount + realizedGains;
            double low = year.RothPhaseOutLow, high = year.RothPhaseOutHigh;
            double allowed = limit * Math.Clamp((high - magi) / (high - low), 0, 1);
            allowed = Math.Min(allowed, wages);
            if (allowed <= 0) return None;

            double fromSurplus = Math.Min(allowed, Math.Max(0, surplus));
            double rest = allowed - fromSurplus;
            double net = 0, sale = 0, saleGains = 0;
            if (rest > 0 && rule != RothContributionRule.SurplusOnly)
            {
                double gainFraction = accounts.BrokerageGainFraction;
                double brokerage = Math.Max(0, accounts.Brokerage);
                net = Math.Min(rest, taxYear.BrokerageNetCapacity(brokerage, gainFraction, ordinaryIncome, realizedGains));
                // Only what sells with its gains inside the 0% band (no tax, so the sale is what it nets)
                if (rule == RothContributionRule.ZeroRateSale && gainFraction > 0)
                    net = Math.Min(net, taxYear.ZeroRateGainRoom(ordinaryIncome, realizedGains) / gainFraction);
                if (net > 0)
                {
                    sale = Math.Min(brokerage, taxYear.GrossUpBrokerageSale(net, gainFraction, ordinaryIncome, realizedGains));
                    saleGains = sale * gainFraction;
                    accounts.SellBrokerage(sale);
                }
                else
                {
                    net = 0;
                }
            }

            double amount = fromSurplus + net;
            if (amount <= 0) return None;
            accounts.ContributeToRoth(amount);
            return new RothContributionYear(amount, fromSurplus, sale, saleGains);
        }

        // What's left of each surplus to save to Brokerage once the contribution took its part, in the order pay, Social
        // Security, annuity income, RMD. Without a contribution each is its surplus unchanged.
        public (double Wage, double SocialSecurity, double Annuity, double Rmd) Deposits(
            double wageSurplus, double ssSurplus, double annuitySurplus, double rmdSurplus)
        {
            double left = FromSurplus;
            double wage = Take(wageSurplus, ref left);
            double ss = Take(ssSurplus, ref left);
            double annuity = Take(annuitySurplus, ref left);
            double rmd = Take(rmdSurplus, ref left);
            return (wage, ss, annuity, rmd);
        }

        private static double Take(double surplus, ref double left)
        {
            if (left <= 0 || surplus <= 0) return surplus;
            double taken = Math.Min(surplus, left);
            left -= taken;
            return surplus - taken;
        }
    }
}
