namespace MonteCarloSimulation.Core
{
    // One year's planned annuity purchases in one run (PlannedPurchase, RetirementYear.Planned.Purchases).
    //
    // Buy runs right after the year's return. Each purchase takes price * (1 + rate * FractionAfter) from its source - the
    // balance the price leaving on its date would leave at year end - or, when the source has less, the share it can
    // pay, which the run's annuity then pays for the rest of the run. Tax Deferred money moves into a qualified annuity
    // without tax (a transfer, so the 59.5 gate doesn't apply). After-tax money comes from Brokerage first - a sale,
    // realizing its gain fraction, that keeps room for that gain's tax at the top 20% rate - and then from Roth, tax-free,
    // out of what's eligible (only basis before 59.5); the share bought is what both together can pay.
    //
    // PayGainsTax runs after the year's withdrawals and conversion: the purchase's gains sit on top of every other gain
    // that year, so their tax is the year's capital gains tax with them less the tax without them, at the year's final
    // ordinary income. Brokerage pays it with a sale grossed up on top of all those gains (as a conversion's tax sale
    // is), Roth pays what Brokerage can't, and anything left unpaid is a shortfall. Every other step already paid
    // exactly its own tax, so the year's total stays exact.
    internal readonly record struct PurchaseYear(
        double Gains, double TaxDeferredPrice, double Tax, double TaxSale, double TaxSaleGains, double TaxFromRoth, bool Short)
    {
        // The most a long-term gain is taxed: room Brokerage keeps for its own sale's tax
        private const double TopGainsRate = 0.20;

        public static readonly PurchaseYear None = default;

        // What Roth paid towards this year's after-tax purchases (Brokerage paid the rest of their price)
        public double FromRoth { get; init; }

        public static PurchaseYear Buy(Accounts accounts, ScheduledPurchase[] purchases, double rate, double[] shares, bool ageEligible)
        {
            double gains = 0, taxDeferredPrice = 0, fromRoth = 0;
            for (int i = 0; i < purchases.Length; i++)
            {
                var purchase = purchases[i];
                double needed = purchase.Price * (1 + rate * purchase.FractionAfter);
                double share;
                if (purchase.Source == PurchaseSource.TaxDeferred)
                {
                    share = needed > 0 ? Math.Clamp(accounts.Taxable / needed, 0, 1) : 1;
                    accounts.WithdrawTaxable(share * needed);
                    taxDeferredPrice += share * purchase.Price;
                }
                else
                {
                    // After-tax money: Brokerage first, keeping room for its sale's gains tax, then Roth (only its basis
                    // before 59.5) for the rest
                    double gainFraction = accounts.BrokerageGainFraction;
                    double brokerageRoom = Math.Max(0, accounts.Brokerage * (1 - TopGainsRate * gainFraction));
                    double rothRoom = Math.Max(0, accounts.EligibleRoth(ageEligible));
                    share = needed > 0 ? Math.Clamp((brokerageRoom + rothRoom) / needed, 0, 1) : 1;
                    double amount = share * needed;
                    double sale = Math.Min(amount, brokerageRoom);
                    double roth = amount - sale;
                    if (sale > 0)
                    {
                        gains += sale * gainFraction;
                        accounts.SellBrokerage(sale);
                    }
                    if (roth > 0)
                    {
                        accounts.WithdrawRoth(roth);
                        fromRoth += roth;
                    }
                }
                shares[purchase.AnnuityIndex] = share;
            }
            return new PurchaseYear(gains, taxDeferredPrice, 0, 0, 0, 0, false) { FromRoth = fromRoth };
        }

        // The tax on Gains, given the year's final ordinary income and every other gain realized that year.
        public PurchaseYear PayGainsTax(Accounts accounts, TaxYear taxYear, double ordinaryIncome, double otherGains, bool ageEligible)
        {
            if (Gains <= 0) return this;
            double gainsSoFar = otherGains + Gains;
            double tax = taxYear.CapitalGainsTax(ordinaryIncome, gainsSoFar) - taxYear.CapitalGainsTax(ordinaryIncome, otherGains);
            if (tax <= 0) return this with { Tax = 0 };

            double gainFraction = accounts.BrokerageGainFraction;
            double brokerage = Math.Max(0, accounts.Brokerage);
            double fromBrokerage = Math.Min(tax, taxYear.BrokerageNetCapacity(brokerage, gainFraction, ordinaryIncome, gainsSoFar));
            double sale = fromBrokerage > 0
                ? Math.Min(brokerage, taxYear.GrossUpBrokerageSale(fromBrokerage, gainFraction, ordinaryIncome, gainsSoFar))
                : 0;
            accounts.SellBrokerage(sale);

            double rest = tax - fromBrokerage;
            double fromRoth = Math.Min(Math.Max(0, rest), Math.Max(0, accounts.EligibleRoth(ageEligible)));
            accounts.WithdrawRoth(fromRoth);
            // The capital gains tax the purchase caused: its gains' tax, plus the tax on the sale that paid it
            return this with
            {
                Tax = tax + Math.Max(0, sale - fromBrokerage), TaxSale = sale, TaxSaleGains = sale * gainFraction, TaxFromRoth = fromRoth,
                Short = rest - fromRoth > 1e-6
            };
        }
    }
}
