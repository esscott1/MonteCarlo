namespace MonteCarloSimulation.Core
{
    // One dated, lasting change in spending (the Life Phases tab's events): from Date to the end of the plan, the year's
    // spending changes by Amount, annual and signed (-6,000 for a bill of 500 a month that ends). In today's (2026) dollars
    // it is inflated like Withdrawal; with FutureDollars it is the actual dollars on the date and never rises. Nothing
    // before the date changes. Every event works the same way, whatever it stands for. Market-independent, so
    // RetirementTimeline lays the events out as one figure per year (RetirementYear.EventSpending).
    public sealed record SpendingEvent(DateOnly Date, double Amount, bool FutureDollars)
    {
        // The most a plan may hold (the web validates it)
        public const int MaxEvents = 7;
    }
}
