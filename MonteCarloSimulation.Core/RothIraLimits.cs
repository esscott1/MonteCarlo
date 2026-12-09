namespace MonteCarloSimulation.Core
{
    // The 2026 Roth IRA contribution figures (IRS Notice 2025-67; Publication 590-A), in the same 2026 dollars as the bracket
    // tables. The model scales them by each year's InflationFactor, like the brackets, without the IRS's $500/$100 rounding.
    internal static class RothIraLimits
    {
        // The most one person may contribute to IRAs in a year, and the extra allowed from the year they turn 50
        public const double Limit2026 = 7_500;
        public const double CatchUp2026 = 1_100;
        public const int CatchUpAge = 50;

        // The modified AGI over which a Roth contribution phases out, reaching nothing at the high end
        public const double PhaseOutLowSingle2026 = 153_000;
        public const double PhaseOutHighSingle2026 = 168_000;
        public const double PhaseOutLowMarried2026 = 242_000;
        public const double PhaseOutHighMarried2026 = 252_000;

        // How many IRAs the household funds: a married couple filing jointly may fund the spouse's from the one job's wages
        // (a spousal IRA), the two together capped at those wages
        public static int People(FilingStatus status) => status == FilingStatus.MarriedJoint ? 2 : 1;

        public static (double Low, double High) PhaseOut(FilingStatus status) => status == FilingStatus.MarriedJoint
            ? (PhaseOutLowMarried2026, PhaseOutHighMarried2026)
            : (PhaseOutLowSingle2026, PhaseOutHighSingle2026);
    }
}
