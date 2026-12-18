namespace MonteCarloSimulation.Core
{
    // What pays for an annuity bought during the plan (PlannedPurchase): a balance (Tax Deferred, Brokerage or Roth), as it
    // stands on the purchase date in each simulated market. Money arriving lands in Brokerage (after-tax) or Tax Deferred
    // (MoneyArrival), so a purchase after it arrives is paid from that balance.
    public enum PurchaseSource
    {
        TaxDeferred,
        Brokerage,
        Roth
    }

    // An annuity bought on Date rather than already owned: Price leaves Source on that date, in every simulated market.
    // The annuity's own FirstPayment and Basis say when it pays and how it's taxed (Basis 0 for Tax Deferred money, the
    // price for after-tax money).
    //
    // The purchase buys what the source can pay when it falls short (RunSimulator, PurchaseYear): the annuity's payments
    // and basis are then that share of the planned ones for the rest of the run.
    public sealed record PlannedPurchase(DateOnly Date, PurchaseSource Source, double Price);
}
