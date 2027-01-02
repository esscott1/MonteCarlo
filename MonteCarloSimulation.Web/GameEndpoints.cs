using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.Options;
using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // POST /api/game/drive (Play the game, #190; specs/036-play-the-game/contracts/game-drive.md): one market the game is
    // already driving, run again with the decisions made on the road. The plan is checked as /api/run checks it (the same
    // 400 and 403, keyed plan.<field>), the decisions become plan changes (GameDecisions), and MonteCarloEngine.Replay runs
    // the plan as driven on the market's own returns with its order and conversion line, so every year up to a decision
    // is the year already driven. The answer is that run, written as /api/run writes a run for this visitor; the plan as
    // driven, to save or open in the Scenario runner; what that plan couldn't hold; what each coming year offers; and how
    // the same market ends with no decisions. The game feature (Plus); nothing is stored.
    public static class GameEndpoints
    {
        public static void MapGame(this WebApplication app)
        {
            app.MapPost("/api/game/drive", async (
                GameDriveRequest request, HttpContext context, FeatureAccess features, IOptionsMonitor<FreeDefaultsOptions> freeDefaults,
                IOptions<JsonOptions> jsonOptions, SpiaPayoutIndex index) =>
            {
                var access = await features.ForAsync(context);
                if (!access.Can(Features.Game))
                    return FreeTier.Refused(new() { ["game"] = "Driving with decisions is a Plus feature." });

                if (request.Plan is not { } plan)
                    return Invalid(new() { ["plan"] = "The plan is missing." });
                var (invalid, locked) = RunCheckEndpoint.Problems(plan, access, freeDefaults.CurrentValue);
                if (invalid.Count > 0) return Invalid(Prefixed(invalid));
                if (locked.Count > 0) return FreeTier.Refused(Prefixed(locked));
                FreeTier.SplitAccounts(plan, access, freeDefaults.CurrentValue);

                var asSetUp = plan.ToParameters();
                var errors = new Dictionary<string, string>();
                if (request.Market is not { } market) errors["market"] = "The market is missing.";
                var path = request.Market?.ToPath(MonteCarloEngine.ModelYears(asSetUp), errors);
                if (path is null) return Invalid(errors);

                var figures = await index.CurrentAsync(context.RequestAborted);
                var road = GameDecisions.Apply(plan, request.Decisions, age => figures.Model.RateFor(age, AnnuitantSex.Male).Monthly);
                if (road.Errors.Count > 0) return Invalid(road.Errors);

                var (planAsDriven, parameters, leftOut) = road.Driven();
                // A decision buys only what the visitor's tier has: an annuity, and its COLA, as the Annuity tab would
                // (every tier with the game has both today; the page doesn't offer the station or the box without them)
                if (request.Decisions is { Count: > 0 } && FreeTier.LockedAnnuity(planAsDriven, access) is { Count: > 0 } lockedBuy)
                    return FreeTier.Refused(new() { ["decisions"] = lockedBuy.Values.First() });
                var without = MonteCarloEngine.Replay(asSetUp, path);
                var run = request.Decisions is { Count: > 0 } ? MonteCarloEngine.Replay(parameters, path) : without;

                var response = new GameDriveResponse(
                    run, planAsDriven, leftOut, road.ClaimOffers(), road.Offers(), road.DesiredMonthly, AsSetUp.Of(without));
                // The run is written as /api/run writes one for this visitor: all of it with the tax detail, else without
                // it after the teaser years. The class returns stay: the visitor has the game.
                return access.Can(Features.TaxDetail)
                    ? Results.Ok(response)
                    : Results.Json(response, FreeRunView.OptionsFor(
                        jsonOptions.Value.SerializerOptions, freeDefaults.CurrentValue.TaxDetailTeaserYears, classReturns: true));
            });
        }

        private static IResult Invalid(Dictionary<string, string> errors) =>
            Results.ValidationProblem(errors.ToDictionary(e => e.Key, e => new[] { e.Value }));

        private static Dictionary<string, string> Prefixed(Dictionary<string, string> errors) =>
            errors.ToDictionary(e => $"plan.{e.Key}", e => e.Value);
    }

    public sealed record GameDriveResponse(
        RunSummary Run, RunRequest PlanAsDriven, IReadOnlyList<string> LeftOut, IReadOnlyList<ClaimAge> ClaimOffers,
        IReadOnlyList<GameOffer> Offers, double DesiredMonthly, AsSetUp AsSetUp);

    // How the same market ends with no decisions: the balance left at the end of the plan, how many years fell short,
    // and the calendar year of the first (null when none did)
    public sealed record AsSetUp(double EndingBalance, int ShortYears, int? FailureYear)
    {
        public static AsSetUp Of(RunSummary run)
        {
            var last = run.LaterYears.Count > 0 ? run.LaterYears[^1] : run.Years[^1];
            int? failed = run.FailureYear is int index ? run.Years.Concat(run.LaterYears).First(year => year.Year == index).CalendarYear : null;
            return new AsSetUp(Math.Max(0, last.Balance), run.ShortYears.Count, failed);
        }
    }
}
