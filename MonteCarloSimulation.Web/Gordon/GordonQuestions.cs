using System.Collections.Concurrent;
using System.Security.Cryptography;

namespace MonteCarloSimulation.Web
{
    // The questions Gordon is answering. A question is one visitor message; answering it can take several model calls
    // (each tool's result goes back to the model), so it carries a budget: model calls, runs and tokens. Kept in memory
    // for ten minutes after its last call, like RequestQuota's counts (the site runs one instance).
    public sealed class GordonQuestions(TimeProvider clock)
    {
        public const int MaxModelCalls = 8;
        public static readonly TimeSpan IdleLifetime = TimeSpan.FromMinutes(10);
        private const int SweepEvery = 200;

        private readonly ConcurrentDictionary<string, GordonQuestion> _open = new();
        private int _opened;

        // Who's asking, for the hourly limit and to tie a question to its tool results: the caller's address, and the
        // paid-access token's tier and expiry when there is one (the signature isn't part of it), so two Plus visitors
        // behind one address don't share a limit, and a new code alone doesn't reset it
        public static string VisitorKey(HttpContext context)
        {
            string address = context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
            string? token = context.Request.Cookies[TierAccessToken.CookieName];
            int lastDot = token?.LastIndexOf('.') ?? -1;
            return lastDot > 0 ? $"{address}|{token![..lastDot]}" : address;
        }

        public GordonQuestion Open(string visitorKey, DateTimeOffset quotaTakenAt, int runs, int tokens)
        {
            if (Interlocked.Increment(ref _opened) % SweepEvery == 0) Sweep();
            var question = new GordonQuestion(
                Convert.ToHexString(RandomNumberGenerator.GetBytes(12)).ToLowerInvariant(),
                visitorKey, quotaTakenAt, MaxModelCalls, runs, tokens, clock.GetUtcNow() + IdleLifetime);
            _open[question.Id] = question;
            return question;
        }

        // An open question of this visitor's, or null (unknown, expired or someone else's)
        public GordonQuestion? Find(string id, string visitorKey)
        {
            if (!_open.TryGetValue(id, out var question)) return null;
            if (question.ExpiresAt <= clock.GetUtcNow())
            {
                _open.TryRemove(id, out _);
                return null;
            }
            return question.VisitorKey == visitorKey ? question : null;
        }

        public void Touch(GordonQuestion question) => question.ExpiresAt = clock.GetUtcNow() + IdleLifetime;

        public void Close(GordonQuestion question) => _open.TryRemove(question.Id, out _);

        private void Sweep()
        {
            var now = clock.GetUtcNow();
            foreach (var (id, question) in _open)
                if (question.ExpiresAt <= now) _open.TryRemove(id, out _);
        }
    }

    public sealed class GordonQuestion(
        string id, string visitorKey, DateTimeOffset quotaTakenAt, int modelCalls, int runs, int tokens, DateTimeOffset expiresAt)
    {
        private readonly object _gate = new();

        public string Id { get; } = id;
        public string VisitorKey { get; } = visitorKey;
        public DateTimeOffset QuotaTakenAt { get; } = quotaTakenAt;
        public int ModelCallsLeft { get; private set; } = modelCalls;
        public int RunsLeft { get; private set; } = runs;
        public int TokensLeft { get; private set; } = tokens;
        public DateTimeOffset ExpiresAt { get; set; } = expiresAt;

        public bool TrySpendModelCall()
        {
            lock (_gate)
            {
                if (ModelCallsLeft <= 0) return false;
                ModelCallsLeft--;
                return true;
            }
        }

        public bool TrySpendRun()
        {
            lock (_gate)
            {
                if (RunsLeft <= 0) return false;
                RunsLeft--;
                return true;
            }
        }

        public void SpendTokens(int tokens)
        {
            lock (_gate) TokensLeft = Math.Max(0, TokensLeft - tokens);
        }

        private HashSet<string> _awaited = [];

        // Gordon asked the page for these tools; the next turn must answer exactly them
        public void AwaitTools(IEnumerable<string> toolIds)
        {
            lock (_gate) _awaited = [.. toolIds];
        }

        // True when the results answer exactly the tools Gordon is waiting on, which are then no longer awaited, so a
        // continuation is accepted once
        public bool TryAnswerTools(IReadOnlySet<string> toolIds)
        {
            lock (_gate)
            {
                if (_awaited.Count == 0 || !_awaited.SetEquals(toolIds)) return false;
                _awaited = [];
                return true;
            }
        }
    }
}
