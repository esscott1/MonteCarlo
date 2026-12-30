using System.Collections.Concurrent;
using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer
{
    // The reverse of Optimize: the fewest whole years of further work, counted from the plan start, at which a monthly spend
    // lasts in the target share of markets. No simulation of its own: a number of years counts only when a whole Optimize
    // run (annuity purchases and claiming age included) with the job ending then, aimed at the target, allows the spend, so
    // the answer never disagrees with the Scenario runner's Optimize.
    //
    // Running Optimize for every number of years is too slow, and more work doesn't always allow more (working rules out
    // claiming Social Security early), so the years can't be bisected. Instead a quick pass/fail screen at the asked spend
    // skips the years that can't work, and Optimize runs on the year the screen finds and on the year before it
    // (specs/025-stop-work-solver/research.md, R2 and R3). Years further below the answer are ruled out by the screen alone.
    public static class StopWorkSolver
    {
        // The midpoint of the app's 80-85% range: what the Scenario runner's Optimize aims at
        public const double DefaultTarget = 82.5;
        public const double MinTarget = 50;
        public const double MaxTarget = 99;

        // What every answer leaves out, as codes its reader words
        public static IReadOnlyList<string> NotModeled { get; } = ["401k", "stateTax", "preMedicareHealthcare"];

        public static StopWorkAnswer Solve(StopWorkQuestion question, CancellationToken cancellationToken = default)
        {
            if (!(question.MonthlySpend > 0) || double.IsInfinity(question.MonthlySpend))
                throw new ArgumentOutOfRangeException(nameof(question), "The monthly spend must be greater than 0.");
            return SpendingOptimizer.Cancellable(cancellationToken,
                () => new Search(question.Inputs, question.SurvivalTarget, question.MonthlySpend, cancellationToken).Solve());
        }

        // The spend at the target for `workYears` more years of work and for one year more: two Optimize runs
        public static OneMoreYearAnswer CompareOneMoreYear(
            OptimizationInputs inputs, int workYears, double survivalTarget = DefaultTarget, CancellationToken cancellationToken = default)
        {
            int horizon = inputs.Template.Years;
            if (workYears < 0 || workYears > horizon)
                throw new ArgumentOutOfRangeException(nameof(workYears), "Work years must be from 0 to the plan's horizon.");
            var household = new Household(inputs, survivalTarget, cancellationToken);
            if (!household.HasJob) return new OneMoreYearAnswer(OneMoreYearOutcome.NoJob, survivalTarget, workYears);

            double spend = household.AllowedMonthly(workYears);
            return workYears == horizon
                ? new OneMoreYearAnswer(OneMoreYearOutcome.NoLongerFits, survivalTarget, workYears, spend)
                : new OneMoreYearAnswer(OneMoreYearOutcome.Compared, survivalTarget, workYears, spend, household.AllowedMonthly(workYears + 1));
        }

        // An annual spend as whole dollars a month, rounded as the Scenario runner's page rounds it (Math.round)
        internal static double Monthly(double annual) => Math.Floor(annual / 12 + 0.5);

        // The household with each number of years of work, and its Optimize runs (each made once)
        private class Household
        {
            private readonly Dictionary<int, SpendingOptimizer.WholePlan> _runs = [];

            public Household(OptimizationInputs inputs, double survivalTarget, CancellationToken cancellationToken)
            {
                if (inputs.OptimizeMix) throw new ArgumentException("The solver works at the household's own mix.", nameof(inputs));
                if (!(survivalTarget >= MinTarget && survivalTarget <= MaxTarget))
                    throw new ArgumentOutOfRangeException(nameof(survivalTarget), "The survival target must be from 50 to 99.");
                Inputs = inputs;
                Target = survivalTarget;
                Cancellation = cancellationToken;
            }

            protected OptimizationInputs Inputs { get; }
            protected double Target { get; }
            protected CancellationToken Cancellation { get; }

            public bool HasJob => Inputs.Template.Employment is { MonthlyGross: > 0 };

            protected DateOnly LastDayWorked(int workYears) => Inputs.Template.RetirementDate.AddYears(workYears).AddDays(-1);

            // The number of years whose plan this one's is: 0 while the job wouldn't have started by the last day worked,
            // since then there's no job in the plan
            protected int Same(int workYears) =>
                HasJob && workYears > 0 && Inputs.Template.Employment!.Start <= LastDayWorked(workYears) ? workYears : 0;

            // The household's plan with only the job's end changed
            protected SimulationParameters TemplateFor(int workYears)
            {
                var template = ParametersCopy.Of(Inputs.Template);
                template.Employment = Same(workYears) == 0 ? null : Inputs.Template.Employment! with { End = LastDayWorked(workYears) };
                return template;
            }

            protected bool IsKnown(int workYears) => _runs.ContainsKey(Same(workYears));

            protected SpendingOptimizer.WholePlan Run(int workYears)
            {
                int same = Same(workYears);
                if (_runs.TryGetValue(same, out var run)) return run;
                return _runs[same] = SpendingOptimizer.OptimizePlan(new OptimizationInputs
                {
                    Template = TemplateFor(same),
                    SocialSecurity = Inputs.SocialSecurity,
                    Paths = Inputs.Paths,
                    Purchase = Inputs.Purchase,
                    AimAt = Target / 100
                }, Cancellation);
            }

            // The monthly spend Optimize allows at the target
            public double AllowedMonthly(int workYears) => Monthly(Run(workYears).Optimum.Recommended.SpendAtMidpoint);
        }

        private sealed class Search : Household
        {
            // One purchase of a screen plan: on the plan start, or after the money-arriving row Arrival
            private sealed record Buy(double Amount, bool Cola, AnnuityFunding Funding, int? Arrival);

            // An annuity plan to screen: which of the household's planned annuities it keeps, and what it buys
            private sealed record ScreenPlan(int[] Kept, Buy[] Buys)
            {
                public string Key => $"{KeptKey(Kept)}|{string.Join(';', Buys.AsEnumerable())}";
            }

            private readonly double _spend;
            // The least annual spend whose monthly figure, as rounded, is the spend asked
            private readonly double _screenSpend;
            private readonly int _needed;
            private readonly double[][] _paths;
            private readonly IReadOnlyList<(WithdrawalStrategy Order, RothConversionTarget Target)> _pairs;

            private readonly List<ScreenPlan> _plans = [];
            private readonly HashSet<string> _planKeys = [];
            private readonly Dictionary<string, IReadOnlyList<ArrivalOpportunity>> _opportunities = [];
            private readonly Dictionary<(int WorkYears, int Plan), bool> _screened = [];
            // What passed last, tried first next time (it changes only how fast a screen answers)
            private int _lastPlan;
            private (int Age, int Pair) _last = (SocialSecurityCurve.FullRetirementAge, 0);

            public Search(OptimizationInputs inputs, double survivalTarget, double monthlySpend, CancellationToken cancellationToken)
                : base(inputs, survivalTarget, cancellationToken)
            {
                _spend = monthlySpend;
                _screenSpend = (Math.Ceiling(monthlySpend) - 0.5) * 12;
                _needed = (int)Math.Ceiling(survivalTarget / 100 * inputs.Paths - 1e-9);
                // The markets, like the purchases below, don't depend on the job: taken without it, since its entered end date
                // can be anything
                _paths = PathSimulator.SeededPaths(TemplateFor(0), inputs.Paths);
                _pairs = AutomaticStrategy.Candidates(inputs.Template);

                int[] all = Enumerable.Range(0, inputs.Template.Annuities.Count).ToArray();
                AddLargestPurchases(all);
                AddLargestPurchases([]);
            }

            public StopWorkAnswer Solve()
            {
                // Without a job only stopping now can be judged
                int most = HasJob ? Inputs.Template.Years : 0;
                if (FewestYears(most) is { } years) return Answer(years);
                if (!HasJob) return Unanswered(StopWorkOutcome.NoJob);
                return Unanswered(StopWorkOutcome.NotReachable) with { Best = BestSurvival(most) };
            }

            // The fewest years, from 0 to `most`, whose Optimize run allows the spend, or null. Each pass runs at most one
            // new number of years, so it ends.
            private int? FewestYears(int most)
            {
                while (true)
                {
                    int found = -1;
                    for (int n = 0; n <= most && found < 0; n++)
                        if (IsKnown(n) ? Allows(n) : Screen(n)) found = n;

                    if (found < 0)
                    {
                        // Nothing passes: the plan Optimize finds for the longest work may still show the screen a new one
                        if (IsKnown(most)) return null;
                        RunAndLearn(most);
                    }
                    else if (!IsKnown(found)) RunAndLearn(found);
                    else if (found > 0 && !IsKnown(found - 1)) RunAndLearn(found - 1);
                    else return found;
                }
            }

            private bool Allows(int workYears) => AllowedMonthly(workYears) >= _spend;

            // Runs Optimize and adds the annuity plan it chose, and that plan without its later purchases, to the screen's
            private void RunAndLearn(int workYears)
            {
                var optimum = Run(workYears).Optimum;
                var replaced = optimum.ReplacedPurchases?.Select(r => r.AnnuityIndex).ToHashSet() ?? [];
                int[] kept = Enumerable.Range(0, Inputs.Template.Annuities.Count).Where(i => !replaced.Contains(i)).ToArray();
                AddLargestPurchases(kept);
                var buys = optimum.Purchases.Select(p => new Buy(p.Amount, p.AnnualIncrease > 0, p.Funding!.Value, p.ArrivalIndex)).ToArray();
                for (int count = 1; count <= buys.Length; count++) AddPlan(new ScreenPlan(kept, buys[..count]));
            }

            private void AddPlan(ScreenPlan plan)
            {
                if (_planKeys.Add(plan.Key)) _plans.Add(plan);
            }

            // With these planned annuities kept: no purchase, and every combination of the largest purchase of each kind on
            // the plan start (or none) with the largest after each money arrival, level and with the COLA (or none)
            private void AddLargestPurchases(int[] kept)
            {
                if (_opportunities.ContainsKey(KeptKey(kept))) return;
                var template = Keep(TemplateFor(0), kept);
                var options = Inputs.Purchase;
                var opportunities = options is null ? [] : AnnuityPurchase.ArrivalOpportunities(template, options);
                _opportunities[KeptKey(kept)] = opportunities;

                var plans = new List<Buy[]> { Array.Empty<Buy>() };
                if (options is not null)
                {
                    plans.AddRange(Largest(AnnuityPurchase.Candidates(template, options), null).Select(buy => new[] { buy }));
                    foreach (var opportunity in opportunities)
                    {
                        var after = Largest(AnnuityPurchase.ArrivalCandidates(opportunity, options), opportunity.ArrivalIndex);
                        plans.AddRange(plans
                            .Where(buys => kept.Length + buys.Length < AnnuityPurchase.MaxAnnuities)
                            .SelectMany(buys => after.Select(buy => (Buy[])[.. buys, buy]))
                            .ToList());
                    }
                }
                foreach (var buys in plans) AddPlan(new ScreenPlan(kept, buys));
            }

            private static List<Buy> Largest(IReadOnlyList<AnnuityCandidate> candidates, int? arrival) =>
                candidates.GroupBy(c => (c.Funding, c.Cola))
                    .Select(kind => new Buy(kind.Max(c => c.Amount), kind.Key.Cola, kind.Key.Funding, arrival))
                    .ToList();

            private static string KeptKey(int[] kept) => string.Join(',', kept);

            private static SimulationParameters Keep(SimulationParameters template, int[] kept)
            {
                if (kept.Length == template.Annuities.Count) return template;
                var copy = ParametersCopy.Of(template);
                copy.Annuities = kept.Select(i => template.Annuities[i]).ToList();
                return copy;
            }

            // The household working `workYears` with this annuity plan, or null when it can't buy after a money arrival
            private SimulationParameters? Apply(ScreenPlan plan, int workYears)
            {
                var template = Keep(TemplateFor(workYears), plan.Kept);
                foreach (var buy in plan.Buys)
                {
                    if (buy.Arrival is null)
                    {
                        template = AnnuityPurchase.Apply(template, Inputs.Purchase!, buy.Amount, buy.Cola, buy.Funding);
                        continue;
                    }
                    var opportunity = _opportunities[KeptKey(plan.Kept)].FirstOrDefault(o => o.ArrivalIndex == buy.Arrival);
                    if (opportunity is null) return null;
                    template = AnnuityPurchase.ApplyArrival(template, opportunity, buy.Amount, buy.Cola);
                }
                return template;
            }

            // Whether any annuity plan keeps the needed paths at the spend, with some claiming age, order and conversion line
            private bool Screen(int workYears)
            {
                workYears = Same(workYears);
                int hinted = _lastPlan;
                foreach (int p in Enumerable.Range(0, _plans.Count).OrderByDescending(i => i == hinted).ThenByDescending(i => i))
                {
                    if (!_screened.TryGetValue((workYears, p), out bool passes))
                        _screened[(workYears, p)] = passes = Apply(_plans[p], workYears) is { } template && Passes(template);
                    if (!passes) continue;
                    _lastPlan = p;
                    return true;
                }
                return false;
            }

            private bool Passes(SimulationParameters template)
            {
                var work = Combinations(template)
                    .OrderByDescending(c => c == _last).ThenByDescending(c => c.Pair == _last.Pair).ThenBy(c => Math.Abs(c.Age - _last.Age))
                    .ToList();
                int found = -1;
                Parallel.ForEach(Partitioner.Create(Enumerable.Range(0, work.Count).ToList(), true), Options(), (w, state) =>
                {
                    var simulator = Simulator(template, work[w]);
                    int survived = 0, failed = 0;
                    for (int path = 0; path < _paths.Length; path++)
                    {
                        Cancellation.ThrowIfCancellationRequested();
                        if (Volatile.Read(ref found) >= 0) return;
                        if (!simulator.Survives(_screenSpend, path))
                        {
                            if (++failed > _paths.Length - _needed) return;
                        }
                        else if (++survived >= _needed)
                        {
                            Interlocked.CompareExchange(ref found, w, -1);
                            state.Stop();
                            return;
                        }
                    }
                });
                if (found < 0) return false;
                _last = work[found];
                return true;
            }

            // The most paths that keep the asked spend with any number of years, annuity plan, claiming age, order and
            // conversion line, ties going to the fewer years. A combination is dropped once it can't beat the best so far,
            // so the result doesn't depend on which finishes first.
            private StopWorkBest BestSurvival(int most)
            {
                double annual = _spend * 12;
                object gate = new();
                (int Survived, int WorkYears) best = (0, 0);
                bool CanWin(int survived, int workYears)
                {
                    lock (gate) return survived > best.Survived || (survived == best.Survived && workYears < best.WorkYears);
                }

                IEnumerable<(SimulationParameters Template, int WorkYears, (int Age, int Pair) Combination)> Work()
                {
                    for (int n = most; n >= 0; n--)
                    {
                        if (Same(n) != n) continue;
                        foreach (var plan in _plans)
                        {
                            if (Apply(plan, n) is not { } template) continue;
                            foreach (var combination in Combinations(template)) yield return (template, n, combination);
                        }
                    }
                }

                Parallel.ForEach(Partitioner.Create(Work(), EnumerablePartitionerOptions.NoBuffering), Options(), item =>
                {
                    if (!CanWin(_paths.Length, item.WorkYears)) return;
                    var simulator = Simulator(item.Template, item.Combination);
                    int survived = 0;
                    for (int path = 0; path < _paths.Length; path++)
                    {
                        Cancellation.ThrowIfCancellationRequested();
                        if (simulator.Survives(annual, path)) survived++;
                        else if (!CanWin(survived + _paths.Length - path - 1, item.WorkYears)) return;
                    }
                    lock (gate)
                        if (CanWin(survived, item.WorkYears)) best = (survived, item.WorkYears);
                });
                return new StopWorkBest((double)best.Survived / _paths.Length, best.WorkYears);
            }

            // Every claiming age Optimize would weigh with every order and conversion line it would
            private IEnumerable<(int Age, int Pair)> Combinations(SimulationParameters template) =>
                from age in SpendingOptimizer.AgesWeighed(template)
                from pair in Enumerable.Range(0, _pairs.Count)
                select (age, pair);

            private PathSimulator Simulator(SimulationParameters template, (int Age, int Pair) c) => new(
                template, template.Birthdate.AddYears(c.Age), Inputs.SocialSecurity.MonthlyBenefitAtAge(c.Age),
                _pairs[c.Pair].Order, _pairs[c.Pair].Target, _paths);

            // One worker per core, so the web server's own work isn't starved (as SpendingOptimizer.Plans)
            private ParallelOptions Options() =>
                new() { CancellationToken = Cancellation, MaxDegreeOfParallelism = Environment.ProcessorCount };

            private StopWorkAnswer Answer(int workYears)
            {
                var run = Run(workYears);
                var r = run.Optimum.Recommended;
                // Optimize's own spend can be under the asked one by the rounding to whole dollars a month, so survival is
                // counted at the lower of the two. It can still be a few markets short of the target, as Optimize's own
                // verified survival can: Optimize reads its spend off each market's break-even, and now and then a market
                // that keeps a higher spend fails at a lower one. It's reported as counted.
                double annual = Math.Min(_spend * 12, r.SpendAtMidpoint);
                var simulator = new PathSimulator(run.Template, r.StartDate, r.MonthlyBenefit, r.WithdrawalStrategy, r.RothConversionTarget, _paths);
                int survivors = Enumerable.Range(0, _paths.Length).Count(path => simulator.Survives(annual, path));
                bool now = workYears == 0;
                return Unanswered(now ? StopWorkOutcome.StopNow : StopWorkOutcome.Years) with
                {
                    WorkYears = workYears,
                    LastDayWorked = now ? null : LastDayWorked(workYears),
                    AgeThen = AgeOn(now ? Inputs.Template.RetirementDate : LastDayWorked(workYears)),
                    Survival = (double)survivors / _paths.Length,
                    SocialSecurity = new StopWorkSocialSecurity(r.Age, r.StartDate, r.MonthlyBenefit),
                    Annuities = run.Optimum.Purchases
                        .Select(p => new StopWorkAnnuity(p.PurchaseDate!.Value, p.Amount, p.MonthlyPayment, p.AnnualIncrease > 0, p.Funding!.Value, p.RateAsOf))
                        .ToList(),
                    ReplacedPlannedAnnuities = run.Optimum.ReplacedPurchases?.Select(x => x.AnnuityIndex).Order().ToList() ?? []
                };
            }

            private StopWorkAnswer Unanswered(StopWorkOutcome outcome)
            {
                var end = Inputs.Template.RetirementDate.AddYears(Inputs.Template.Years);
                return new StopWorkAnswer(outcome, _spend, Target, new StopWorkPlanEnd(end, AgeOn(end)));
            }

            private int AgeOn(DateOnly date)
            {
                var birthdate = Inputs.Template.Birthdate;
                int age = date.Year - birthdate.Year;
                return birthdate.AddYears(age) > date ? age - 1 : age;
            }
        }
    }
}
