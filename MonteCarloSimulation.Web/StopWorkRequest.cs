using MonteCarloSimulation.Optimizer;

namespace MonteCarloSimulation.Web
{
    // What both stop-work endpoints take: the Scenario runner's own inputs and a survival target. The job's end date is
    // what's being solved for, so whatever was entered is ignored, a missing one included.
    public abstract class StopWorkInputs : RunRequest
    {
        // Percent, decimals allowed; omitted means the midpoint of the app's 80-85% range
        public double? SurvivalTarget { get; set; }

        protected double Target => SurvivalTarget ?? StopWorkSolver.DefaultTarget;

        // The runner's checks, with the job's end date out of the way (a pay of 0 is no job, and has no dates to check),
        // then the target's
        protected Dictionary<string, string> ValidateInputs()
        {
            if (Employment is { HasJob: true } job) job.EndDate = DateOnly.MaxValue;
            var errors = Validate();
            if (!(Target >= StopWorkSolver.MinTarget && Target <= StopWorkSolver.MaxTarget))
                errors["survivalTarget"] = "Survival target must be from 50 to 99.";
            return errors;
        }
    }

    // POST /api/run/stop-work: how many more years of work a monthly spend needs (StopWorkSolver)
    public class StopWorkRequest : StopWorkInputs
    {
        // Today's dollars a month, from the plan start; it stands in for the runner's own withdrawal
        public double MonthlySpend { get; set; }

        public Dictionary<string, string> ValidateQuestion()
        {
            var errors = ValidateInputs();
            if (!(MonthlySpend > 0)) errors["monthlySpend"] = "Monthly spend must be greater than 0.";
            return errors;
        }

        public StopWorkResponse Solve(AnnuityPurchaseOptions? purchase, CancellationToken cancellationToken) =>
            StopWorkResponse.For(StopWorkSolver.Solve(new StopWorkQuestion(ToOptimizerInputs(purchase), MonthlySpend, Target), cancellationToken));
    }

    // POST /api/run/stop-work/one-more-year: what one year beyond the years already answered adds to the monthly spend
    public class OneMoreYearRequest : StopWorkInputs
    {
        // The years of work already answered, 0 to the horizon (Years)
        public int? WorkYears { get; set; }

        public Dictionary<string, string> ValidateQuestion()
        {
            var errors = ValidateInputs();
            if (WorkYears is not { } years || years < 0 || years > Math.Max(0, Years))
                errors["workYears"] = "Work years must be from 0 to the plan's horizon.";
            return errors;
        }

        public OneMoreYearResponse Compare(AnnuityPurchaseOptions? purchase, CancellationToken cancellationToken) =>
            OneMoreYearResponse.For(StopWorkSolver.CompareOneMoreYear(ToOptimizerInputs(purchase), WorkYears!.Value, Target, cancellationToken));
    }

    // The answers as JSON (specs/025-stop-work-solver/contracts/stop-work-api.md): the solver's own, its choices by name.
    // A field that doesn't apply is null, and a list empty.
    public sealed record StopWorkResponse(
        string Outcome,
        double MonthlySpend,
        double SurvivalTarget,
        int? WorkYears,
        DateOnly? LastDayWorked,
        int? AgeThen,
        double? Survival,
        StopWorkSocialSecurity? SocialSecurity,
        IReadOnlyList<StopWorkAnnuityResponse> Annuities,
        IReadOnlyList<int> ReplacedPlannedAnnuities,
        StopWorkPlanEnd PlanEnd,
        StopWorkBest? Best,
        IReadOnlyList<string> NotModeled)
    {
        public static StopWorkResponse For(StopWorkAnswer answer) => new(
            answer.Outcome switch
            {
                StopWorkOutcome.Years => "years",
                StopWorkOutcome.StopNow => "stopNow",
                StopWorkOutcome.NotReachable => "notReachable",
                _ => "noJob"
            },
            answer.MonthlySpend, answer.SurvivalTarget, answer.WorkYears, answer.LastDayWorked, answer.AgeThen, answer.Survival,
            answer.SocialSecurity,
            answer.Annuities.Select(a => new StopWorkAnnuityResponse(a.PurchaseDate, a.Amount, a.MonthlyPayment, a.Cola,
                a.Funding == AnnuityFunding.TaxDeferred ? "taxDeferred" : "afterTax", a.RateAsOf)).ToList(),
            answer.ReplacedPlannedAnnuities, answer.PlanEnd, answer.Best, answer.NotModeled);
    }

    public sealed record StopWorkAnnuityResponse(
        DateOnly PurchaseDate, double Amount, double MonthlyPayment, bool Cola, string Funding, string RateAsOf);

    public sealed record OneMoreYearResponse(
        string Outcome,
        double SurvivalTarget,
        int WorkYears,
        double? MonthlySpend,
        double? MonthlySpendOneMoreYear,
        double? Difference,
        IReadOnlyList<string> NotModeled)
    {
        public static OneMoreYearResponse For(OneMoreYearAnswer answer) => new(
            answer.Outcome switch
            {
                OneMoreYearOutcome.Compared => "compared",
                OneMoreYearOutcome.NoLongerFits => "noLongerFits",
                _ => "noJob"
            },
            answer.SurvivalTarget, answer.WorkYears, answer.MonthlySpend, answer.MonthlySpendOneMoreYear, answer.Difference, answer.NotModeled);
    }
}
