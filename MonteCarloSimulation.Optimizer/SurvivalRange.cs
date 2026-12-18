namespace MonteCarloSimulation.Optimizer
{
    // The share of simulated markets the Optimizer aims for, in whole percents: a minimum and a maximum (80 and 85 by
    // default, the range every model choice was measured at). The search maximizes the spend at the midpoint and reads
    // the range's spends at the maximum (the more certain, lower spend) and the minimum.
    //
    // Each fraction is one division of whole numbers, so 80 and 85 give exactly the doubles the Optimizer always used
    // (0.80, 0.825 and 0.85: each literal is the correctly rounded quotient), and every default result stays bit-identical.
    public sealed record SurvivalRange
    {
        public const int Lowest = 50;
        public const int Highest = 99;

        public static SurvivalRange Default { get; } = new(80, 85);

        public SurvivalRange(int minPercent, int maxPercent)
        {
            if (!IsValid(minPercent, maxPercent))
                throw new ArgumentOutOfRangeException(nameof(minPercent),
                    $"A survival range is two whole percents from {Lowest} to {Highest}, the minimum below the maximum: got {minPercent}-{maxPercent}.");
            MinPercent = minPercent;
            MaxPercent = maxPercent;
        }

        public int MinPercent { get; }
        public int MaxPercent { get; }

        // Both from Lowest to Highest, the minimum below the maximum
        public static bool IsValid(int minPercent, int maxPercent) =>
            minPercent >= Lowest && maxPercent <= Highest && minPercent < maxPercent;

        // The survival at the maximum, the midpoint and the minimum, as fractions of the paths
        public double High => MaxPercent / 100.0;
        public double Midpoint => (MinPercent + MaxPercent) / 200.0;
        public double Low => MinPercent / 100.0;
    }
}
