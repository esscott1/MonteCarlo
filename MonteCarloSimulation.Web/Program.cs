using System.IO.Compression;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.Extensions.Options;
using Microsoft.FeatureManagement;
using MonteCarloSimulation.Core;
using MonteCarloSimulation.Optimizer;
using MonteCarloSimulation.Web;

var builder = WebApplication.CreateBuilder(args);

// Enums (e.g. WithdrawalStrategy) travel as readable names like "TaxOptimized" rather than ordinals.
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services.AddHttpClient<JiraClient>();
builder.Services.AddSingleton<ChangeRequestAgent>();

// The passphrase forms - change requests, Observe access and translation submissions - allow 5 attempts an hour per caller address, over a
// rolling hour (RequestQuota via QuotaFilter), so a refusal can say exactly when the next attempt is allowed.
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddKeyedSingleton(Quotas.ChangeRequest, (services, _) =>
    new RequestQuota(5, TimeSpan.FromHours(1), services.GetRequiredService<TimeProvider>()));
builder.Services.AddKeyedSingleton(Quotas.ObserveAccess, (services, _) =>
    new RequestQuota(5, TimeSpan.FromHours(1), services.GetRequiredService<TimeProvider>()));
builder.Services.AddKeyedSingleton(Quotas.Translations, (services, _) =>
    new RequestQuota(5, TimeSpan.FromHours(1), services.GetRequiredService<TimeProvider>()));
// Access codes allow more: a team testing from one office shares an address, and every attempt counts, right or wrong
builder.Services.AddKeyedSingleton(Quotas.TierAccess, (services, _) =>
    new RequestQuota(20, TimeSpan.FromHours(1), services.GetRequiredService<TimeProvider>()));

// Paid tiers: whether Plus and Pro are offered (SiteFlags, switched on the Observe page; defaults in "FeatureManagement"),
// each tier's features, price and access code ("Tiers"), and what a Free visitor's locked inputs are held to
// ("FreeDefaults").
builder.Services.AddFeatureManagement();
builder.Services.Configure<TiersOptions>(builder.Configuration.GetSection("Tiers"));
builder.Services.Configure<FreeDefaultsOptions>(builder.Configuration.GetSection("FreeDefaults"));
builder.Services.AddSingleton<SiteFlags>();
builder.Services.AddSingleton<IEntitlements, AccessCodeEntitlements>();
builder.Services.AddSingleton<FeatureAccess>();

// The Observe page's Visits section: visits per day, kept in a file (VisitCounter)
builder.Services.AddSingleton<VisitCounter>();

// The Annuity tab's suggested SPIA rate: the LifeAnnuities.us payout index, fetched at most weekly (SpiaPayoutIndex)
builder.Services.AddHttpClient(SpiaPayoutIndex.HttpClientName, client => client.Timeout = SpiaPayoutIndex.FetchTimeout);
builder.Services.AddSingleton<SpiaPayoutIndex>();

// The Scenario runner's results are large JSON (about 2.7 MB for 99 runs of 30 years) that shrinks about 5x, so
// /api/run's response is compressed (Brotli or gzip, as the browser accepts). Only that endpoint: /api/optimal streams
// its results line by line, which compression would hold back, and leaving the passphrase and token responses alone
// keeps compressed HTTPS clear of BREACH-style attacks. The fastest level: the bulk of the gain at little CPU.
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
});
builder.Services.Configure<BrotliCompressionProviderOptions>(options => options.Level = CompressionLevel.Fastest);
builder.Services.Configure<GzipCompressionProviderOptions>(options => options.Level = CompressionLevel.Fastest);

// The Observe token check runs on every Observe page load and needs no countdown, so it keeps the built-in limiter.
// Partitioned by caller IP and applied as middleware, so it rejects abusive traffic before the endpoint runs.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("observe-verify", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromHours(1) }));
    // Each page reports one visit per browser session, so 30 an hour is plenty for an office sharing an address
    options.AddPolicy(VisitsEndpoints.RateLimitPolicy, context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromHours(1) }));
    // Play the game's advisor checks the plan after each answer (RunCheckEndpoint)
    int runChecks = builder.Configuration.GetValue("RunCheck:PerHour", RunCheckEndpoint.DefaultPerHour);
    options.AddPolicy(RunCheckEndpoint.RateLimitPolicy, context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = runChecks, Window = TimeSpan.FromHours(1) }));
});

var app = builder.Build();

app.UseWhen(context => context.Request.Path.Equals("/api/run"), branch => branch.UseResponseCompression());

// The splash page is the home: "/" serves splash.html, which introduces the app and has tiles to the Scenario runner
// (index.html) and the Optimizer (optimal.html), plus the menu to Model Info/Translations/Observe. Every page keeps
// its file name, so /optimal.html and /index.html still work directly.
var defaultFiles = new DefaultFilesOptions();
defaultFiles.DefaultFileNames.Clear();
defaultFiles.DefaultFileNames.Add("splash.html");
app.UseDefaultFiles(defaultFiles);
// The pages' files aren't versioned, so a browser must check each one before reusing it (a 304 when unchanged): left to
// guess, it can keep an old inputs.js beside a new app.js after a deploy, and the page breaks
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = context => context.Context.Response.Headers.CacheControl = "no-cache"
});
app.UseRateLimiter();

app.MapPost("/api/run", async (
    RunRequest request,
    HttpContext context,
    FeatureAccess features,
    IOptionsMonitor<FreeDefaultsOptions> freeDefaults,
    IOptions<JsonOptions> jsonOptions) =>
{
    var (refusal, access) = await RunCheckEndpoint.CheckAsync(request, context, features, freeDefaults.CurrentValue);
    if (refusal is not null) return refusal;
    FreeTier.SplitAccounts(request, access, freeDefaults.CurrentValue);

    var parameters = request.ToParameters();
    var output = MonteCarloEngine.Run(parameters, carryOn: true);
    bool taxDetail = access.Can(Features.TaxDetail), classReturns = access.Can(Features.Game);
    return taxDetail && classReturns
        ? Results.Ok(new RunResponse(parameters, output))
        : FreeRunView.Result(
            parameters, output, jsonOptions.Value.SerializerOptions,
            taxDetail ? null : freeDefaults.CurrentValue.TaxDetailTeaserYears, classReturns);
});

app.MapRunCheck();
app.MapGame();

// The Optimal page: the annual spending that survives 80-85% of market paths per investment scenario, and the
// Social Security claiming age that allows the most. CPU-heavy (seconds), fully separate from /api/run, so results
// stream back as they're computed (OptimalStream); invalid input still gets a 400 before anything streams.
app.MapPost("/api/optimal", async (
    OptimalRequest request,
    HttpContext context,
    FeatureAccess features,
    SpiaPayoutIndex spiaIndex,
    IOptionsMonitor<FreeDefaultsOptions> freeDefaults,
    IOptions<JsonOptions> jsonOptions) =>
{
    var access = await features.ForAsync(context);
    FreeTier.LimitOptimizer(request, access);

    var validationErrors = request.Validate();
    if (validationErrors.Count > 0)
        return Results.ValidationProblem(validationErrors.ToDictionary(e => e.Key, e => new[] { e.Value }));

    var locked = FreeTier.LockedInputs(request, access, freeDefaults.CurrentValue);
    foreach (var (key, message) in FreeTier.LockedOptimizerAnnuity(request, access)) locked[key] = message;
    foreach (var (key, message) in FreeTier.LockedSurvivalRange(request, access)) locked[key] = message;
    foreach (var (key, message) in FreeTier.LockedOptimizeMix(request, access)) locked[key] = message;
    foreach (var (key, message) in FreeTier.LockedSpendingEvents(request.SpendingEvents, access)) locked[key] = message;
    if (locked.Count > 0) return FreeTier.Refused(locked);
    FreeTier.SplitAccounts(request, access, freeDefaults.CurrentValue);

    // The Optimizer also weighs buying an annuity (OptimizerPurchases), unless the visitor unticked "Consider buying an annuity"
    var purchase = await OptimizerPurchases.ForAsync(access, request.ConsiderAnnuities, request.AgeAtRetirement,
        OptimalRequest.ArrivalAges(request.Birthdate, request.RetirementDate, request.MoneyArrivals),
        request.AnnuitantIsFemale, spiaIndex, context.RequestAborted);
    return new OptimalStream(request.ToInputs(purchase), jsonOptions.Value.SerializerOptions, teaser: !access.Can(Features.OptimizerFull));
});

// The Scenario runner's Optimize: the Optimizer on the runner's own inputs (RunRequest.ToOptimizerInputs: 167 markets,
// every claiming age through the runner's Social Security claim, purchases while it holds fewer than three annuities), streamed
// like /api/optimal - the full result for optimizer-full, else the teaser. Checked like /api/run first.
app.MapPost("/api/run/optimize", async (
    RunRequest request,
    HttpContext context,
    FeatureAccess features,
    SpiaPayoutIndex spiaIndex,
    IOptionsMonitor<FreeDefaultsOptions> freeDefaults,
    IOptions<JsonOptions> jsonOptions) =>
{
    var validationErrors = request.Validate();
    if (validationErrors.Count > 0)
        return Results.ValidationProblem(validationErrors.ToDictionary(e => e.Key, e => new[] { e.Value }));

    var access = await features.ForAsync(context);
    var locked = FreeTier.LockedInputs(request, access, freeDefaults.CurrentValue);
    foreach (var (key, message) in FreeTier.LockedAnnuity(request, access)) locked[key] = message;
    foreach (var (key, message) in FreeTier.LockedSpendingEvents(request.SpendingEvents, access)) locked[key] = message;
    if (locked.Count > 0) return FreeTier.Refused(locked);
    FreeTier.SplitAccounts(request, access, freeDefaults.CurrentValue);

    // The runner asks for a man's rate (its gender choice is hidden), as its suggested SPIA rate does. Annuities the
    // scenario plans to buy don't stop a purchase: they count towards the Optimizer's limit of three.
    var purchase = await OptimizerPurchases.ForAsync(access, considerAnnuities: true, request.AgeAtRetirement,
        OptimalRequest.ArrivalAges(request.Birthdate, request.RetirementDate, request.MoneyArrivals), female: false, spiaIndex, context.RequestAborted);
    return new OptimalStream(request.ToOptimizerInputs(purchase), jsonOptions.Value.SerializerOptions, teaser: !access.Can(Features.OptimizerFull));
});

// The Scenario runner's Optimize Social Security: with the runner's spend and every other input held, the claiming age
// (each birthday 62-70, on the flyout's 62/67/70 estimates) that lets the most of 167 simulated markets survive, and how
// the runner's own claim does on the same markets (SocialSecurityOptimizer). Plus (optimizer-full). Fast, so one answer.
app.MapPost("/api/run/optimize-social-security", async (
    SocialSecurityRequest request,
    HttpContext context,
    FeatureAccess features,
    IOptionsMonitor<FreeDefaultsOptions> freeDefaults) =>
{
    var validationErrors = request.Validate();
    foreach (var (key, message) in request.ValidateEstimates()) validationErrors[key] = message;
    if (validationErrors.Count > 0)
        return Results.ValidationProblem(validationErrors.ToDictionary(e => e.Key, e => new[] { e.Value }));

    var access = await features.ForAsync(context);
    var locked = FreeTier.LockedSocialSecurityOptimizer(access);
    foreach (var (key, message) in FreeTier.LockedInputs(request, access, freeDefaults.CurrentValue)) locked[key] = message;
    foreach (var (key, message) in FreeTier.LockedAnnuity(request, access)) locked[key] = message;
    foreach (var (key, message) in FreeTier.LockedSpendingEvents(request.SpendingEvents, access)) locked[key] = message;
    if (locked.Count > 0) return FreeTier.Refused(locked);
    FreeTier.SplitAccounts(request, access, freeDefaults.CurrentValue);

    var choice = await Task.Run(() => request.BestClaim(context.RequestAborted), context.RequestAborted);
    return Results.Ok(choice);
});

// The stop-work date solver: how many more years of work a monthly spend needs on the Scenario runner's inputs, never
// disagreeing with its Optimize (StopWorkSolver). Plus (optimizer-full). No page calls it: its reader words the answer.
app.MapPost("/api/run/stop-work", (
    StopWorkRequest request,
    HttpContext context,
    FeatureAccess features,
    SpiaPayoutIndex spiaIndex,
    IOptionsMonitor<FreeDefaultsOptions> freeDefaults) =>
    StopWorkEndpoint.AnswerAsync(request, request.ValidateQuestion(), request.Solve, context, features, spiaIndex, freeDefaults.CurrentValue));

// What one more year of work, beyond the years already answered, adds to the monthly spend: two Optimize runs
app.MapPost("/api/run/stop-work/one-more-year", (
    OneMoreYearRequest request,
    HttpContext context,
    FeatureAccess features,
    SpiaPayoutIndex spiaIndex,
    IOptionsMonitor<FreeDefaultsOptions> freeDefaults) =>
    StopWorkEndpoint.AnswerAsync(request, request.ValidateQuestion(), request.Compare, context, features, spiaIndex, freeDefaults.CurrentValue));

// Checks run cheapest-first: shape, then passphrase, and only then the paid agent call.
app.MapPost("/api/change-request", async (
    ChangeRequest request,
    ChangeRequestAgent agent,
    JiraClient jira,
    IConfiguration config,
    ILogger<Program> logger,
    CancellationToken ct) =>
{
    var validationErrors = request.Validate();
    if (validationErrors.Count > 0)
        return Results.ValidationProblem(validationErrors.ToDictionary(e => e.Key, e => new[] { e.Value }));

    if (!ChangeRequest.PassphraseMatches(request.Passphrase, config["ChangeRequest:Passphrase"]))
    {
        logger.LogWarning("Change request rejected: incorrect passphrase.");
        return Results.Json(new { message = "Incorrect passphrase." }, statusCode: StatusCodes.Status401Unauthorized);
    }

    if (string.IsNullOrEmpty(config["Anthropic:ApiKey"]) || string.IsNullOrEmpty(config["Jira:ApiToken"]))
    {
        logger.LogError("Change request cannot run: Anthropic or Jira credentials are not configured.");
        return Results.Json(
            new { message = "Change requests are not configured on this server." },
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }

    // The model has no clock of its own, so the timestamp is generated here and passed in
    // as trusted input for it to append.
    var timestamp = DateTime.UtcNow.ToString("yyyy-MM-dd HH:mm") + " UTC";

    try
    {
        var story = await agent.ComposeStoryAsync(request.Summary, request.Description, timestamp, ct);
        var issue = await jira.CreateStoryAsync(story.Summary, story.Description, [StoryLabels.TitleChange], ct);

        // Straight to In Progress: that move is what makes the Jira rule dispatch the story to the agent workflows, which
        // open a pull request. Merging that PR is the only human approval - there's no triage step in Jira. If the move
        // fails, the story still exists and the visitor still gets its key; moving it by hand starts the agent.
        try
        {
            await jira.TransitionAsync(issue.Key, JiraClient.InProgress, ct);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Created {IssueKey} but couldn't move it to In Progress, so the agent hasn't started.", issue.Key);
        }

        logger.LogInformation("Created Jira story {IssueKey} (server corrected: {Corrected}).", issue.Key, story.ServerCorrected);
        return Results.Ok(new ChangeRequestResponse(
            issue.Key, issue.Url, story.Summary, story.Description, story.ServerCorrected));
    }
    catch (Exception ex)
    {
        logger.LogError(ex, "Change request failed.");
        return Results.Json(
            new { message = "The change request could not be completed. Please try again." },
            statusCode: StatusCodes.Status502BadGateway);
    }
}).AddEndpointFilter(new QuotaFilter(
    app.Services.GetRequiredKeyedService<RequestQuota>(Quotas.ChangeRequest), "Too many change requests from this address."));

// The Translations page's Submit: a reviewer's Spanish corrections become a Jira story labelled agent-translation-update,
// moved straight to In Progress like change requests, so the agent-translation-update workflow opens a pull request that
// applies exactly these strings to es.json. Checks run cheapest-first: passphrase, then every edit against the current
// es.json. No AI is involved, so only Jira needs credentials.
app.MapPost("/api/translations/proposal", async (
    TranslationProposal request,
    JiraClient jira,
    IConfiguration config,
    IWebHostEnvironment environment,
    ILogger<Program> logger,
    CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.Passphrase))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["passphrase"] = ["Passphrase is required."] });
    if (!ChangeRequest.PassphraseMatches(request.Passphrase, config["ChangeRequest:Passphrase"]))
    {
        logger.LogWarning("Translation proposal rejected: incorrect passphrase.");
        return Results.Json(new { message = "Incorrect passphrase." }, statusCode: StatusCodes.Status401Unauthorized);
    }

    var spanish = await TranslationFiles.ReadSpanishAsync(environment, ct);
    var validationErrors = request.Validate(spanish);
    if (validationErrors.Count > 0)
        return Results.ValidationProblem(validationErrors.ToDictionary(e => e.Key, e => new[] { e.Value }));

    if (string.IsNullOrEmpty(config["Jira:ApiToken"]))
    {
        logger.LogError("Translation proposal cannot run: Jira credentials are not configured.");
        return Results.Json(new { message = "Translation updates are not configured on this server." }, statusCode: StatusCodes.Status503ServiceUnavailable);
    }

    var timestamp = DateTime.UtcNow.ToString("yyyy-MM-dd HH:mm") + " UTC";
    var (description, block) = TranslationRules.StoryText(request.Edits, spanish, request.Note);
    string summary = $"Spanish translation update: {request.Edits.Count} string{(request.Edits.Count == 1 ? "" : "s")} {timestamp}";

    try
    {
        var issue = await jira.CreateStoryAsync(summary, description, [StoryLabels.TranslationUpdate], ct, block);
        try
        {
            await jira.TransitionAsync(issue.Key, JiraClient.InProgress, ct);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Created {IssueKey} but couldn't move it to In Progress, so the workflow hasn't started.", issue.Key);
        }

        logger.LogInformation("Created Jira story {IssueKey} with {Count} translation edits.", issue.Key, request.Edits.Count);
        return Results.Ok(new { issueKey = issue.Key, issueUrl = issue.Url, count = request.Edits.Count });
    }
    catch (Exception ex)
    {
        logger.LogError(ex, "Translation proposal failed.");
        return Results.Json(new { message = "The translation update could not be submitted. Please try again." }, statusCode: StatusCodes.Status502BadGateway);
    }
}).AddEndpointFilter(new QuotaFilter(
    app.Services.GetRequiredKeyedService<RequestQuota>(Quotas.Translations), "Too many translation submissions from this address."));

// Issues a short-lived, stateless signed token gating the Observe dashboard, keyed by the
// same passphrase already used for change requests - no separate secret to provision.
app.MapPost("/api/observe-access", (ObserveAccessRequest request, IConfiguration config, ILogger<Program> logger) =>
{
    if (string.IsNullOrWhiteSpace(request.Passphrase))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["passphrase"] = new[] { "Passphrase is required." } });

    var secret = config["ChangeRequest:Passphrase"];
    if (!ChangeRequest.PassphraseMatches(request.Passphrase, secret))
    {
        logger.LogWarning("Observe access rejected: incorrect passphrase.");
        return Results.Json(new { message = "Incorrect passphrase." }, statusCode: StatusCodes.Status401Unauthorized);
    }

    return Results.Ok(new { token = ObserveAccessToken.Issue(secret!) });
}).AddEndpointFilter(new QuotaFilter(
    app.Services.GetRequiredKeyedService<RequestQuota>(Quotas.ObserveAccess), "Too many attempts from this address."));

// Verifies a token issued above. Pure computation from the token + shared secret - no
// server-side session state - so it works identically no matter which instance handles it.
app.MapGet("/api/observe-access/verify", (HttpContext ctx, IConfiguration config) =>
    ObserveAccessToken.Allows(ctx.Request, config)
        ? Results.Ok()
        : Results.StatusCode(StatusCodes.Status401Unauthorized)).RequireRateLimiting("observe-verify");

app.MapTierAccess();
app.MapSiteFlags();
app.MapVisits();
app.MapSpiaRate();

app.Run();

record RunResponse(SimulationParameters Parameters, SimulationRunOutput Output);

record ChangeRequestResponse(string IssueKey, string IssueUrl, string Summary, string Description, bool ServerCorrected);

record ObserveAccessRequest(string Passphrase);

// Service keys of the RequestQuota singletons
static class Quotas
{
    public const string ChangeRequest = "change-request";
    public const string ObserveAccess = "observe-access";
    public const string Translations = "translations";
    public const string TierAccess = "tier-access";
}
