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

        // How many model years a plan has, so how many returns a market for it holds: its calendar years, the first and
        // last partial unless it starts on a January 1 (RetirementTimeline)
        public static int ModelYears(SimulationParameters parameters) => RetirementTimeline.Build(parameters).Count;

        // One market already drawn, run in full with the order and conversion line it names (Play the game, #190): the
        // run a decision made on the road leads to, on the same returns. It carries on past a shortfall like the Scenario
        // runner's runs. Replaying a run's own returns and pair for its own plan gives that run again, every figure.
        public static RunSummary Replay(SimulationParameters parameters, MarketPath path)
        {
            if (path.WithdrawalStrategy == WithdrawalStrategy.Automatic || path.RothConversionTarget == RothConversionTarget.Automatic)
                throw new ArgumentException("A replay needs the order and conversion line the engine picked.", nameof(path));
            var timeline = RetirementTimeline.Build(parameters);
            if (path.Years.Count != timeline.Count)
                throw new ArgumentException($"The market has {path.Years.Count} years and the plan {timeline.Count}.", nameof(path));

            var returns = new double[timeline.Count];
            var classes = new ClassReturns?[timeline.Count];
            for (int i = 0; i < returns.Length; i++)
            {
                var year = path.Years[i];
                returns[i] = year.Rate;
                if (year.Stock is double stock && year.Bond is double bond && year.Cash is double cash)
                    classes[i] = new ClassReturns(stock, bond, cash);
            }
            return RunSimulator.Replay(
                parameters, timeline, WithdrawalStrategies.For(path.WithdrawalStrategy), returns, classes,
                ConversionTargets.CeilingFor(path.RothConversionTarget));
        }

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
                InflationFactors = timeline.Select(year => year.InflationFactor).ToList(),
                WithdrawalStrategy = order,
                RothConversionTarget = target,
                SpendingBelowZeroYear = RetirementTimeline.SpendingBelowZeroYear(parameters, timeline)
            };
        }
    }
}
