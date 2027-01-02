using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // The Employment tab (both pages, every tier): one W-2 job's gross pay a month in today's dollars, its first paycheck
    // date and its last day worked. A missing object or 0 pay is no job, and then the dates aren't checked.
    public class EmploymentRequest
    {
        public double MonthlyGross { get; set; }
        public DateOnly? StartDate { get; set; }
        public DateOnly? EndDate { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public bool HasJob => MonthlyGross > 0;

        // The engine's job, or null for none. Call on a validated request.
        public static Employment? ToEmployment(EmploymentRequest? job) =>
            job is { HasJob: true, StartDate: { } start, EndDate: { } end } ? new Employment(job.MonthlyGross, start, end) : null;

        // Checks keyed employment.<field>. The checks against the plan's window run once the plan start date and the
        // horizon are valid themselves (`planValid`), as money arriving's do.
        public static void Validate(EmploymentRequest? job, DateOnly planStart, int years, bool planValid, Dictionary<string, string> errors)
        {
            if (job is null) return;
            if (job.MonthlyGross < 0)
            {
                errors["employment.monthlyGross"] = "Gross monthly pay must be 0 or more.";
                return;
            }
            if (!job.HasJob) return;
            if (job.StartDate is not { } start) errors["employment.startDate"] = "Enter the job's start date.";
            if (job.EndDate is not { } end)
            {
                errors["employment.endDate"] = "Enter your last day of work.";
                return;
            }
            if (job.StartDate is not { } first) return;
            if (first >= end)
            {
                errors["employment.endDate"] = "Your last day of work must be after the job's start date.";
                return;
            }
            if (!planValid || years <= 0 || planStart.Year + years >= 9999) return;
            if (end <= planStart) errors["employment.endDate"] = "Your last day of work must be after the Balances as of date.";
            if (first >= planStart.AddYears(years)) errors["employment.startDate"] = "The job must start before the plan ends.";
        }
    }
}
