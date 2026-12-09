namespace MonteCarloSimulation.Core
{
    // Whether a working year contributes to a Roth IRA (RothContributionYear). Not a user input: the app always contributes
    // the most allowed, and the Strategy Lab's comparison sets None to measure what that's worth.
    public enum RothContributionRule
    {
        // Every year with wages contributes the most the limit, the wages and the phase-out allow
        MostAllowed,
        // No contributions: everything beyond spending is saved to Brokerage, as before contributions were modeled
        None
    }
}
