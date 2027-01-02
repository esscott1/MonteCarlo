using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // POST /api/game/drive's body (Play the game, #190; specs/036-play-the-game/contracts/game-drive.md): the plan as the
    // game first posted it to /api/run, the market of the run being driven, and the decisions made on the road so far.
    public class GameDriveRequest
    {
        public const int MaxDecisions = 200;

        public RunRequest? Plan { get; set; }
        public GameMarket? Market { get; set; }
        public List<GameDecision>? Decisions { get; set; }
    }

    // One run's market, as /api/run reported it: the order and conversion line the engine picked for the plan, and each
    // model year's return (the run's years, then its later years) with its return per asset class.
    public class GameMarket
    {
        public string? WithdrawalStrategy { get; set; }
        public string? RothConversionTarget { get; set; }
        public List<GameMarketYear>? Years { get; set; }

        // The engine's market, or what is wrong with it (keyed market.<field>) for a plan of `planYears` model years
        public MarketPath? ToPath(int planYears, Dictionary<string, string> errors)
        {
            bool orderKnown = Enum.TryParse<WithdrawalStrategy>(WithdrawalStrategy, out var order)
                && order is Core.WithdrawalStrategy.ProRata or Core.WithdrawalStrategy.TaxOptimized
                && Enum.IsDefined(order) && !int.TryParse(WithdrawalStrategy, out _);
            if (!orderKnown) errors["market.withdrawalStrategy"] = "Must be ProRata or TaxOptimized.";
            bool targetKnown = Enum.TryParse<RothConversionTarget>(RothConversionTarget, out var target)
                && target != Core.RothConversionTarget.Automatic
                && Enum.IsDefined(target) && !int.TryParse(RothConversionTarget, out _);
            if (!targetKnown) errors["market.rothConversionTarget"] = "Must be None, Bracket12, Bracket22 or Bracket24.";

            if (Years is null || Years.Count != planYears)
                errors["market.years"] = $"The market must have a return for each of the plan's {planYears} years.";
            else if (Years.Any(year => year is null || !double.IsFinite(year.Rate) || year.Rate < -1))
                errors["market.years"] = "Each year's return must be a number of at least -1.";
            else if (Years.Any(year => !year.ClassesValid))
                errors["market.years"] = "A year's stock, bond and cash returns must be three numbers, or left out.";
            if (!orderKnown || !targetKnown || errors.ContainsKey("market.years")) return null;

            return new MarketPath(order, target, Years!.Select(year => new MarketYear(year.Rate, year.Stock, year.Bond, year.Cash)).ToList());
        }
    }

    public class GameMarketYear
    {
        public double Rate { get; set; }
        public double? Stock { get; set; }
        public double? Bond { get; set; }
        public double? Cash { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public bool ClassesValid =>
            (Stock is null && Bond is null && Cash is null)
            || (Stock is double stock && Bond is double bond && Cash is double cash
                && double.IsFinite(stock) && double.IsFinite(bond) && double.IsFinite(cash));
    }

    // One decision made on the road, in the calendar year Year; it takes hold the next January 1. Kind is "spend" (with
    // MonthlyChange, the year's whole change in today's dollars, and an optional Name for the plan's event), "stopWork",
    // "keepWorking", "returnToWork", "claim", or "annuity" (with Amount, PaidWith "taxDeferred" or "afterTax", and Cola).
    public class GameDecision
    {
        public const string Spend = "spend", StopWork = "stopWork", KeepWorking = "keepWorking", ReturnToWork = "returnToWork",
            Claim = "claim", BuyAnnuity = "annuity";

        public int Year { get; set; }
        public string? Kind { get; set; }
        public double MonthlyChange { get; set; }
        public string? Name { get; set; }
        public double Amount { get; set; }
        public string? PaidWith { get; set; }
        public bool Cola { get; set; }
    }
}
