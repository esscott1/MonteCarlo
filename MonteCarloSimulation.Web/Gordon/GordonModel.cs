using System.Net.Http.Headers;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace MonteCarloSimulation.Web
{
    // Where Gordon's model is: the Foundry account's Anthropic endpoint and the deployment's name ("Gordon:Endpoint",
    // "Gordon:Deployment"; App Service settings Gordon__Endpoint and Gordon__Deployment, printed by infra/foundry's
    // next_step). Neither is a secret: the app signs in with its managed identity (FoundryTokenHandler).
    public sealed class GordonModelOptions(IConfiguration config)
    {
        public string Endpoint => (config["Gordon:Endpoint"] ?? "").TrimEnd('/');
        public string Deployment => config["Gordon:Deployment"] ?? "";
        public bool IsConfigured => Endpoint.Length > 0 && Deployment.Length > 0;
    }

    // One call to the model: the system prompt (cached), this call's context (the page and language), the tools offered,
    // the conversation so far in the Messages API's shape, and the longest reply allowed
    public sealed record GordonModelRequest(string SystemPrompt, string Context, JsonArray Tools, JsonArray Messages, int MaxTokens);

    // What a call streams back
    public abstract record GordonModelEvent;
    public sealed record GordonTextDelta(string Text) : GordonModelEvent;
    public sealed record GordonToolUse(string Id, string Name, JsonNode Input) : GordonModelEvent;
    public sealed record GordonModelUsage(int InputTokens, int OutputTokens, int CacheReadTokens) : GordonModelEvent;
    // "end_turn", "tool_use", "max_tokens", ...
    public sealed record GordonModelStop(string Reason) : GordonModelEvent;

    public sealed class GordonModelException(string message, Exception? inner = null) : Exception(message, inner);

    // Claude on Microsoft Foundry, through the Messages API's streaming endpoint. One virtual method, so tests stand in
    // a scripted model; the real one never runs in CI. The HttpClient (HttpClientName) carries FoundryTokenHandler.
    public class GordonModel(IHttpClientFactory clients, GordonModelOptions options)
    {
        public const string HttpClientName = "gordon-model";
        public const string AnthropicVersion = "2023-06-01";
        public static readonly TimeSpan Timeout = TimeSpan.FromSeconds(60);

        public virtual async IAsyncEnumerable<GordonModelEvent> StreamAsync(
            GordonModelRequest request, [EnumeratorCancellation] CancellationToken cancellationToken)
        {
            var body = new JsonObject
            {
                ["model"] = options.Deployment,
                ["max_tokens"] = request.MaxTokens,
                ["stream"] = true,
                ["system"] = new JsonArray
                {
                    new JsonObject
                    {
                        ["type"] = "text",
                        ["text"] = request.SystemPrompt,
                        ["cache_control"] = new JsonObject { ["type"] = "ephemeral" },
                    },
                    new JsonObject { ["type"] = "text", ["text"] = request.Context },
                },
                ["tools"] = request.Tools.DeepClone(),
                ["messages"] = request.Messages.DeepClone(),
            };

            using var message = new HttpRequestMessage(HttpMethod.Post, $"{options.Endpoint}/v1/messages")
            {
                Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json"),
            };
            message.Headers.Add("anthropic-version", AnthropicVersion);
            message.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));

            var client = clients.CreateClient(HttpClientName);
            HttpResponseMessage response;
            try
            {
                response = await client.SendAsync(message, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException && !cancellationToken.IsCancellationRequested)
            {
                throw new GordonModelException("The model couldn't be reached.", e);
            }

            using (response)
            {
                if (!response.IsSuccessStatusCode)
                {
                    // The error body says what the model refused (for the server's log only; visitors see a plain message)
                    string detail = await response.Content.ReadAsStringAsync(cancellationToken);
                    if (detail.Length > 500) detail = detail[..500];
                    throw new GordonModelException($"The model answered {(int)response.StatusCode}: {detail}");
                }

                await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
                await foreach (var modelEvent in ReadEventsAsync(stream, cancellationToken))
                    yield return modelEvent;
            }
        }

        // The Messages API's server-sent events, as Gordon's model events: text as it comes, each tool call once its input
        // is complete, the usage and the stop reason at the end
        public static async IAsyncEnumerable<GordonModelEvent> ReadEventsAsync(
            Stream stream, [EnumeratorCancellation] CancellationToken cancellationToken)
        {
            using var reader = new StreamReader(stream, Encoding.UTF8);
            var tools = new Dictionary<int, (string Id, string Name, StringBuilder Json)>();
            int inputTokens = 0, outputTokens = 0, cacheReadTokens = 0;
            string stop = "end_turn";

            while (await reader.ReadLineAsync(cancellationToken) is { } line)
            {
                if (!line.StartsWith("data:", StringComparison.Ordinal)) continue;
                using var json = JsonDocument.Parse(line.AsMemory(5));
                var data = json.RootElement;
                switch (data.GetProperty("type").GetString())
                {
                    case "message_start":
                        if (data.GetProperty("message").TryGetProperty("usage", out var startUsage))
                        {
                            inputTokens = Int(startUsage, "input_tokens") + Int(startUsage, "cache_creation_input_tokens");
                            cacheReadTokens = Int(startUsage, "cache_read_input_tokens");
                            outputTokens = Int(startUsage, "output_tokens");
                        }
                        break;
                    case "content_block_start":
                        var block = data.GetProperty("content_block");
                        if (block.GetProperty("type").GetString() == "tool_use")
                            tools[data.GetProperty("index").GetInt32()] =
                                (block.GetProperty("id").GetString()!, block.GetProperty("name").GetString()!, new StringBuilder());
                        break;
                    case "content_block_delta":
                        var delta = data.GetProperty("delta");
                        switch (delta.GetProperty("type").GetString())
                        {
                            case "text_delta":
                                yield return new GordonTextDelta(delta.GetProperty("text").GetString() ?? "");
                                break;
                            case "input_json_delta" when tools.TryGetValue(data.GetProperty("index").GetInt32(), out var partial):
                                partial.Json.Append(delta.GetProperty("partial_json").GetString());
                                break;
                        }
                        break;
                    case "content_block_stop":
                        if (tools.Remove(data.GetProperty("index").GetInt32(), out var tool))
                        {
                            string input = tool.Json.Length > 0 ? tool.Json.ToString() : "{}";
                            yield return new GordonToolUse(tool.Id, tool.Name, JsonNode.Parse(input) ?? new JsonObject());
                        }
                        break;
                    case "message_delta":
                        if (data.GetProperty("delta").TryGetProperty("stop_reason", out var reason) && reason.ValueKind == JsonValueKind.String)
                            stop = reason.GetString()!;
                        if (data.TryGetProperty("usage", out var deltaUsage))
                            outputTokens = Math.Max(outputTokens, Int(deltaUsage, "output_tokens"));
                        break;
                    case "error":
                        throw new GordonModelException("The model reported an error mid-reply.");
                }
            }

            yield return new GordonModelUsage(inputTokens, outputTokens, cacheReadTokens);
            yield return new GordonModelStop(stop);
        }

        private static int Int(JsonElement element, string name) =>
            element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number ? value.GetInt32() : 0;
    }
}
