using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web
{
    // POST /api/run/check (#190): checks a plan as POST /api/run would, without running it. Play the game's advisor
    // asks after each answer, so a plan built with him is one /api/run accepts. Every tier. The checks are CheckAsync,
    // which /api/run calls too, so the two can't differ: a 400 with the validation problem, then a 403 for inputs the
    // visitor's tier can't use, else nothing to say (204 here). It runs no simulation and changes nothing.
    public static class RunCheckEndpoint
    {
        public const string RateLimitPolicy = "run-check";
        // One call per answer: a whole interview is a few dozen. RunCheck:PerHour changes it (the browser tests, whose
        // every test comes from one address)
        public const int DefaultPerHour = 120;

        public static void MapRunCheck(this WebApplication app)
        {
            app.MapPost("/api/run/check", async (
                RunRequest request, HttpContext context, FeatureAccess features, IOptionsMonitor<FreeDefaultsOptions> freeDefaults) =>
            {
                var (refusal, _) = await CheckAsync(request, context, features, freeDefaults.CurrentValue);
                return refusal ?? Results.NoContent();
            }).RequireRateLimiting(RateLimitPolicy);
        }

        // Why /api/run would refuse this request (null when it wouldn't), and the visitor's access
        public static async Task<(IResult? Refusal, Access Access)> CheckAsync(
            RunRequest request, HttpContext context, FeatureAccess features, FreeDefaultsOptions freeDefaults)
        {
            var access = await features.ForAsync(context);
            var (invalid, locked) = Problems(request, access, freeDefaults);
            if (invalid.Count > 0)
                return (Results.ValidationProblem(invalid.ToDictionary(e => e.Key, e => new[] { e.Value })), access);
            return (locked.Count > 0 ? FreeTier.Refused(locked) : null, access);
        }

        // The same checks as their messages by field: what fails validation (a 400), and only when nothing does, the
        // inputs this visitor's tier can't use (a 403). /api/game/drive reports them under its own keys.
        public static (Dictionary<string, string> Invalid, Dictionary<string, string> Locked) Problems(
            RunRequest request, Access access, FreeDefaultsOptions freeDefaults)
        {
            var invalid = request.Validate();
            if (invalid.Count > 0) return (invalid, []);

            var locked = FreeTier.LockedInputs(request, access, freeDefaults);
            foreach (var (key, message) in FreeTier.LockedAnnuity(request, access)) locked[key] = message;
            foreach (var (key, message) in FreeTier.LockedSpendingEvents(request.SpendingEvents, access)) locked[key] = message;
            return (invalid, locked);
        }
    }
}
