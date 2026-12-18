using System.Reflection;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web
{
    // Gordon's system prompt (GordonPrompt.md, embedded), read once
    public sealed class GordonPrompt
    {
        public GordonPrompt()
        {
            using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("MonteCarloSimulation.Web.Gordon.GordonPrompt.md")
                ?? throw new InvalidOperationException("Gordon's prompt isn't embedded.");
            using var reader = new StreamReader(stream);
            Text = reader.ReadToEnd();
        }

        public string Text { get; }
    }

    public sealed class GordonTurnRequest
    {
        public string? Page { get; set; }
        public string? Language { get; set; }
        public string? QuestionId { get; set; }
        public JsonArray? Messages { get; set; }
    }

    public sealed class GordonSettingUpdate
    {
        public JsonElement? Value { get; set; }
        public bool Reset { get; set; }
    }

    // POST /api/gordon/turn: one model call of Gordon's conversation, streamed (contracts/gordon-turn.md). The page keeps
    // the conversation and runs the tools; this checks the visitor may use Gordon, counts their questions, bounds each
    // question's model calls, runs and tokens, and relays the model's reply. GET/PUT /api/gordon/settings: the Observe
    // page's Gordon section (the limits and the day's usage), behind the Observe token.
    public static class GordonEndpoints
    {
        public const string QuotaKey = "gordon";
        // Room left in a question's token budget below which no further call is made
        private const int ContextAllowance = 200;

        public static void MapGordon(this WebApplication app)
        {
            app.MapPost("/api/gordon/turn", TurnAsync);

            app.MapGet("/api/gordon/settings", (HttpContext context, IConfiguration config, GordonSettings settings, GordonUsage usage) =>
                ObserveAccessToken.Allows(context.Request, config)
                    ? Results.Ok(new GordonSettingsView(settings.List(), usage.View()))
                    : Results.StatusCode(StatusCodes.Status401Unauthorized));

            app.MapPut("/api/gordon/settings/{name}", (
                string name,
                GordonSettingUpdate update,
                HttpContext context,
                IConfiguration config,
                GordonSettings settings,
                GordonUsage usage,
                ILogger<GordonSettings> logger) =>
            {
                if (!ObserveAccessToken.Allows(context.Request, config))
                    return Results.StatusCode(StatusCodes.Status401Unauthorized);
                if (GordonSettings.SpecFor(name) is not { } spec) return Results.NotFound();

                int old = settings.Get(spec.Name);
                if (update.Reset)
                {
                    settings.Reset(spec);
                }
                else if (update.Value is not { ValueKind: JsonValueKind.Number } value
                    || !value.TryGetInt32(out int requested)
                    || !settings.TryChange(spec, requested))
                {
                    return Results.ValidationProblem(new Dictionary<string, string[]>
                    {
                        ["value"] = [$"Must be a whole number from {spec.Min:N0} to {spec.Max:N0}."]
                    });
                }

                logger.LogWarning("Observe: Gordon setting {Name} changed from {Old} to {New} by {Address}.",
                    spec.Name, old, settings.Get(spec.Name), context.Connection.RemoteIpAddress);
                return Results.Ok(new GordonSettingsView(settings.List(), usage.View()));
            });
        }

        private static async Task TurnAsync(HttpContext context, GordonTurnRequest request)
        {
            var services = context.RequestServices;
            var access = await services.GetRequiredService<FeatureAccess>().ForAsync(context);
            var flags = services.GetRequiredService<SiteFlags>();
            var settings = services.GetRequiredService<GordonSettings>();
            var questions = services.GetRequiredService<GordonQuestions>();
            var usage = services.GetRequiredService<GordonUsage>();
            var model = services.GetRequiredService<GordonModel>();
            var options = services.GetRequiredService<GordonModelOptions>();
            var prompt = services.GetRequiredService<GordonPrompt>();
            var quota = services.GetRequiredKeyedService<RequestQuota>(QuotaKey);
            var clock = services.GetRequiredService<TimeProvider>();
            var jsonOptions = services.GetRequiredService<IOptions<JsonOptions>>().Value.SerializerOptions;
            var logger = services.GetRequiredService<ILogger<GordonQuestions>>();

            // 1. The paid feature, before anything else: a Free visitor never reaches the model
            if (!access.Can(Features.Gordon))
            {
                await FreeTier.Refused(new Dictionary<string, string> { ["gordon"] = "Gordon is a Plus feature." }).ExecuteAsync(context);
                return;
            }

            // 2. The owner's switches and the model's configuration: the page falls back to the scripted guide
            if (!await flags.IsOnAsync(Flags.Gordon) || !await flags.IsOnAsync(Flags.GordonAi) || !options.IsConfigured)
            {
                await Results.Json(new { message = "Gordon's conversation is unavailable right now.", fallback = "script" },
                    statusCode: StatusCodes.Status503ServiceUnavailable).ExecuteAsync(context);
                return;
            }

            // 3. The request itself
            bool newQuestion = string.IsNullOrEmpty(request.QuestionId);
            var errors = new Dictionary<string, string[]>();
            if (!GordonTools.IsPage(request.Page)) errors["page"] = ["Unknown page."];
            if (request.Language is not ("en" or "es")) errors["language"] = ["Unknown language."];
            if (GordonTranscript.Validate(request.Messages, newQuestion, settings.MaxMessageChars) is { } problem)
                errors["messages"] = [problem];
            if (errors.Count > 0)
            {
                await Results.ValidationProblem(errors).ExecuteAsync(context);
                return;
            }

            // 4. A new question takes one of the visitor's questions this hour; tool results continue an open one
            string visitorKey = GordonQuestions.VisitorKey(context);
            GordonQuestion question;
            int? remaining = null;
            if (newQuestion)
            {
                var decision = quota.TryAcquire(visitorKey, settings.QuestionsPerHour);
                var headers = context.Response.Headers;
                headers[QuotaFilter.LimitHeader] = settings.QuestionsPerHour.ToString();
                headers[QuotaFilter.RemainingHeader] = decision.Remaining.ToString();
                headers[QuotaFilter.NextSlotHeader] = decision.NextSlotAt.UtcDateTime.ToString("O");
                if (!decision.Allowed)
                {
                    headers.RetryAfter = ((int)Math.Ceiling(decision.RetryAfter.TotalSeconds)).ToString();
                    await Results.Json(
                        new { message = "You've asked Gordon as many questions as an hour allows.", retryAt = decision.NextSlotAt.UtcDateTime, limit = settings.QuestionsPerHour },
                        statusCode: StatusCodes.Status429TooManyRequests).ExecuteAsync(context);
                    return;
                }
                question = questions.Open(visitorKey, decision.At, settings.MaxRunsPerQuestion, settings.MaxTokensPerQuestion);
                remaining = decision.Remaining;
                usage.AddQuestion();
            }
            else if (questions.Find(request.QuestionId!, visitorKey) is { } open
                && open.TryAnswerTools(GordonTranscript.ToolResultIds((JsonObject)request.Messages![^1]!)))
            {
                question = open;
                questions.Touch(question);
            }
            else
            {
                await Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["questionId"] = ["This question has ended. Ask again."]
                }).ExecuteAsync(context);
                return;
            }

            var writer = new GordonStreamWriter(context.Response, jsonOptions);
            var cancellationToken = context.RequestAborted;
            if (remaining is int left) await writer.WriteAsync(new GordonQuestionEvent(question.Id, left), cancellationToken);

            // 5. The question's budget: model calls and tokens
            var tools = GordonTools.For(request.Page!, access);
            int maxReply = settings.MaxReplyTokens;
            int fixedTokens = GordonTranscript.EstimateTokens(JsonValue.Create(prompt.Text)) + GordonTranscript.EstimateTokens(tools) + ContextAllowance;
            int roomForMessages = question.TokensLeft - maxReply - fixedTokens;
            if (roomForMessages <= 0 || !question.TrySpendModelCall())
            {
                questions.Close(question);
                await writer.WriteAsync(new GordonDoneEvent(GordonDoneEvent.Limit), cancellationToken);
                return;
            }

            var modelRequest = new GordonModelRequest(
                prompt.Text,
                Context(request.Page!, request.Language!, clock),
                tools,
                GordonTranscript.Trim(request.Messages!, roomForMessages),
                maxReply);

            // 6. The model's reply, relayed as it comes. Message text is never logged.
            var askedFor = new List<string>();
            try
            {
                await foreach (var modelEvent in model.StreamAsync(modelRequest, cancellationToken))
                {
                    switch (modelEvent)
                    {
                        case GordonTextDelta text:
                            await writer.WriteAsync(new GordonTextEvent(text.Text), cancellationToken);
                            break;
                        case GordonToolUse tool:
                            askedFor.Add(tool.Id);
                            // A run past the question's limit isn't sent to the page: the server answers it
                            JsonNode? answered = GordonTools.IsRun(tool.Name) && !question.TrySpendRun()
                                ? new JsonObject
                                {
                                    ["ok"] = false,
                                    ["error"] = "Run limit reached for this question. Answer with the results you already have, and offer to run more in the next question.",
                                }
                                : null;
                            await writer.WriteAsync(new GordonToolEvent(tool.Id, tool.Name, tool.Input, answered), cancellationToken);
                            break;
                        case GordonModelUsage used:
                            question.SpendTokens(used.InputTokens + used.OutputTokens + used.CacheReadTokens);
                            usage.AddTokens(used.InputTokens, used.OutputTokens, used.CacheReadTokens);
                            await writer.WriteAsync(new GordonUsageEvent(used.InputTokens, used.OutputTokens, used.CacheReadTokens), cancellationToken);
                            break;
                    }
                }
            }
            catch (Exception) when (cancellationToken.IsCancellationRequested)
            {
                logger.LogInformation("Gordon's turn stopped: the visitor left.");
                return;
            }
            catch (Exception e)
            {
                // A question the model failed to answer doesn't count against the visitor's hour (FR-020)
                logger.LogError(e, "Gordon's model call failed.");
                quota.Release(question.VisitorKey, question.QuotaTakenAt);
                usage.RemoveQuestion();
                questions.Close(question);
                await writer.WriteAsync(new GordonErrorEvent("Gordon couldn't answer just now."), CancellationToken.None);
                return;
            }

            if (askedFor.Count > 0)
            {
                question.AwaitTools(askedFor);
                await writer.WriteAsync(new GordonDoneEvent(GordonDoneEvent.Tool), cancellationToken);
            }
            else
            {
                questions.Close(question);
                await writer.WriteAsync(new GordonDoneEvent(GordonDoneEvent.End), cancellationToken);
            }
        }

        // What this call adds to the cached prompt: the page, the language to reply in, and today's date (for ages)
        private static string Context(string page, string language, TimeProvider clock) =>
            $"The visitor is on the {(page == GordonTools.Runner ? "Scenario runner" : "Optimizer")}. " +
            $"Reply in {(language == "es" ? "Spanish" : "English")}. " +
            $"Today is {DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime):yyyy-MM-dd}.";
    }

    public sealed record GordonSettingsView(IReadOnlyList<GordonSettingView> Settings, GordonUsageView Usage);
}
