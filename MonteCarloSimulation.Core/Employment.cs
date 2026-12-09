namespace MonteCarloSimulation.Core
{
    // One W-2 job (the pages' Employment tab). MonthlyGross is gross pay a month in today's (2026) dollars, inflated each
    // year like spending (so pay keeps pace with inflation, no separate raises). Paychecks are monthly on Start's day of
    // the month, counted like Social Security's payments; End is the last day worked, so a paycheck on it counts. A Start
    // before the plan start means the job is already running: only paychecks inside the plan count. No pre-tax
    // contributions: all of it is taxed (federal income tax, stacked first, and payroll tax), and what's left after the
    // year's spending is saved to Brokerage as basis. Market-independent, so RetirementTimeline lays each year's pay out.
    public sealed record Employment(double MonthlyGross, DateOnly Start, DateOnly End);
}
