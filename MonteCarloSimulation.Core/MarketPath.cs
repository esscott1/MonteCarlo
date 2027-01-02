namespace MonteCarloSimulation.Core
{
    // One market, already drawn, for MonteCarloEngine.Replay (Play the game, #190): each model year's annual return, in
    // the plan's order, and the withdrawal order and conversion line the engine picked for the plan it was drawn for.
    // Neither may be Automatic: a replay never picks again.
    public sealed record MarketPath(
        WithdrawalStrategy WithdrawalStrategy, RothConversionTarget RothConversionTarget, IReadOnlyList<MarketYear> Years);

    // A year's blended return, and each asset class's when the run it came from reported them (all three or none). The
    // replay runs on Rate alone; the class returns are only reported back as given.
    public readonly record struct MarketYear(double Rate, double? Stock = null, double? Bond = null, double? Cash = null);
}
