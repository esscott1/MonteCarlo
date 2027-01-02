using System.Text.Json.Serialization;

namespace MonteCarloSimulation.Core
{
    public class SimulationRunOutput
    {
        public required SimulationResult Result { get; init; }
        public required List<double> AllRates { get; init; }

        // Year-by-year detail of the last run that didn't fail, or null if every run failed. The Scenario
        // runner only displays it when no run failed, in which case it is simply the final run.
        public IReadOnlyList<RunYearDetail>? LastSuccessfulRun { get; init; }

        // The runs' balances over time (10th percentile, median, 90th percentile), for the Scenario runner's chart.
        public required IReadOnlyList<BalanceBandPoint> BalanceBands { get; init; }

        // Each model year's inflation factor (prices in that calendar year against the bracket tables' year), in order:
        // what turns a year's dollars back into today's. It follows the plan's dates only, so it is the same for every
        // run. Play the game's today's-dollars speedometer divides by it (#197); nothing in a run reads it.
        public IReadOnlyList<double> InflationFactors { get; init; } = [];

        // The withdrawal order the runs used: the requested one, or the one Automatic chose for these inputs.
        public WithdrawalStrategy WithdrawalStrategy { get; init; }

        // How far conversions filled: the requested target, the one Automatic chose, or None with conversions off.
        public RothConversionTarget RothConversionTarget { get; init; }

        // The first calendar year whose spending events take off more than it spends, so it spends 0. Null, and then not
        // written, when none does.
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public int? SpendingBelowZeroYear { get; init; }
    }
}
