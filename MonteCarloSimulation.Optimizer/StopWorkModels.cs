namespace MonteCarloSimulation.Optimizer
{
    // How many more years of work does this monthly spend need (StopWorkSolver)? Inputs are the household as the Scenario
    // runner's Optimize takes it: its job's pay and start date are used and the job's end date ignored, since that's what
    // is solved for, and its survival range isn't read. MonthlySpend is today's dollars a month from the plan start (the
    // starting amount: spending events keep their own dollars, as in Optimize), SurvivalTarget a percent, decimals allowed.
    public sealed record StopWorkQuestion(OptimizationInputs Inputs, double MonthlySpend, double SurvivalTarget = StopWorkSolver.DefaultTarget);

    // Years: that many more years are needed. StopNow: affordable without any work in the plan. NotReachable: not
    // affordable however long the household works within the plan. NoJob: not affordable now, and no pay was entered.
    public enum StopWorkOutcome { Years, StopNow, NotReachable, NoJob }

    // The Social Security claim the answer assumes: MonthlyAmount in today's dollars
    public sealed record StopWorkSocialSecurity(int Age, DateOnly StartDate, double MonthlyAmount);

    // An annuity the answer depends on buying: MonthlyPayment is the first payment
    public sealed record StopWorkAnnuity(
        DateOnly PurchaseDate, double Amount, double MonthlyPayment, bool Cola, AnnuityFunding Funding, string RateAsOf);

    // The day the plan (its horizon) ends and the age then, in whole years
    public sealed record StopWorkPlanEnd(DateOnly Date, int Age);

    // The best an unreachable spend does: the largest share of markets that keeps it, and the fewest years of work that does
    public sealed record StopWorkBest(double Survival, int WorkYears);

    // The answer. WorkYears counts whole years from the plan start: the job's last day is the day before that anniversary.
    // AgeThen is in whole years, on the last day worked (Years) or on the plan start (StopNow). Survival is the share of the
    // question's markets the answering plan lasts in at the spend asked, counted (it can be a few markets under the target,
    // as Optimize's verified survival can). WorkYears, AgeThen, Survival and SocialSecurity
    // are null, and the lists empty, for NotReachable and NoJob; LastDayWorked is for Years only and Best for NotReachable
    // only. ReplacedPlannedAnnuities are the places, from 0, of the household's planned annuities the answer leaves out.
    public sealed record StopWorkAnswer(
        StopWorkOutcome Outcome,
        double MonthlySpend,
        double SurvivalTarget,
        StopWorkPlanEnd PlanEnd,
        int? WorkYears = null,
        DateOnly? LastDayWorked = null,
        int? AgeThen = null,
        double? Survival = null,
        StopWorkSocialSecurity? SocialSecurity = null,
        IReadOnlyList<StopWorkAnnuity>? Annuities = null,
        IReadOnlyList<int>? ReplacedPlannedAnnuities = null,
        StopWorkBest? Best = null)
    {
        public IReadOnlyList<StopWorkAnnuity> Annuities { get; init; } = Annuities ?? [];
        public IReadOnlyList<int> ReplacedPlannedAnnuities { get; init; } = ReplacedPlannedAnnuities ?? [];
        public IReadOnlyList<string> NotModeled => StopWorkSolver.NotModeled;
    }

    // Compared: both spends. NoLongerFits: the years asked about already fill the plan. NoJob: no pay was entered.
    public enum OneMoreYearOutcome { Compared, NoLongerFits, NoJob }

    // What one more year of work adds: the monthly spend (whole today's dollars) that reaches the target with WorkYears
    // and with a year more. Difference can be negative (StopWorkSolver).
    public sealed record OneMoreYearAnswer(
        OneMoreYearOutcome Outcome,
        double SurvivalTarget,
        int WorkYears,
        double? MonthlySpend = null,
        double? MonthlySpendOneMoreYear = null)
    {
        public double? Difference => MonthlySpendOneMoreYear - MonthlySpend;
        public IReadOnlyList<string> NotModeled => StopWorkSolver.NotModeled;
    }
}
