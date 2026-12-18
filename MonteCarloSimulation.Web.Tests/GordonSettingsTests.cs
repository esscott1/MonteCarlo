using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using static MonteCarloSimulation.Web.Tests.GordonTestApp;

namespace MonteCarloSimulation.Web.Tests
{
    // The Observe page's Gordon settings (contracts/gordon-observe.md): the five limits with their defaults and ranges,
    // behind the Observe token, applied from the next question with no restart, and kept across one
    public class GordonSettingsTests
    {
        private static HttpRequestMessage Request(HttpMethod method, string path, string? token, object? body = null)
        {
            var request = new HttpRequestMessage(method, path);
            if (token is not null) request.Headers.Add(ObserveAccessToken.Header, token);
            if (body is not null) request.Content = JsonContent.Create(body);
            return request;
        }

        private static async Task<JsonElement> JsonAsync(HttpResponseMessage response)
        {
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();
        }

        private static JsonElement Setting(JsonElement view, string name) =>
            view.GetProperty("settings").EnumerateArray().Single(s => s.GetProperty("name").GetString() == name);

        [Fact]
        public async Task TheSettings_StartAtTheirDefaults_InOrder_WithTheDaysUsage()
        {
            using var app = new GordonTestApp();

            var view = await JsonAsync(await app.Client().SendAsync(Request(HttpMethod.Get, "/api/gordon/settings", ObserveToken())));

            Assert.Equal(
                ["questionsPerHour", "maxMessageChars", "maxRunsPerQuestion", "maxReplyTokens", "maxTokensPerQuestion"],
                view.GetProperty("settings").EnumerateArray().Select(s => s.GetProperty("name").GetString()));
            var perHour = Setting(view, "questionsPerHour");
            Assert.Equal(50, perHour.GetProperty("value").GetInt32());
            Assert.Equal(50, perHour.GetProperty("default").GetInt32());
            Assert.Equal(1, perHour.GetProperty("min").GetInt32());
            Assert.Equal(500, perHour.GetProperty("max").GetInt32());
            Assert.Equal(JsonValueKind.Null, perHour.GetProperty("changedAt").ValueKind);
            Assert.Equal(2_000, Setting(view, "maxMessageChars").GetProperty("value").GetInt32());
            Assert.Equal(3, Setting(view, "maxRunsPerQuestion").GetProperty("value").GetInt32());
            Assert.Equal(800, Setting(view, "maxReplyTokens").GetProperty("value").GetInt32());
            Assert.Equal(40_000, Setting(view, "maxTokensPerQuestion").GetProperty("value").GetInt32());

            var days = view.GetProperty("usage").GetProperty("days").EnumerateArray().ToList();
            Assert.Equal(GordonUsage.ReportDays, days.Count);
            Assert.All(days, d => Assert.Equal(0, d.GetProperty("questions").GetInt32()));
        }

        [Theory]
        [InlineData("GET")]
        [InlineData("PUT")]
        public async Task WithoutTheObserveToken_Is401(string method)
        {
            using var app = new GordonTestApp();

            using var response = await app.Client().SendAsync(method == "GET"
                ? Request(HttpMethod.Get, "/api/gordon/settings", null)
                : Request(HttpMethod.Put, "/api/gordon/settings/questionsPerHour", "not-a-token", new { value = 5 }));

            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        }

        [Fact]
        public async Task AChange_GovernsTheNextQuestion_WithNoRestart()
        {
            using var app = new GordonTestApp();
            var client = app.Client();

            var view = await JsonAsync(await client.SendAsync(Request(HttpMethod.Put, "/api/gordon/settings/questionsPerHour", ObserveToken(), new { value = 2 })));
            Assert.Equal(2, Setting(view, "questionsPerHour").GetProperty("value").GetInt32());
            Assert.NotEqual(JsonValueKind.Null, Setting(view, "questionsPerHour").GetProperty("changedAt").ValueKind);

            using (var first = await TurnAsync(client, Question("One"))) Assert.Equal(HttpStatusCode.OK, first.StatusCode);
            using (var second = await TurnAsync(client, Question("Two"))) Assert.Equal(HttpStatusCode.OK, second.StatusCode);
            using var third = await TurnAsync(client, Question("Three"));
            Assert.Equal(HttpStatusCode.TooManyRequests, third.StatusCode);
            Assert.Contains(app.Logs.Lines, line => line.Contains("Gordon setting questionsPerHour changed from 50 to 2"));
        }

        [Fact]
        public async Task TheLongestMessage_FollowsItsSetting()
        {
            using var app = new GordonTestApp();
            var client = app.Client();
            await JsonAsync(await client.SendAsync(Request(HttpMethod.Put, "/api/gordon/settings/maxMessageChars", ObserveToken(), new { value = 100 })));

            using var tooLong = await TurnAsync(client, Question(new string('a', 101)));

            Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
            Assert.Contains("100 characters", await tooLong.Content.ReadAsStringAsync());
        }

        [Theory]
        [InlineData(0)]
        [InlineData(501)]
        [InlineData(2.5)]
        [InlineData("ten")]
        public async Task AValueOutsideTheRange_IsRefused_AndTheOldValueStays(object value)
        {
            using var app = new GordonTestApp();
            var client = app.Client();

            using var refused = await client.SendAsync(Request(HttpMethod.Put, "/api/gordon/settings/questionsPerHour", ObserveToken(), new { value }));

            Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
            Assert.Contains("Must be a whole number from 1 to 500.", await refused.Content.ReadAsStringAsync());
            var view = await JsonAsync(await client.SendAsync(Request(HttpMethod.Get, "/api/gordon/settings", ObserveToken())));
            Assert.Equal(50, Setting(view, "questionsPerHour").GetProperty("value").GetInt32());
        }

        [Fact]
        public async Task AnUnknownSetting_Is404()
        {
            using var app = new GordonTestApp();

            using var response = await app.Client().SendAsync(Request(HttpMethod.Put, "/api/gordon/settings/temperature", ObserveToken(), new { value = 1 }));

            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        }

        [Fact]
        public async Task Reset_PutsTheDefaultBack()
        {
            using var app = new GordonTestApp();
            var client = app.Client();
            await JsonAsync(await client.SendAsync(Request(HttpMethod.Put, "/api/gordon/settings/maxRunsPerQuestion", ObserveToken(), new { value = 7 })));

            var view = await JsonAsync(await client.SendAsync(Request(HttpMethod.Put, "/api/gordon/settings/maxRunsPerQuestion", ObserveToken(), new { reset = true })));

            var runs = Setting(view, "maxRunsPerQuestion");
            Assert.Equal(3, runs.GetProperty("value").GetInt32());
            Assert.Equal(JsonValueKind.Null, runs.GetProperty("changedAt").ValueKind);
        }

        [Fact]
        public void AChange_IsKeptAcrossARestart()
        {
            string path = Path.Combine(Path.GetTempPath(), "montecarlo-tests", $"gordon-settings-{Guid.NewGuid():N}.json");
            GordonSettings Settings() => new(
                new ConfigurationBuilder()
                    .AddInMemoryCollection(new Dictionary<string, string?> { ["GordonSettings:Path"] = path }).Build(),
                new FakeEnvironment(), TimeProvider.System, NullLogger<GordonSettings>.Instance);

            Assert.True(Settings().TryChange(GordonSettings.SpecFor("maxReplyTokens")!, 1_500));

            Assert.Equal(1_500, Settings().MaxReplyTokens);
        }

        private sealed class FakeEnvironment : Microsoft.AspNetCore.Hosting.IWebHostEnvironment
        {
            public string WebRootPath { get; set; } = "";
            public Microsoft.Extensions.FileProviders.IFileProvider WebRootFileProvider { get; set; } = null!;
            public string ApplicationName { get; set; } = "tests";
            public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = null!;
            public string ContentRootPath { get; set; } = Path.GetTempPath();
            public string EnvironmentName { get; set; } = Environments.Development;
        }
    }
}
