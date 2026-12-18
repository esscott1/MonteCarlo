using System.Collections.Concurrent;
using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace MonteCarloSimulation.Web.Tests
{
    // The web app with Gordon wired to a scripted model (never Azure, unless liveModel: then the real model, configured from
    // the Gordon__Endpoint and Gordon__Deployment environment variables, for GordonLiveTests), a visitor of a fixed tier (or,
    // with tier null, the app's own access cookie), temporary switch, settings and usage files, and every log line collected
    public sealed class GordonTestApp : IDisposable
    {
        public const string Passphrase = "observe-test-passphrase";

        public GordonTestApp(Tier? tier = Tier.Plus, bool configured = true, Dictionary<string, string?>? settings = null,
            bool liveModel = false)
        {
            string folder = Path.Combine(Path.GetTempPath(), "montecarlo-tests", $"gordon-{Guid.NewGuid():N}");
            SettingsPath = Path.Combine(folder, "gordon-settings.json");
            Factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            {
                builder.UseSetting("SiteFlags:Path", TempSiteFlags.NewPath());
                builder.UseSetting("GordonSettings:Path", SettingsPath);
                builder.UseSetting("Gordon:UsagePath", Path.Combine(folder, "gordon-usage.json"));
                builder.UseSetting("ChangeRequest:Passphrase", Passphrase);
                builder.ConfigureAppConfiguration((_, config) =>
                {
                    var values = liveModel ? new Dictionary<string, string?>() : new Dictionary<string, string?>
                    {
                        ["Gordon:Endpoint"] = configured ? "https://example.invalid/anthropic" : "",
                        ["Gordon:Deployment"] = configured ? "test-model" : "",
                    };
                    foreach (var (key, value) in settings ?? []) values[key] = value;
                    config.AddInMemoryCollection(values);
                });
                builder.ConfigureServices(services => services.AddLogging(logging => logging.AddProvider(Logs)));
                builder.ConfigureTestServices(services =>
                {
                    if (tier is Tier fixedTier) services.AddSingleton<IEntitlements>(new FixedEntitlements(fixedTier));
                    if (!liveModel) services.AddSingleton<GordonModel>(Model);
                });
            });
        }

        public WebApplicationFactory<Program> Factory { get; }
        public FakeGordonModel Model { get; } = new();
        public LogCollector Logs { get; } = new();
        public string SettingsPath { get; }

        public HttpClient Client() => Factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });

        public T Service<T>() where T : notnull => Factory.Services.GetRequiredService<T>();

        public static string ObserveToken() => ObserveAccessToken.Issue(Passphrase);

        public static Task<HttpResponseMessage> TurnAsync(HttpClient client, JsonArray messages, string? questionId = null,
            string page = "runner", string language = "en", string? cookie = null)
        {
            var request = new HttpRequestMessage(HttpMethod.Post, "/api/gordon/turn")
            {
                Content = JsonContent.Create(new { page, language, questionId, messages }),
            };
            if (cookie is not null) request.Headers.Add("Cookie", cookie);
            return client.SendAsync(request);
        }

        // The stream's events, one per line
        public static async Task<List<JsonElement>> EventsAsync(HttpResponseMessage response) =>
            (await response.Content.ReadAsStringAsync())
                .Split('\n', StringSplitOptions.RemoveEmptyEntries)
                .Select(line => JsonDocument.Parse(line).RootElement.Clone())
                .ToList();

        public static JsonArray Question(string text) => [new JsonObject { ["role"] = "user", ["content"] = text }];

        // The conversation after Gordon asked for tools and the page answered them
        public static JsonArray WithToolResults(JsonArray conversation, params (string Id, string Name)[] tools)
        {
            var copy = (JsonArray)conversation.DeepClone();
            var uses = new JsonArray();
            var results = new JsonArray();
            foreach (var (id, name) in tools)
            {
                uses.Add(new JsonObject { ["type"] = "tool_use", ["id"] = id, ["name"] = name, ["input"] = new JsonObject() });
                results.Add(new JsonObject { ["type"] = "tool_result", ["tool_use_id"] = id, ["content"] = "{\"ok\":true}" });
            }
            copy.Add(new JsonObject { ["role"] = "assistant", ["content"] = uses });
            copy.Add(new JsonObject { ["role"] = "user", ["content"] = results });
            return copy;
        }

        public void Dispose() => Factory.Dispose();
    }

    // A model that plays scripted replies in order (a plain "Hello." once they run out) and records each request
    public sealed class FakeGordonModel() : GordonModel(null!, null!)
    {
        private readonly ConcurrentQueue<Func<IEnumerable<GordonModelEvent>>> _replies = new();
        private readonly List<GordonModelRequest> _requests = [];

        public IReadOnlyList<GordonModelRequest> Requests { get { lock (_requests) return _requests.ToList(); } }

        public void Enqueue(params GordonModelEvent[] events) => _replies.Enqueue(() => events);

        public void EnqueueFailure() => _replies.Enqueue(() => throw new GordonModelException("Scripted failure."));

        public static GordonModelEvent[] Text(string text, int input = 100, int output = 20) =>
            [new GordonTextDelta(text), new GordonModelUsage(input, output, 0), new GordonModelStop("end_turn")];

        public static GordonModelEvent[] Tool(string id, string name, int input = 100, int output = 20) =>
            [new GordonTextDelta("One moment."), new GordonToolUse(id, name, new JsonObject()), new GordonModelUsage(input, output, 0), new GordonModelStop("tool_use")];

        public override async IAsyncEnumerable<GordonModelEvent> StreamAsync(
            GordonModelRequest request, [EnumeratorCancellation] CancellationToken cancellationToken)
        {
            lock (_requests) _requests.Add(request);
            var reply = _replies.TryDequeue(out var next) ? next : () => Text("Hello.");
            foreach (var modelEvent in reply())
            {
                await Task.Yield();
                yield return modelEvent;
            }
        }
    }

    public sealed class LogCollector : ILoggerProvider
    {
        private readonly ConcurrentQueue<string> _lines = new();

        public IReadOnlyList<string> Lines => _lines.ToList();

        public ILogger CreateLogger(string categoryName) => new Collector(_lines);

        public void Dispose() { }

        private sealed class Collector(ConcurrentQueue<string> lines) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
            public bool IsEnabled(LogLevel logLevel) => true;
            public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
                lines.Enqueue(formatter(state, exception) + (exception is null ? "" : " " + exception));
        }
    }
}
