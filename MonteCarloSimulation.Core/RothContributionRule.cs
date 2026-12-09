namespace MonteCarloSimulation.Core
{
    // Whether and how a working year contributes to a Roth IRA (RothContributionYear). Not a user input: the app always
    // contributes the most allowed from the year's surplus, then from a Brokerage sale only while its gains are taxed at
    // 0% (ZeroRateSale). The Strategy Lab's contributions set measures it against the others.
    public enum RothContributionRule
    {
        // The most allowed, from the surplus first, then from a Brokerage sale only while its gains are taxed at 0%
        ZeroRateSale,
        // No contributions: everything beyond spending is saved to Brokerage, as before contributions were modeled
        None,
        // The most allowed, from the surplus first, then from a Brokerage sale whatever its gains are taxed at
        AnySale,
        // The most allowed, but only out of the year's surplus: never a Brokerage sale to make it
        SurplusOnly
    }
}
