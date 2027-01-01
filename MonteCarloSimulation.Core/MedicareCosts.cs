namespace MonteCarloSimulation.Core
{
    // What Medicare costs one person a month, in the tax tables' year (FederalTaxBrackets.Year): the Life Phases tab's
    // estimate for its Medicare event, which the visitor can change. Update all three every year with the brackets and the
    // IRMAA tiers; PagesTests keeps the pages' copies equal. Income-related surcharges aren't here: MedicareIrmaa charges
    // them in each simulated year. Out-of-pocket care isn't either.
    public static class MedicareCosts
    {
        // The standard Part B premium. Source: CMS fact sheet, 2026 Medicare Parts A & B Premiums and Deductibles.
        public const double PartB = 202.90;

        // A drug plan: the Part D national base beneficiary premium, a reference figure rather than an average of what
        // people pay. Source: CMS fact sheet, 2026 Medicare Part D Bid Information.
        public const double PartD = 38.99;

        // A supplement (Medigap) plan. There is no official average: published figures at 65 run from about 130 to 250
        // for Plan G, and MoneyGeek gives 189 across all plans (2026). A rough figure, approved by the owner (#167).
        public const double Supplement = 190;

        // The estimate for a household, in whole dollars a month: `people` is 2 when married filing jointly
        public static double MonthlyEstimate(int people) =>
            Math.Round((PartB + PartD + Supplement) * people, MidpointRounding.AwayFromZero);
    }
}
