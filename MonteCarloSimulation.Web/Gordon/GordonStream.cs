using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http.Features;

namespace MonteCarloSimulation.Web
{
    // POST /api/gordon/turn's answer: newline-delimited JSON, one flushed line per event, like the Optimizer's stream.
    // `question` opens a new question, `text` carries Gordon's words as they come, `tool` asks the page to run a tool (or,
    // with a result, tells it the server already answered one), `usage` is the call's tokens, `done` says why the turn
    // ended, and `error` that the model failed.
    public sealed class GordonStreamWriter(HttpResponse response, JsonSerializerOptions jsonOptions)
    {
        public const string ContentType = "application/x-ndjson";
        private static readonly byte[] NewLine = "\n"u8.ToArray();

        public bool Started { get; private set; }

        public void Start()
        {
            response.ContentType = ContentType;
            response.Headers.CacheControl = "no-cache";
            response.HttpContext.Features.Get<IHttpResponseBodyFeature>()?.DisableBuffering();
            Started = true;
        }

        public async Task WriteAsync(GordonStreamEvent streamEvent, CancellationToken cancellationToken)
        {
            if (!Started) Start();
            byte[] line = JsonSerializer.SerializeToUtf8Bytes(streamEvent, streamEvent.GetType(), jsonOptions);
            await response.Body.WriteAsync(line, cancellationToken);
            await response.Body.WriteAsync(NewLine, cancellationToken);
            await response.Body.FlushAsync(cancellationToken);
        }
    }

    public abstract record GordonStreamEvent(string Type);

    // A new question's id (sent back with its tool results) and how many questions are left this hour
    public sealed record GordonQuestionEvent(string Id, int Remaining) : GordonStreamEvent("question");

    public sealed record GordonTextEvent(string Delta) : GordonStreamEvent("text");

    // A tool call for the page. Result is set when the server answered it itself (a run past the question's limit): the
    // page sends that result back without running anything.
    public sealed record GordonToolEvent(string Id, string Name, JsonNode Input, JsonNode? Result = null) : GordonStreamEvent("tool");

    public sealed record GordonUsageEvent(int InputTokens, int OutputTokens, int CacheReadTokens) : GordonStreamEvent("usage");

    // end: the reply is complete; tool: waiting for the page's tool results; limit: the question's model calls or tokens
    // ran out
    public sealed record GordonDoneEvent(string Stop) : GordonStreamEvent("done")
    {
        public const string End = "end";
        public const string Tool = "tool";
        public const string Limit = "limit";
    }

    public sealed record GordonErrorEvent(string Message, string Fallback = "script") : GordonStreamEvent("error");
}
