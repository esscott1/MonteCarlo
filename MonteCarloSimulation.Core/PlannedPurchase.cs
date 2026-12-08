namespace MonteCarloSimulation.Core
{
    // What pays for an annuity bought during the plan (PlannedPurchase): a balance (Tax Deferred, Brokerage or Roth, as it
    // stands on the purchase date in each simulated market) or a money-arriving row (MoneyArrival), paid as it arrives.
    public enum PurchaseSource
    {
        TaxDeferred,
        Brokerage,
        Roth,
        MoneyArriving
    }

    // An annuity bought on Date rather than already owned: Price leaves Source on that date, in every simulated market.
    // ArrivalIndex is the MoneyArrivals index a MoneyArriving purchase is paid from (-1 otherwise); that purchase is made
    // as the money arrives, so its Date is January 1 after the arrival's model year. The annuity's own FirstPayment and
    // Basis say when it pays and how it's taxed (Basis 0 for Tax Deferred money, the price for after-tax money).
    //
    // A balance-funded purchase buys what the source can pay when it falls short (RunSimulator, PurchaseYear): the
    // annuity's payments and basis are then that share of the planned ones for the rest of the run.
    public sealed record PlannedPurchase(DateOnly Date, PurchaseSource Source, double Price, int ArrivalIndex = -1)
    {
        public bool FromBalance => Source != PurchaseSource.MoneyArriving;
    }
}
