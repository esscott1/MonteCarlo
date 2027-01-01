using MonteCarloSimulation.Optimizer;

namespace MonteCarloSimulation.Web
{
    // What the two stop-work endpoints share: checked like the Scenario runner's Optimize (/api/run/optimize) - invalid
    // input a 400, then a locked feature or input a 403 - and given the same annuity purchases to weigh
    public static class StopWorkEndpoint
    {
        public static async Task<IResult> AnswerAsync<T>(
            StopWorkInputs request, Dictionary<string, string> validationErrors, Func<AnnuityPurchaseOptions?, CancellationToken, T> answer,
            HttpContext context, FeatureAccess features, SpiaPayoutIndex spiaIndex, FreeDefaultsOptions freeDefaults)
        {
            if (validationErrors.Count > 0)
                return Results.ValidationProblem(validationErrors.ToDictionary(e => e.Key, e => new[] { e.Value }));

            var access = await features.ForAsync(context);
            var locked = FreeTier.LockedStopWork(request, access);
            foreach (var (key, message) in FreeTier.LockedInputs(request, access, freeDefaults)) locked[key] = message;
            foreach (var (key, message) in FreeTier.LockedAnnuity(request, access)) locked[key] = message;
            foreach (var (key, message) in FreeTier.LockedSpendingEvents(request.SpendingEvents, access)) locked[key] = message;
            if (locked.Count > 0) return FreeTier.Refused(locked);
            FreeTier.SplitAccounts(request, access, freeDefaults);

            var purchase = await OptimizerPurchases.ForAsync(access, considerAnnuities: true, request.AgeAtRetirement,
                OptimalRequest.ArrivalAges(request.Birthdate, request.RetirementDate, request.MoneyArrivals), female: false,
                spiaIndex, context.RequestAborted);

            // Seconds of work, on its own thread so the thread pool stays free for other requests; it stops when the caller goes
            var cancelled = context.RequestAborted;
            return Results.Ok(await Task.Factory.StartNew(() => answer(purchase, cancelled), cancelled,
                TaskCreationOptions.LongRunning, TaskScheduler.Default));
        }
    }
}
