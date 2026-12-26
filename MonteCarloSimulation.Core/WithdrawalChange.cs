namespace MonteCarloSimulation.Core
{
    // A graduated withdrawal (the Scenario runner's Graduated Withdrawals tab): from model year Year on (0 = the calendar
    // year of the plan start; year N starts on January 1 of that year + N), the year's planned spending is Amount instead
    // of SimulationParameters.Withdrawal, until a later change takes over. Amount is annual, in today's (2026) dollars,
    // inflated and prorated like Withdrawal. Market-independent, so RetirementTimeline lays the amount in force out per year.
    public sealed record WithdrawalChange(int Year, double Amount)
    {
        // The most a plan may hold (the web validates it)
        public const int MaxChanges = 5;
    }
}
