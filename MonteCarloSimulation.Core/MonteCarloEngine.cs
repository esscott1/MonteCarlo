namespace MonteCarloSimulation.Core
{
    // Entry point for the Scenario runner (POST /api/run): runs every iteration and assembles the output. The year-by-year
    // simulation lives in RunSimulator.
    public static class MonteCarloEngine
    {
        public static SimulationRunOutput Run(SimulationParameters parameters) => Run(parameters, new Random());

        // The same, with each run that falls short carried on to the end of the plan (RunSummary.LaterYears): what the
        // Scenario runner shows. Survival and every summary figure are the same either way.
        public static SimulationRunOutput Run(SimulationParameters parameters, bool carryOn) =>
            Run(parameters, new Random(), carryOn ? new Random() : null);

        // Seedable entry point, so tests can pin the random sequence. `afterShortfall`, when given, carries the runs on and
        // draws their later years' returns, leaving `random` the draws it always had.
        internal static SimulationRunOutput Run(SimulationParameters parameters, Random random, Random? afterShortfall = null)
        {
            var timeline = RetirementTimeline.Build(parameters);
            var (order, target) = AutomaticStrategy.Resolve(parameters, timeline);
            var strategy = WithdrawalStrategies.For(order);
            var ceiling = ConversionTargets.CeilingFor(target);

            var runs = new List<RunSummary>(parameters.Iterations);
            for (int i = 0; i < parameters.Iterations; i++)
                runs.Add(RunSimulator.Simulate(parameters, timeline, strategy, random, ceiling, out _, null, afterShortfall));

            return new SimulationRunOutput
            {
                Result = new SimulationResult { Runs = runs },
                AllRates = runs.SelectMany(r => r.Years.Select(y => y.RateOfReturn)).ToList(),
                LastSuccessfulRun = runs.LastOrDefault(r => !r.Failed)?.Years,
                BalanceBands = BalanceBands.Build(parameters, timeline, runs),
                WithdrawalStrategy = order,
                RothConversionTarget = target,
                SpendingBelowZeroYear = RetirementTimeline.SpendingBelowZeroYear(parameters, timeline)
            };
        }
    }
}
