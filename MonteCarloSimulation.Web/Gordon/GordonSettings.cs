using System.Text.Json;

namespace MonteCarloSimulation.Web
{
    // Gordon's limits, set by the owner on the Observe page's Gordon section: how many questions a visitor may ask an
    // hour, the longest message, the most runs per question, the longest reply and the most tokens one question may use.
    // Each is its default from "Gordon:Defaults" until changed; a change is kept in a small JSON file, found like the site
    // flags ("GordonSettings:Path" if set, else /home/data/montecarlo on App Service, else App_Data), re-read at most every
    // few seconds, so it applies from the next question with no restart and survives one.
    public sealed class GordonSettings
    {
        public const string QuestionsPerHourName = "questionsPerHour";
        public const string MaxMessageCharsName = "maxMessageChars";
        public const string MaxRunsPerQuestionName = "maxRunsPerQuestion";
        public const string MaxReplyTokensName = "maxReplyTokens";
        public const string MaxTokensPerQuestionName = "maxTokensPerQuestion";

        // Each setting's name, its key under "Gordon:Defaults", its built-in default and its allowed range, in the order
        // the Observe page lists them
        public static IReadOnlyList<GordonSettingSpec> Specs { get; } =
        [
            new(QuestionsPerHourName, "QuestionsPerHour", 50, 1, 500),
            new(MaxMessageCharsName, "MaxMessageChars", 2_000, 100, 8_000),
            new(MaxRunsPerQuestionName, "MaxRunsPerQuestion", 3, 0, 10),
            new(MaxReplyTokensName, "MaxReplyTokens", 800, 100, 4_000),
            new(MaxTokensPerQuestionName, "MaxTokensPerQuestion", 40_000, 5_000, 200_000),
        ];

        private static readonly TimeSpan RereadAfter = TimeSpan.FromSeconds(5);

        private readonly IConfiguration _config;
        private readonly TimeProvider _clock;
        private readonly ILogger<GordonSettings> _logger;
        private readonly object _gate = new();
        private Dictionary<string, SavedSetting> _saved = new();
        private DateTimeOffset _readAt = DateTimeOffset.MinValue;

        public GordonSettings(IConfiguration config, IWebHostEnvironment environment, TimeProvider clock, ILogger<GordonSettings> logger)
        {
            _config = config;
            _clock = clock;
            _logger = logger;
            FilePath = config["GordonSettings:Path"]
                ?? (Environment.GetEnvironmentVariable("WEBSITE_SITE_NAME") is not null
                    ? "/home/data/montecarlo/gordon-settings.json"
                    : Path.Combine(environment.ContentRootPath, "App_Data", "gordon-settings.json"));
        }

        public string FilePath { get; }

        public int QuestionsPerHour => Get(QuestionsPerHourName);
        public int MaxMessageChars => Get(MaxMessageCharsName);
        public int MaxRunsPerQuestion => Get(MaxRunsPerQuestionName);
        public int MaxReplyTokens => Get(MaxReplyTokensName);
        public int MaxTokensPerQuestion => Get(MaxTokensPerQuestionName);

        public static GordonSettingSpec? SpecFor(string name) =>
            Specs.FirstOrDefault(s => string.Equals(s.Name, name, StringComparison.OrdinalIgnoreCase));

        // A setting's default: configuration's, if it's a whole number within the range, else the built-in one
        public int DefaultOf(GordonSettingSpec spec) =>
            int.TryParse(_config[$"Gordon:Defaults:{spec.ConfigKey}"], out int configured) && spec.Allows(configured)
                ? configured
                : spec.BuiltInDefault;

        public int Get(string name)
        {
            var spec = SpecFor(name) ?? throw new ArgumentException($"No Gordon setting {name}.", nameof(name));
            return Saved().TryGetValue(spec.Name, out var saved) && spec.Allows(saved.Value) ? saved.Value : DefaultOf(spec);
        }

        // Every setting as Observe shows it
        public IReadOnlyList<GordonSettingView> List()
        {
            var saved = Saved();
            return Specs.Select(spec =>
            {
                bool has = saved.TryGetValue(spec.Name, out var value) && spec.Allows(value.Value);
                return new GordonSettingView(spec.Name, has ? value!.Value : DefaultOf(spec), DefaultOf(spec), spec.Min, spec.Max,
                    has ? value!.ChangedAt : null);
            }).ToList();
        }

        // Saves a new value; false (nothing saved) when it isn't within the setting's range
        public bool TryChange(GordonSettingSpec spec, int value)
        {
            if (!spec.Allows(value)) return false;
            Write(saved => saved[spec.Name] = new SavedSetting(value, _clock.GetUtcNow()));
            return true;
        }

        // Back to the default: the saved value is removed
        public void Reset(GordonSettingSpec spec) => Write(saved => saved.Remove(spec.Name));

        private void Write(Action<Dictionary<string, SavedSetting>> change)
        {
            lock (_gate)
            {
                var saved = new Dictionary<string, SavedSetting>(ReadFile());
                change(saved);
                Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
                // Written whole to a temporary file and moved into place, so a reader never sees half a file
                string temporary = FilePath + ".tmp";
                File.WriteAllText(temporary, JsonSerializer.Serialize(saved, JsonOptions));
                File.Move(temporary, FilePath, overwrite: true);
                _saved = saved;
                _readAt = _clock.GetUtcNow();
            }
        }

        private Dictionary<string, SavedSetting> Saved()
        {
            lock (_gate)
            {
                if (_clock.GetUtcNow() - _readAt >= RereadAfter)
                {
                    _saved = ReadFile();
                    _readAt = _clock.GetUtcNow();
                }
                return _saved;
            }
        }

        private Dictionary<string, SavedSetting> ReadFile()
        {
            try
            {
                return File.Exists(FilePath)
                    ? JsonSerializer.Deserialize<Dictionary<string, SavedSetting>>(File.ReadAllText(FilePath), JsonOptions) ?? new()
                    : new();
            }
            catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException)
            {
                _logger.LogError(e, "Couldn't read Gordon's settings at {Path}; using the defaults.", FilePath);
                return new();
            }
        }

        private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web) { WriteIndented = true };

        private sealed record SavedSetting(int Value, DateTimeOffset ChangedAt);
    }

    public sealed record GordonSettingSpec(string Name, string ConfigKey, int BuiltInDefault, int Min, int Max)
    {
        public bool Allows(int value) => value >= Min && value <= Max;
    }

    public sealed record GordonSettingView(string Name, int Value, int Default, int Min, int Max, DateTimeOffset? ChangedAt);
}
