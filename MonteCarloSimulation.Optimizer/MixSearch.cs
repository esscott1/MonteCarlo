using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer
{
    // The mixes the Optimizer weighs when it chooses the allocation (OptimizationInputs.OptimizeMix): stocks, bonds and cash
    // in whole percents, multiples of a grid step, summing to 100, each blended with the user's own returns, standard
    // deviations and correlation. Each weight is percent / 100.0: the double the Optimal page sends for that percent typed
    // into the allocation fields, so a result at a grid mix is the one the same mix entered by hand gives, to the last digit.
    public static class MixSearch
    {
        // The finest grid searched (5%), and the coarse one screened first (10%)
        public const int GridStep = 5;
        public const int CoarseStep = 10;

        // How many of the coarse screen's best mixes get their 5% neighbours screened, and how many screened mixes (other
        // than the user's own, which is always searched in full) get a full search
        public const int CoarseFinalists = 3;
        public const int Finalists = 2;

        // Every mix on a grid of `step` percent, by stocks and then bonds ascending: 231 at 5%, 66 at 10%
        public static IReadOnlyList<MixWeights> Grid(int step)
        {
            var mixes = new List<MixWeights>();
            for (int stocks = 0; stocks <= 100; stocks += step)
                for (int bonds = 0; stocks + bonds <= 100; bonds += step)
                    mixes.Add(Percents(stocks, bonds, 100 - stocks - bonds));
            return mixes;
        }

        // A mix from whole percents
        public static MixWeights Percents(int stocks, int bonds, int cash) => new(stocks / 100.0, bonds / 100.0, cash / 100.0);

        // The 5%-grid mixes around a 10%-grid one that the coarse screen didn't already weigh: every class within 5 points of
        // it, summing to 100 (one class 5 points up, another 5 down: at most 6), by stocks and then bonds ascending
        public static IReadOnlyList<MixWeights> Neighbours(MixWeights mix)
        {
            int s = (int)Math.Round(mix.Stocks * 100), b = (int)Math.Round(mix.Bonds * 100);
            var near = new List<MixWeights>();
            for (int stocks = s - GridStep; stocks <= s + GridStep; stocks += GridStep)
                for (int bonds = b - GridStep; bonds <= b + GridStep; bonds += GridStep)
                {
                    int cash = 100 - stocks - bonds;
                    if (stocks < 0 || bonds < 0 || cash < 0 || Math.Abs(cash - (100 - s - b)) > GridStep) continue;
                    if (stocks % CoarseStep == 0 && bonds % CoarseStep == 0) continue;
                    near.Add(Percents(stocks, bonds, cash));
                }
            return near;
        }

        // The template at another mix: a copy with only the three weights changed (the user's returns, standard deviations
        // and correlation kept), and Mean/StdDev its blend, as OptimalRequest.ToInputs builds a template from a request
        public static SimulationParameters At(SimulationParameters template, MixWeights weights)
        {
            var mix = (template.AssetMix ?? throw new ArgumentException("Choosing the mix needs the template's asset mix.", nameof(template)))
                with { StockWeight = weights.Stocks, BondWeight = weights.Bonds, CashWeight = weights.Cash };
            var at = ParametersCopy.Of(template);
            at.AssetMix = mix;
            at.Mean = mix.ExpectedReturn;
            at.StdDev = mix.StdDev;
            return at;
        }

        // The blended standard deviation of a mix with the template's returns
        public static double StdDevOf(SimulationParameters template, MixWeights weights) =>
            (template.AssetMix! with { StockWeight = weights.Stocks, BondWeight = weights.Bonds, CashWeight = weights.Cash }).StdDev;

        // How a mix did in a screen: the paths surviving at the probe and the after-tax money they left
        public sealed record Score(MixWeights Mix, int Survivors, double AfterTaxLeft, double StdDev);

        // Best first: the most paths surviving, then the most after-tax money left, then the steadier mix (lower blended
        // standard deviation), then the lower stock share and the lower bond share, so the order is always the same
        public static IReadOnlyList<Score> Rank(IEnumerable<Score> scores) =>
            scores.OrderByDescending(s => s.Survivors)
                .ThenByDescending(s => s.AfterTaxLeft)
                .ThenBy(s => s.StdDev)
                .ThenBy(s => s.Mix.Stocks)
                .ThenBy(s => s.Mix.Bonds)
                .ToList();
    }
}
