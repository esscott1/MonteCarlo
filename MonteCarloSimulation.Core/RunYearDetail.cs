namespace MonteCarloSimulation.Core
{
    // One simulated year of one run. Built once per year by the engine and never mutated afterwards.
    public record RunYearDetail
    {
        // Model year index (0 = the retirement year) and the calendar (tax) year it is. YearFraction is the share of
        // the calendar year inside the retirement window - below 1 for a partial first or last year.
        public required int Year { get; init; }
        public required int CalendarYear { get; init; }
        public required double YearFraction { get; init; }
        public required double RateOfReturn { get; init; }
        // The year's annual return for each asset class, which the asset mix's weights blend into RateOfReturn exactly.
        // Null when the run has no asset mix (the Strategy Lab's single-return households). Reporting only.
        public double? StockReturn { get; init; }
        public double? BondReturn { get; init; }
        public double? CashReturn { get; init; }
        public required double ReturnAmount { get; init; }
        public required double Withdrawal { get; init; }
        public required double TaxableWithdrawal { get; init; }
        public required double BrokerageWithdrawal { get; init; }
        public required double RothWithdrawal { get; init; }
        public required double TaxRate { get; init; }
        public required double Balance { get; init; }
        public required double TaxableBalance { get; init; }
        public required double BrokerageBalance { get; init; }
        public required double RothBalance { get; init; }
        public required double OrdinaryTaxAmount { get; init; }
        public required double CapitalGainsTaxAmount { get; init; }
        public required double OrdinaryBracketRate { get; init; }
        public required double? AmountUntilNextBracket { get; init; }
        public required double? NextBracketRate { get; init; }
        // Marginal long-term capital gains bracket (0, 0.15, 0.20) at the top of the year's income stack - the
        // rate the next dollar of gain would face - and the gain dollars left before the next LTCG bracket.
        public required double CapitalGainsBracketRate { get; init; }
        public required double? AmountUntilNextCapitalGainsBracket { get; init; }
        public required double? NextCapitalGainsBracketRate { get; init; }
        // Gains realized at 0% by selling and immediately rebuying Brokerage holdings (a basis step-up; no cash moves)
        public required double HarvestedGains { get; init; }
        // Embedded gain realized by this year's Brokerage sales (spending and conversion-tax sales); the rest of
        // BrokerageWithdrawal was a tax-free return of basis. Reporting only.
        public required double RealizedGains { get; init; }
        // Gain dollars (realized plus harvested) taxed at 0% this year. Reporting only.
        public required double ZeroRateGains { get; init; }
        // Medicare IRMAA: this year's surcharge (from MAGI two years earlier, paid on top of spending), and this
        // year's MAGI - gross ordinary income plus all realized gains, harvested included - which sets the surcharge
        // two years from now.
        public required double IrmaaSurcharge { get; init; }
        public required double Magi { get; init; }
        public required bool AgeEligible { get; init; }
        public required double RothConversionAmount { get; init; }
        public required double RothConversionTax { get; init; }
        // The part of the conversion withheld for its tax (ordinary, and any capital gains tax it caused): money that
        // left Tax Deferred to pay tax rather than reaching Roth. 0 when Brokerage paid it all.
        public required double RothConversionTaxWithheld { get; init; }
        // Who paid the year's ordinary tax (reporting only; with WageTax, SocialSecurityTax and AnnuityTax these sum to
        // OrdinaryTaxAmount): the tax the Tax Deferred withdrawal adds on top of wages, Social Security and the annuity
        // (withheld from that withdrawal), and the conversion's ordinary tax split between the Brokerage sale and the
        // converted amount itself.
        public required double TaxDeferredWithdrawalTax { get; init; }
        public required double RothConversionOrdinaryTaxFromBrokerage { get; init; }
        public required double RothConversionOrdinaryTaxFromConversion { get; init; }
        public required double AgeInYear { get; init; }
        public required double TaxableWithdrawalPercentOfBalance { get; init; }
        public required double SocialSecurityIncome { get; init; }
        public required double SocialSecurityTax { get; init; }
        // Monthly Social Security payments received this year (fewer than 12 in the first year of benefits or a partial year)
        public required int SocialSecurityMonths { get; init; }
        // The annuities' payments this year (SimulationParameters.Annuities), summed: the gross amount, the part that's
        // ordinary income (the rest is a tax-free return of basis), the tax that part adds on top of taxable Social
        // Security (paid out of the payments), and the most monthly payments any one annuity made in the year. All 0
        // without an annuity. AnnuityIncomeEach is each annuity's gross amount, in the parameters' order.
        public required double AnnuityIncome { get; init; }
        public required double AnnuityTaxableIncome { get; init; }
        public required double AnnuityTax { get; init; }
        public required int AnnuityPayments { get; init; }
        public required IReadOnlyList<double> AnnuityIncomeEach { get; init; }
        // How many monthly payments each annuity made this year, beside AnnuityIncomeEach (one payment's amount is the
        // income over the count); empty without annuities
        public IReadOnlyList<double> AnnuityPaymentsEach { get; init; } = AmountList.Empty;
        // Annuity purchases (PlannedPurchase): the price each annuity's purchase paid this year, and the share of its
        // planned price that was (1 in full, less when its money fell short), in the parameters' order; empty lists without
        // annuities. The price isn't a withdrawal. AnnuityPurchaseTax is the capital gains tax an after-tax purchase's
        // Brokerage sale caused this year (part of CapitalGainsTaxAmount; the sale paying it is in BrokerageWithdrawal, or
        // RothWithdrawal when Brokerage fell short). AnnuityPurchaseFromRoth is the part of this year's after-tax purchases
        // Roth paid (Brokerage paid the rest); like the price, it isn't a withdrawal.
        public required IReadOnlyList<double> AnnuityPurchasedEach { get; init; }
        public required IReadOnlyList<double> AnnuityPurchaseShareEach { get; init; }
        public required double AnnuityPurchaseTax { get; init; }
        public required double AnnuityPurchaseFromRoth { get; init; }
        // Money arriving at the end of this year (SimulationParameters.MoneyArrivals): after-tax money deposited into
        // Brokerage as basis, and Tax Deferred money deposited into Tax Deferred. Not tax detail.
        public required double MoneyArrivedAfterTax { get; init; }
        public required double MoneyArrivedTaxDeferred { get; init; }
        // The required minimum distribution taken from Tax Deferred this year (0 before RMDs start; part of
        // TaxableWithdrawal, its tax part of TaxDeferredWithdrawalTax), the Uniform Lifetime Table divisor behind it
        // (null before RMDs start), and its after-tax amount beyond the year's need, saved to Brokerage.
        public required double RequiredMinimumDistribution { get; init; }
        public required double? RmdDivisor { get; init; }
        public required double RmdSurplusToBrokerage { get; init; }
        // After-tax pay, Social Security and annuity income beyond the year's spending, saved to Brokerage. In a year that
        // contributes to Roth, what was saved after the part that went to Roth (RmdSurplusToBrokerage likewise).
        public required double IncomeSurplusToBrokerage { get; init; }
        // The year's Roth IRA contribution (RothContributionYear; only in years with wages, 0 otherwise): what went into Roth
        // balance and basis, and the gross Brokerage sale that funded the part the year's surplus couldn't (inside
        // BrokerageWithdrawal, its gains inside RealizedGains and their tax inside CapitalGainsTaxAmount).
        public required double RothContribution { get; init; }
        public required double RothContributionFromBrokerage { get; init; }
        // The job's pay this year (Employment): gross wages, the paychecks, the federal income tax on them (stacked first,
        // part of OrdinaryTaxAmount) and the employee's payroll tax (Social Security and Medicare; not income tax, so not in
        // OrdinaryTaxAmount). All 0 without a job.
        public required double WageIncome { get; init; }
        public required int WageMonths { get; init; }
        public required double WageTax { get; init; }
        public required double PayrollTax { get; init; }
    }
}
