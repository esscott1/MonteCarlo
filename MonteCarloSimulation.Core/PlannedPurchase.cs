namespace MonteCarloSimulation.Core
{
    // The money that pays for an annuity (PlannedPurchase), as it stands on the purchase date in each simulated market:
    //   - TaxDeferred: the Tax Deferred balance, moved into a qualified annuity (no tax at purchase; every payment is
    //     ordinary income).
    //   - AfterTax: Brokerage first, then Roth for the rest. Roth money is tax-free, like Brokerage basis; Brokerage's
    //     gains are taxed when sold. Before 59.5 only Roth's basis (contributions) can pay. The annuity is non-qualified,
    //     its price its basis.
    // Money arriving lands in Brokerage (after-tax) or Tax Deferred (MoneyArrival), so a purchase after it arrives is
    // paid with that kind of money.
    public enum PurchaseSource
    {
        TaxDeferred,
        AfterTax
    }

    // How an annuity is bought: Price leaves Source on Date, in every simulated market. Every annuity is bought this way
    // (#159). The annuity's own FirstPayment and Basis say when it pays and how it's taxed (Basis 0 for Tax Deferred
    // money, the price for after-tax money).
    //
    // The purchase buys what the source can pay when it falls short (RunSimulator, PurchaseYear): the annuity's payments
    // and basis are then that share of the planned ones for the rest of the run.
    public sealed record PlannedPurchase(DateOnly Date, PurchaseSource Source, double Price);
}
