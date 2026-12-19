using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Channels;
using Microsoft.AspNetCore.Http.Features;
using MonteCarloSimulation.Optimizer;

namespace MonteCarloSimulation.Web
{
    // The Optimal page's results, streamed as they're computed: newline-delimited JSON, one event per line, flushed as
    // each is written. A run is `start`, then `progress` after each step (SpendingOptimizer.TotalSteps), then `result` (the recommendation and
    // every claiming age) and `done` - or `error` if the computation fails after the stream has started. If the client
    // disconnects, the request's token stops the optimizer. For a visitor without the full Optimizer, `teaser` (the
    // recommended monthly spend as a $500 range) replaces `result`.
    public sealed class OptimalStream(OptimizationInputs inputs, JsonSerializerOptions jsonOptions, bool teaser = false) : IResult
    {
        public const string ContentType = "application/x-ndjson";

        private static readonly byte[] NewLine = "\n"u8.ToArray();

        public async Task ExecuteAsync(HttpContext context)
        {
            var logger = context.RequestServices.GetRequiredService<ILogger<OptimalStream>>();
            var cancellationToken = context.RequestAborted;
            var response = context.Response;
            response.ContentType = ContentType;
            response.Headers.CacheControl = "no-cache";
            context.Features.Get<IHttpResponseBodyFeature>()?.DisableBuffering();

            // The optimizer reports from worker threads; this request writes the events in the order they arrive
            var events = Channel.CreateUnbounded<OptimalStreamEvent>(new UnboundedChannelOptions { SingleReader = true });
            var listener = new OptimizationListener
            {
                StepDone = (completed, total) => events.Writer.TryWrite(new OptimalProgressEvent(completed, total))
            };
            // A dedicated thread, not a thread-pool one: the pool must stay free to write the stream and serve requests
            _ = Task.Factory.StartNew(() =>
            {
                try
                {
                    var result = SpendingOptimizer.Optimize(inputs, listener, cancellationToken);
                    events.Writer.TryWrite(teaser
                        ? OptimalTeaserEvent.For(result.Optimum)
                        : new OptimalResultEvent(result.Optimum) { Mix = result.Mix });
                    events.Writer.TryWrite(new OptimalDoneEvent());
                    events.Writer.TryComplete();
                }
                catch (Exception e)
                {
                    events.Writer.TryComplete(e);
                }
            }, CancellationToken.None, TaskCreationOptions.LongRunning, TaskScheduler.Default);

            try
            {
                await WriteAsync(response, new OptimalStartEvent(
                    inputs.Paths,
                    SpendingOptimizer.TotalSteps(inputs),
                    SpendingOptimizer.BenefitByAge(inputs.SocialSecurity)), cancellationToken);

                await foreach (var optimalEvent in events.Reader.ReadAllAsync(cancellationToken))
                    await WriteAsync(response, optimalEvent, cancellationToken);
            }
            catch (Exception) when (cancellationToken.IsCancellationRequested)
            {
                logger.LogInformation("Optimal run stopped: the client disconnected.");
            }
            catch (Exception e)
            {
                logger.LogError(e, "Optimal run failed.");
                await WriteAsync(response, new OptimalErrorEvent("The calculation failed. Please try again."), CancellationToken.None);
            }
        }

        private async Task WriteAsync(HttpResponse response, OptimalStreamEvent optimalEvent, CancellationToken cancellationToken)
        {
            // The runtime type, so each event's own fields are written
            byte[] line = JsonSerializer.SerializeToUtf8Bytes(optimalEvent, optimalEvent.GetType(), jsonOptions);
            await response.Body.WriteAsync(line, cancellationToken);
            await response.Body.WriteAsync(NewLine, cancellationToken);
            await response.Body.FlushAsync(cancellationToken);
        }
    }

    public abstract record OptimalStreamEvent(string Type);

    // What the page needs before any results: how many steps will report progress (SpendingOptimizer.TotalSteps), and
    // the benefit at each age.
    public sealed record OptimalStartEvent(int Paths, int TotalSteps, IReadOnlyList<BenefitAtAge> BenefitByAge)
        : OptimalStreamEvent("start");

    public sealed record OptimalProgressEvent(int Completed, int Total) : OptimalStreamEvent("progress");

    // Mix: what choosing the mix decided, only when the request asked for it (written only then, so a result without it is
    // byte for byte what it was before the box existed)
    public sealed record OptimalResultEvent(SpendOptimum Optimum) : OptimalStreamEvent("result")
    {
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public MixDecision? Mix { get; init; }
    }

    // The Free Optimizer's answer: the recommended (82.5%) spend per month, as the $500 range it falls in - the plan
    // without an annuity purchase, which a Free visitor can act on - and, when buying an annuity would add $100 a month or
    // more, that gain rounded down to $100 (AnnuityGainMonthly; null otherwise). Nothing else about the purchase.
    public sealed record OptimalTeaserEvent(double MonthlyLow, double MonthlyHigh, double? AnnuityGainMonthly = null)
        : OptimalStreamEvent("teaser")
    {
        public const double Step = 500;
        public const double GainStep = 100;

        public static OptimalTeaserEvent For(double annualSpend)
        {
            double low = Math.Floor(annualSpend / 12 / Step) * Step;
            return new OptimalTeaserEvent(low, low + Step);
        }

        public static OptimalTeaserEvent For(SpendOptimum optimum)
        {
            var purchase = optimum.Purchase;
            var range = For(purchase?.SpendWithout ?? optimum.Recommended.SpendAtMidpoint);
            if (purchase is not { Amount: > 0 }) return range;
            double gain = Math.Floor((purchase.SpendWith - purchase.SpendWithout) / 12 / GainStep) * GainStep;
            return range with { AnnuityGainMonthly = gain >= GainStep ? gain : null };
        }
    }

    public sealed record OptimalDoneEvent() : OptimalStreamEvent("done");

    public sealed record OptimalErrorEvent(string Message) : OptimalStreamEvent("error");
}
