using System.Text.Json;

namespace MonteCarloSimulation.Web
{
    // Gordon's use per day, for the Observe page: questions asked and the tokens the model used. No message content and
    // no visitor ids. Kept like the visit counts: a small JSON file ("Gordon:UsagePath" if set, else /home/data/montecarlo
    // on App Service, else App_Data), re-read before each write so another instance's counts aren't lost, days being local
    // days in "Visits:TimeZone".
    public sealed class GordonUsage
    {
        public const int ReportDays = 30;

        private readonly TimeProvider _clock;
        private readonly ILogger<GordonUsage> _logger;
        private readonly object _gate = new();

        public GordonUsage(IConfiguration config, IWebHostEnvironment environment, TimeProvider clock, ILogger<GordonUsage> logger)
        {
            _clock = clock;
            _logger = logger;
            TimeZone = TimeZoneInfo.FindSystemTimeZoneById(config["Visits:TimeZone"] ?? VisitCounter.DefaultTimeZone);
            FilePath = config["Gordon:UsagePath"]
                ?? (Environment.GetEnvironmentVariable("WEBSITE_SITE_NAME") is not null
                    ? "/home/data/montecarlo/gordon-usage.json"
                    : Path.Combine(environment.ContentRootPath, "App_Data", "gordon-usage.json"));
        }

        public string FilePath { get; }

        public TimeZoneInfo TimeZone { get; }

        public DateOnly Today => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(_clock.GetUtcNow(), TimeZone).DateTime);

        public void AddQuestion() => Add(day => day with { Questions = day.Questions + 1 });

        // A question the model never answered is taken off again, as its quota slot is given back
        public void RemoveQuestion() => Add(day => day with { Questions = Math.Max(0, day.Questions - 1) });

        public void AddTokens(int inputTokens, int outputTokens, int cacheReadTokens) => Add(day => day with
        {
            InputTokens = day.InputTokens + inputTokens,
            OutputTokens = day.OutputTokens + outputTokens,
            CacheReadTokens = day.CacheReadTokens + cacheReadTokens,
        });

        // Today and the 29 days before it, oldest first, days without use as zeros
        public GordonUsageView View()
        {
            Dictionary<DateOnly, GordonUsageCounts> counts;
            lock (_gate) counts = ReadFile() ?? new();
            var today = Today;
            var days = new List<GordonUsageDay>(ReportDays);
            for (int back = ReportDays - 1; back >= 0; back--)
            {
                var date = today.AddDays(-back);
                days.Add(GordonUsageDay.From(date, counts.GetValueOrDefault(date) ?? GordonUsageCounts.Zero));
            }
            return new GordonUsageView(days[^1], days);
        }

        private void Add(Func<GordonUsageCounts, GordonUsageCounts> change)
        {
            try
            {
                lock (_gate)
                {
                    // If the file can't be read, this use goes uncounted rather than replacing the history with one day
                    if (ReadFile() is not { } counts) return;
                    var today = Today;
                    counts[today] = change(counts.GetValueOrDefault(today) ?? GordonUsageCounts.Zero);
                    Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
                    string temporary = FilePath + ".tmp";
                    File.WriteAllText(temporary, JsonSerializer.Serialize(counts, JsonOptions));
                    File.Move(temporary, FilePath, overwrite: true);
                }
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                // Counting is for the owner's view only: a failure never stops a conversation
                _logger.LogError(e, "Couldn't save Gordon's usage at {Path}.", FilePath);
            }
        }

        private Dictionary<DateOnly, GordonUsageCounts>? ReadFile()
        {
            try
            {
                return File.Exists(FilePath)
                    ? JsonSerializer.Deserialize<Dictionary<DateOnly, GordonUsageCounts>>(File.ReadAllText(FilePath), JsonOptions) ?? new()
                    : new();
            }
            catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException)
            {
                _logger.LogError(e, "Couldn't read Gordon's usage at {Path}.", FilePath);
                return null;
            }
        }

        private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    }

    public sealed record GordonUsageCounts(int Questions, long InputTokens, long OutputTokens, long CacheReadTokens)
    {
        public static GordonUsageCounts Zero { get; } = new(0, 0, 0, 0);
    }

    public sealed record GordonUsageDay(DateOnly Date, int Questions, long InputTokens, long OutputTokens, long CacheReadTokens)
    {
        public static GordonUsageDay From(DateOnly date, GordonUsageCounts c) =>
            new(date, c.Questions, c.InputTokens, c.OutputTokens, c.CacheReadTokens);
    }

    public sealed record GordonUsageView(GordonUsageDay Today, IReadOnlyList<GordonUsageDay> Days);
}
