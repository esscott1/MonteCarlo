using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;
using static MonteCarloSimulation.Web.Tests.GordonTestApp;

namespace MonteCarloSimulation.Web.Tests
{
    // POST /api/gordon/turn (contracts/gordon-turn.md): who may use it, the owner's switches and limits, how a question
    // and its tool results are counted and bounded, and the stream's events. The model is scripted.
    public class GordonTurnTests
    {
        [Fact]
        public async Task AFreeVisitor_IsRefused_WithoutCallingTheModel()
        {
            using var app = new GordonTestApp(Tier.Free);

            using var response = await TurnAsync(app.Client(), Question("Hello"));

            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
            Assert.Empty(app.Model.Requests);
        }

        // Access that ended (the access page's 12-hour cookie) is a 403 like Free, which the panel turns into "enter your
        // code again"; the same code's current cookie is let in
        [Fact]
        public async Task AnExpiredAccessCookie_IsRefused_LikeFree()
        {
            const string code = "plus-test-code";
            using var app = new GordonTestApp(tier: null, settings: new() { ["Tiers:Plus:AccessCode"] = code });
            var client = app.Client();
            string expired = TierAccessToken.Issue(Tier.Plus, code, DateTimeOffset.UtcNow - TierAccessToken.Lifetime - TimeSpan.FromMinutes(1));
            string current = TierAccessToken.Issue(Tier.Plus, code, DateTimeOffset.UtcNow);

            using var refused = await TurnAsync(client, Question("Hello"), cookie: $"{TierAccessToken.CookieName}={expired}");
            using var allowed = await TurnAsync(client, Question("Hello"), cookie: $"{TierAccessToken.CookieName}={current}");

            Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
            Assert.Equal(HttpStatusCode.OK, allowed.StatusCode);
            Assert.Single(app.Model.Requests);
        }

        [Theory]
        [InlineData(Flags.Gordon)]
        [InlineData(Flags.GordonAi)]
        public async Task ASwitchOff_Is503_WithTheScriptedFallback(string flag)
        {
            using var app = new GordonTestApp();
            app.Service<SiteFlags>().Set(flag, false);

            using var response = await TurnAsync(app.Client(), Question("Hello"));

            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
            Assert.Equal("script", body.GetProperty("fallback").GetString());
            Assert.Empty(app.Model.Requests);
        }

        [Fact]
        public async Task AnUnconfiguredModel_Is503()
        {
            using var app = new GordonTestApp(configured: false);

            using var response = await TurnAsync(app.Client(), Question("Hello"));

            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        }

        [Fact]
        public async Task ABadRequest_Is400_WithoutCallingTheModel()
        {
            using var app = new GordonTestApp();
            var client = app.Client();

            using var page = await TurnAsync(client, Question("Hello"), page: "splash");
            using var language = await TurnAsync(client, Question("Hello"), language: "fr");
            using var tooLong = await TurnAsync(client, Question(new string('a', 2_001)));
            using var empty = await TurnAsync(client, Question("   "));

            Assert.All([page, language, tooLong, empty], r => Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode));
            Assert.Contains("2,000 characters", await tooLong.Content.ReadAsStringAsync());
            Assert.Empty(app.Model.Requests);
        }

        [Fact]
        public async Task AQuestion_StreamsItsIdThenTheReplyThenDone()
        {
            using var app = new GordonTestApp();
            app.Model.Enqueue(FakeGordonModel.Text("Your plan survives 85 of 99 markets.", input: 1_200, output: 40));

            using var response = await TurnAsync(app.Client(), Question("¿Cómo va mi plan?"), language: "es");

            Assert.Equal("application/x-ndjson", response.Content.Headers.ContentType?.MediaType);
            var events = await EventsAsync(response);
            Assert.Equal(["question", "text", "usage", "done"], events.Select(e => e.GetProperty("type").GetString()));
            Assert.Equal(49, events[0].GetProperty("remaining").GetInt32());
            Assert.Equal("Your plan survives 85 of 99 markets.", events[1].GetProperty("delta").GetString());
            Assert.Equal(1_200, events[2].GetProperty("inputTokens").GetInt32());
            Assert.Equal("end", events[3].GetProperty("stop").GetString());

            var sent = Assert.Single(app.Model.Requests);
            Assert.Contains("You are Gordon", sent.SystemPrompt);
            Assert.Contains("Reply in Spanish", sent.Context);
            Assert.Contains("Scenario runner", sent.Context);
            Assert.Equal(800, sent.MaxTokens);
            Assert.Contains(sent.Tools, t => t!["name"]!.GetValue<string>() == GordonTools.RunScenario);
            Assert.DoesNotContain(sent.Tools, t => t!["name"]!.GetValue<string>() == GordonTools.FindOptimal);
        }

        [Fact]
        public async Task TheOptimizer_GetsItsOwnTools()
        {
            using var app = new GordonTestApp();

            using var response = await TurnAsync(app.Client(), Question("What can I spend?"), page: "optimizer");

            var tools = Assert.Single(app.Model.Requests).Tools.Select(t => t!["name"]!.GetValue<string>()).ToList();
            Assert.Contains(GordonTools.FindOptimal, tools);
            Assert.Contains(GordonTools.OpenInScenarioRunner, tools);
            Assert.DoesNotContain(GordonTools.RunScenario, tools);
            Assert.Contains("Optimizer", app.Model.Requests[0].Context);
        }

        [Fact]
        public async Task ToolResults_ContinueTheQuestion_WithoutTakingAnotherOfTheHoursQuestions()
        {
            using var app = new GordonTestApp();
            var client = app.Client();
            app.Model.Enqueue(FakeGordonModel.Tool("t1", GordonTools.RunScenario));
            app.Model.Enqueue(FakeGordonModel.Text("Done."));

            var conversation = Question("Run my plan");
            var first = await EventsAsync(await TurnAsync(client, conversation));
            string id = first[0].GetProperty("id").GetString()!;
            var tool = first.Single(e => e.GetProperty("type").GetString() == "tool");
            Assert.Equal(GordonTools.RunScenario, tool.GetProperty("name").GetString());
            Assert.False(tool.TryGetProperty("result", out var result) && result.ValueKind != JsonValueKind.Null);
            Assert.Equal("tool", first[^1].GetProperty("stop").GetString());

            var second = await EventsAsync(await TurnAsync(client, WithToolResults(conversation, ("t1", GordonTools.RunScenario)), id));
            Assert.DoesNotContain(second, e => e.GetProperty("type").GetString() == "question");
            Assert.Equal("end", second[^1].GetProperty("stop").GetString());

            // The next question is the visitor's second of the hour
            var third = await EventsAsync(await TurnAsync(client, Question("And now?")));
            Assert.Equal(48, third[0].GetProperty("remaining").GetInt32());
        }

        [Fact]
        public async Task The51stQuestionInAnHour_IsRefused_WithWhenTheVisitorCanAskAgain()
        {
            using var app = new GordonTestApp();
            var client = app.Client();
            for (int i = 0; i < 50; i++)
                using (var allowed = await TurnAsync(client, Question($"Question {i}")))
                    Assert.Equal(HttpStatusCode.OK, allowed.StatusCode);

            using var refused = await TurnAsync(client, Question("One more"));

            Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
            Assert.NotNull(refused.Headers.RetryAfter);
            var body = JsonDocument.Parse(await refused.Content.ReadAsStringAsync()).RootElement;
            Assert.True(body.GetProperty("retryAt").GetDateTime() > DateTime.UtcNow);
            Assert.Equal(50, body.GetProperty("limit").GetInt32());
            Assert.Equal(50, app.Model.Requests.Count);
        }

        [Fact]
        public async Task AContinuation_MustNameThisVisitorsOpenQuestion()
        {
            using var app = new GordonTestApp();
            var client = app.Client();
            app.Model.Enqueue(FakeGordonModel.Tool("t1", GordonTools.GetPageState));
            var conversation = Question("Hi");
            string id = (await EventsAsync(await TurnAsync(client, conversation)))[0].GetProperty("id").GetString()!;
            var withResults = WithToolResults(conversation, ("t1", GordonTools.GetPageState));

            using var unknown = await TurnAsync(client, withResults, "not-a-question");
            using var someoneElse = await TurnAsync(client, withResults, id, cookie: "tier-access=Plus.999.signature");
            using var mismatched = await TurnAsync(client, WithToolResults(conversation, ("other", GordonTools.GetPageState)), id);

            Assert.All([unknown, someoneElse, mismatched], r => Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode));
            Assert.Single(app.Model.Requests);
        }

        [Fact]
        public async Task AQuestion_StopsAfterEightModelCalls()
        {
            using var app = new GordonTestApp();
            var client = app.Client();
            var conversation = Question("Keep going");
            string? id = null;
            for (int call = 1; call <= GordonQuestions.MaxModelCalls; call++)
            {
                app.Model.Enqueue(FakeGordonModel.Tool($"t{call}", GordonTools.GetPageState));
                var events = await EventsAsync(await TurnAsync(client, conversation, id));
                id ??= events[0].GetProperty("id").GetString();
                Assert.Equal("tool", events[^1].GetProperty("stop").GetString());
                conversation = WithToolResults(conversation, ($"t{call}", GordonTools.GetPageState));
            }

            var last = await EventsAsync(await TurnAsync(client, conversation, id));

            Assert.Equal("limit", Assert.Single(last).GetProperty("stop").GetString());
            Assert.Equal(GordonQuestions.MaxModelCalls, app.Model.Requests.Count);
        }

        [Fact]
        public async Task ARunPastTheQuestionsLimit_IsAnsweredByTheServer_NotThePage()
        {
            using var app = new GordonTestApp();
            var client = app.Client();
            var conversation = Question("Try four plans");
            string? id = null;
            for (int run = 1; run <= 4; run++)
            {
                app.Model.Enqueue(FakeGordonModel.Tool($"r{run}", GordonTools.RunScenario));
                var events = await EventsAsync(await TurnAsync(client, conversation, id));
                id ??= events[0].GetProperty("id").GetString();
                var tool = events.Single(e => e.GetProperty("type").GetString() == "tool");
                bool answered = tool.TryGetProperty("result", out var result) && result.ValueKind == JsonValueKind.Object;
                Assert.Equal(run > 3, answered);
                if (answered) Assert.False(result.GetProperty("ok").GetBoolean());
                conversation = WithToolResults(conversation, ($"r{run}", GordonTools.RunScenario));
            }
        }

        [Fact]
        public async Task AQuestion_StopsWhenItsTokenBudgetIsSpent()
        {
            using var app = new GordonTestApp(settings: new() { ["Gordon:Defaults:MaxTokensPerQuestion"] = "5000" });
            var client = app.Client();
            var conversation = Question("Hi");
            app.Model.Enqueue([new GordonToolUse("t1", GordonTools.GetPageState, new JsonObject()), new GordonModelUsage(4_000, 500, 0), new GordonModelStop("tool_use")]);
            string id = (await EventsAsync(await TurnAsync(client, conversation)))[0].GetProperty("id").GetString()!;

            var next = await EventsAsync(await TurnAsync(client, WithToolResults(conversation, ("t1", GordonTools.GetPageState)), id));

            Assert.Equal("limit", Assert.Single(next).GetProperty("stop").GetString());
            Assert.Single(app.Model.Requests);
        }

        [Fact]
        public async Task AModelFailure_SendsAnError_AndGivesTheQuestionBack()
        {
            using var app = new GordonTestApp(settings: new() { ["Gordon:Defaults:QuestionsPerHour"] = "1" });
            var client = app.Client();

            // Failing on the first call...
            app.Model.EnqueueFailure();
            var failed = await EventsAsync(await TurnAsync(client, Question("Hello")));
            Assert.Equal("error", failed[^1].GetProperty("type").GetString());
            Assert.Equal("script", failed[^1].GetProperty("fallback").GetString());

            // ...or on a later tool step, the visitor's one question of the hour is still theirs
            app.Model.Enqueue(FakeGordonModel.Tool("t1", GordonTools.GetPageState));
            app.Model.EnqueueFailure();
            var conversation = Question("Again");
            var opened = await EventsAsync(await TurnAsync(client, conversation));
            string id = opened[0].GetProperty("id").GetString()!;
            var laterFailure = await EventsAsync(await TurnAsync(client, WithToolResults(conversation, ("t1", GordonTools.GetPageState)), id));
            Assert.Equal("error", laterFailure[^1].GetProperty("type").GetString());

            using var stillAllowed = await TurnAsync(client, Question("Third time"));
            Assert.Equal(HttpStatusCode.OK, stillAllowed.StatusCode);
            Assert.Equal(1, app.Service<GordonUsage>().View().Today.Questions);
        }

        [Fact]
        public async Task NoLogLine_ContainsTheVisitorsMessage()
        {
            using var app = new GordonTestApp();
            const string secret = "my-very-private-phrase-42";
            app.Model.EnqueueFailure();

            await EventsAsync(await TurnAsync(app.Client(), Question(secret)));
            await EventsAsync(await TurnAsync(app.Client(), Question(secret)));

            Assert.NotEmpty(app.Logs.Lines);
            Assert.DoesNotContain(app.Logs.Lines, line => line.Contains(secret));
        }

        [Fact]
        public async Task UsageIsCountedPerDay()
        {
            using var app = new GordonTestApp();
            app.Model.Enqueue([new GordonTextDelta("Hi."), new GordonModelUsage(1_000, 50, 3_000), new GordonModelStop("end_turn")]);

            await EventsAsync(await TurnAsync(app.Client(), Question("Hello")));

            var today = app.Service<GordonUsage>().View().Today;
            Assert.Equal(1, today.Questions);
            Assert.Equal(1_000, today.InputTokens);
            Assert.Equal(50, today.OutputTokens);
            Assert.Equal(3_000, today.CacheReadTokens);
        }

        [Fact]
        public async Task ALongConversation_IsTrimmedToTheQuestionsBudget_KeepingTheCurrentQuestion()
        {
            using var app = new GordonTestApp(settings: new() { ["Gordon:Defaults:MaxTokensPerQuestion"] = "8000" });
            var conversation = new JsonArray();
            for (int i = 0; i < 40; i++)
            {
                conversation.Add(new JsonObject { ["role"] = "user", ["content"] = $"Old question {i} " + new string('x', 1_000) });
                conversation.Add(new JsonObject { ["role"] = "assistant", ["content"] = "Old answer " + new string('y', 1_000) });
            }
            conversation.Add(new JsonObject { ["role"] = "user", ["content"] = "The newest question" });

            await EventsAsync(await TurnAsync(app.Client(), conversation));

            var sent = Assert.Single(app.Model.Requests).Messages;
            Assert.True(sent.Count < conversation.Count);
            Assert.Equal("user", sent[0]!["role"]!.GetValue<string>());
            Assert.Equal("The newest question", sent[^1]!["content"]!.GetValue<string>());
        }
    }

    // The pieces below the endpoint, with exact inputs
    public class GordonComponentTests
    {
        private static Access Plus(params string[] without) =>
            new(SiteModes.PlusAvailable, Tier.Plus, Features.All.Where(f => f != Features.AnnuityGender && !without.Contains(f)).ToList(), []);

        private static List<string> Names(JsonArray tools) => tools.Select(t => t!["name"]!.GetValue<string>()).ToList();

        private static JsonObject Fields(JsonArray tools) =>
            tools.Single(t => t!["name"]!.GetValue<string>() == GordonTools.SetInputs)!["input_schema"]!["properties"]!.AsObject();

        [Fact]
        public void Tools_FollowThePage_AndTheVisitorsFeatures()
        {
            Assert.Equal(
                [GordonTools.GetPageState, GordonTools.SetInputs, GordonTools.RunScenario, GordonTools.Optimize, GordonTools.OptimizeSocialSecurity],
                Names(GordonTools.For(GordonTools.Runner, Plus())));
            Assert.DoesNotContain(GordonTools.OptimizeSocialSecurity, Names(GordonTools.For(GordonTools.Runner, Plus(Features.OptimizerFull))));
            Assert.Equal(
                [GordonTools.GetPageState, GordonTools.SetInputs, GordonTools.FindOptimal, GordonTools.OpenInScenarioRunner],
                Names(GordonTools.For(GordonTools.Optimizer, Plus())));
        }

        [Fact]
        public void SetInputs_OffersOnlyTheFieldsTheVisitorHas()
        {
            var full = Fields(GordonTools.For(GordonTools.Runner, Plus()));
            Assert.True(full.ContainsKey("moneyArriving"));
            Assert.True(full.ContainsKey("rothConversions"));
            Assert.True(full.ContainsKey("monthlySpending"));

            var limited = Fields(GordonTools.For(GordonTools.Runner, Plus(Features.Inheritance, Features.RothConversions)));
            Assert.False(limited.ContainsKey("moneyArriving"));
            Assert.False(limited.ContainsKey("rothConversions"));

            var optimizer = Fields(GordonTools.For(GordonTools.Optimizer, Plus()));
            Assert.True(optimizer.ContainsKey("socialSecurityEstimates"));
            Assert.False(optimizer.ContainsKey("monthlySpending"));
        }

        [Fact]
        public void IsRun_CountsTheToolsThatRunTheEngine()
        {
            Assert.True(GordonTools.IsRun(GordonTools.RunScenario));
            Assert.True(GordonTools.IsRun(GordonTools.FindOptimal));
            Assert.False(GordonTools.IsRun(GordonTools.SetInputs));
            Assert.False(GordonTools.IsRun(GordonTools.GetPageState));
        }

        [Fact]
        public void Trim_KeepsToolCallsWithTheirResults_AndStartsWithAQuestion()
        {
            var conversation = new JsonArray
            {
                new JsonObject { ["role"] = "user", ["content"] = "First " + new string('a', 4_000) },
                new JsonObject { ["role"] = "assistant", ["content"] = "Answer " + new string('b', 4_000) },
            };
            conversation = GordonTestApp.WithToolResults(
                [.. conversation.Select(n => n!.DeepClone()), new JsonObject { ["role"] = "user", ["content"] = "Second" }],
                ("t1", GordonTools.RunScenario));

            var trimmed = GordonTranscript.Trim(conversation, budgetTokens: 200);

            Assert.Equal(3, trimmed.Count);
            Assert.Equal("Second", trimmed[0]!["content"]!.GetValue<string>());
            Assert.Equal("tool_use", trimmed[1]!["content"]![0]!["type"]!.GetValue<string>());
            Assert.Equal("tool_result", trimmed[2]!["content"]![0]!["type"]!.GetValue<string>());

            Assert.Equal(conversation.Count, GordonTranscript.Trim(conversation, budgetTokens: 100_000).Count);
        }

        [Fact]
        public void Validate_ChecksTheShapeAndHowTheTurnEnds()
        {
            var question = GordonTestApp.Question("Hello");
            Assert.Null(GordonTranscript.Validate(question, newQuestion: true, 2_000));
            Assert.NotNull(GordonTranscript.Validate(question, newQuestion: false, 2_000));
            Assert.NotNull(GordonTranscript.Validate([], newQuestion: true, 2_000));
            Assert.NotNull(GordonTranscript.Validate(
                [new JsonObject { ["role"] = "assistant", ["content"] = "Hi" }], newQuestion: true, 2_000));
            Assert.NotNull(GordonTranscript.Validate(
                [new JsonObject { ["role"] = "user", ["content"] = new JsonArray(new JsonObject { ["type"] = "image" }) }], newQuestion: true, 2_000));

            var answered = GordonTestApp.WithToolResults(question, ("t1", GordonTools.SetInputs), ("t2", GordonTools.RunScenario));
            Assert.Null(GordonTranscript.Validate(answered, newQuestion: false, 2_000));
            Assert.NotNull(GordonTranscript.Validate(answered, newQuestion: true, 2_000));
        }

        [Fact]
        public void TheVisitorKey_IsTheAddress_PlusTheAccessTokensTierAndExpiry()
        {
            var context = new Microsoft.AspNetCore.Http.DefaultHttpContext();
            context.Connection.RemoteIpAddress = IPAddress.Parse("203.0.113.7");
            Assert.Equal("203.0.113.7", GordonQuestions.VisitorKey(context));

            context.Request.Headers.Cookie = "tier-access=Plus.1767225600.c2lnbmF0dXJl";
            Assert.Equal("203.0.113.7|Plus.1767225600", GordonQuestions.VisitorKey(context));
        }
    }
}
